package com.aiwriter.backend.billing.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeFormatterBuilder;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static com.aiwriter.backend.billing.gateway.InternationalGatewaySupport.*;

@Component
public class AirwallexGateway implements PaymentGateway {
    private final GatewayHttpClient http;
    private final ObjectMapper mapper;
    private final Clock clock;
    private final Map<String, Token> tokens = new ConcurrentHashMap<>();
    private record Token(String value, Instant refreshAt) {}

    @Autowired
    public AirwallexGateway(GatewayHttpClient http, ObjectMapper mapper) { this(http, mapper, Clock.systemUTC()); }

    AirwallexGateway(GatewayHttpClient http, ObjectMapper mapper, Clock clock) {
        this.http = http;
        this.mapper = strictMapper(mapper);
        this.clock = clock;
    }

    @Override public String key() { return "airwallex"; }

    @Override public void validateConfig(Map<String, String> config) {
        required(config, "clientId");
        required(config, "apiKey");
        required(config, "webhookSecret");
        base(config);
        String country = config.getOrDefault("countryCode", "CN");
        if (!country.matches("[A-Z]{2}")) throw invalid("Airwallex 国家代码无效");
    }

    private String base(Map<String, String> config) {
        try {
            URI uri = URI.create(required(config, "apiBase"));
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null || uri.getQuery() != null
                    || uri.getFragment() != null || (uri.getPort() != -1 && uri.getPort() != 443)
                    || !List.of("api.airwallex.com", "api-demo.airwallex.com", "api.sandbox.airwallex.com").contains(uri.getHost())
                    || !List.of("/api/v1", "/api/v1/").contains(uri.getRawPath())) throw new IllegalArgumentException();
            return "https://" + uri.getHost() + "/api/v1";
        } catch (Exception e) { throw invalid("Airwallex 必须使用官方 API 地址"); }
    }

    @Override public PaymentResult create(Account account, PaymentRequest request) {
        validateConfig(account.config());
        sameCurrency(request.currency(), account.currency());
        var body = new LinkedHashMap<String, Object>();
        body.put("request_id", requestId("airwallex-create", request.orderNo()));
        body.put("amount", major(request.amountMinor(), request.currency()));
        body.put("currency", currency(request.currency()));
        body.put("merchant_order_id", request.orderNo());
        body.put("return_url", request.returnUrl());
        body.put("metadata", Map.of("order_id", request.orderNo()));
        if (!account.config().getOrDefault("descriptor", "").isBlank()) body.put("descriptor", account.config().get("descriptor"));
        JsonNode intent = call(account, "POST", "/pa/payment_intents/create", body);
        PaymentResult result = payment(intent, account);
        if (!request.orderNo().equals(result.orderNo()) || result.amountMinor() != request.amountMinor()) throw upstream();
        return new PaymentResult(result.orderNo(), result.tradeNo(), result.status(), result.amountMinor(), result.currency(),
                null, null, requiredText(intent, "client_secret"), result.tradeNo(),
                Map.of("env", base(account.config()).equals("https://api.airwallex.com/api/v1") ? "prod" : "demo",
                        "countryCode", account.config().getOrDefault("countryCode", "CN")));
    }

    @Override public PaymentResult query(Account account, String orderNo, String tradeNo) {
        if (tradeNo == null || tradeNo.isBlank()) return recoverOrder(account, orderNo);
        PaymentResult result = payment(call(account, "GET", "/pa/payment_intents/" + safeId(tradeNo), null), account);
        if (!orderNo.equals(result.orderNo()) || !tradeNo.equals(result.tradeNo())) throw upstream();
        return result;
    }

    private PaymentResult recoverOrder(Account account, String orderNo) {
        if (orderNo == null || orderNo.isBlank()) throw invalid("缺少商户订单编号");
        for (int page = 0; page < 10; page++) {
            JsonNode list = call(account, "GET", "/pa/payment_intents?merchant_order_id=" + encode(orderNo)
                    + "&page_size=100&page_num=" + page, null);
            JsonNode items = list.path("items");
            if (!items.isArray() || !list.path("has_more").isBoolean()) throw upstream();
            JsonNode match = null;
            for (JsonNode intent : items) {
                if (orderNo.equals(text(intent, "merchant_order_id"))) {
                    if (match != null) throw com.aiwriter.backend.common.ApiException.conflict("GATEWAY_ORDER_AMBIGUOUS", "渠道存在多个同编号交易，请人工查单确认");
                    match = intent;
                }
            }
            if (match != null) return payment(match, account);
            if (!list.path("has_more").booleanValue()) throw orderNotFound();
            if (items.isEmpty()) throw upstream();
        }
        throw lookupLimit();
    }

    private PaymentResult payment(JsonNode intent, Account account) {
        String currency = currency(requiredText(intent, "currency"));
        sameCurrency(currency, account.currency());
        String status = switch (requiredText(intent, "status")) {
            case "SUCCEEDED" -> "PAID";
            case "CANCELLED" -> "CANCELLED";
            default -> "PENDING";
        };
        String id = requiredText(intent, "id");
        return new PaymentResult(requiredText(intent, "merchant_order_id"), id, status,
                decimalMinor(requiredText(intent, "amount"), currency), currency, null, null, null, id, Map.of());
    }

    @Override public String notificationOrderNo(String rawBody) {
        JsonNode event = notificationRoutingPayload(mapper, rawBody);
        String name = requiredText(event, "name");
        if (!List.of("payment_intent.succeeded", "payment_intent.cancelled").contains(name)) return null;
        return notificationOrderNumber(event.path("data").path("object"), "merchant_order_id");
    }

    @Override public Notification verify(Account account, String rawBody, Map<String, String> headers) {
        String timestamp = header(headers, "x-timestamp");
        try { recent(Long.parseLong(timestamp), clock); }
        catch (NumberFormatException e) { throw invalid("支付回调时间戳无效"); }
        String expected = hmac(required(account.config(), "webhookSecret"), timestamp + rawBody);
        if (!equalHex(expected, header(headers, "x-signature"))) throw invalid("支付回调签名无效");
        JsonNode event = parse(mapper, rawBody);
        String name = requiredText(event, "name");
        if (!List.of("payment_intent.succeeded", "payment_intent.cancelled").contains(name)) return null;
        String configuredAccount = account.config().getOrDefault("accountId", "").trim();
        String incomingAccount = text(event, "account_id");
        if (incomingAccount.isBlank()) incomingAccount = text(event, "accountId");
        if (!configuredAccount.isBlank() && !configuredAccount.equals(incomingAccount)) throw invalid("支付回调商户不匹配");
        JsonNode intent = event.path("data").path("object");
        if (!(name.equals("payment_intent.succeeded") ? "SUCCEEDED" : "CANCELLED").equals(requiredText(intent, "status")))
            throw invalid("支付事件状态不匹配");
        PaymentResult payment = payment(intent, account);
        Map<String, String> metadata = incomingAccount.isBlank() ? Map.of() : Map.of("accountId", incomingAccount);
        return new Notification(requiredText(event, "id"), payment.orderNo(), payment.tradeNo(), payment.status(),
                payment.amountMinor(), payment.currency(), metadata);
    }

    @Override public RefundResult refund(Account account, RefundRequest request) {
        sameCurrency(request.currency(), account.currency());
        var body = new LinkedHashMap<String, Object>();
        body.put("request_id", requestId("airwallex-refund", request.refundNo()));
        body.put("payment_intent_id", safeId(request.tradeNo()));
        body.put("amount", major(request.amountMinor(), request.currency()));
        body.put("metadata", Map.of("refundNo", request.refundNo()));
        if (request.reason() != null && !request.reason().isBlank()) body.put("reason", request.reason());
        RefundResult result = refundResult(account, call(account, "POST", "/pa/refunds/create", body));
        if (!request.tradeNo().equals(result.tradeNo()) || request.amountMinor() != result.amountMinor()) throw upstream();
        return result;
    }

    @Override public RefundResult queryRefund(Account account, RefundRequest request) {
        if (request.refundNo() != null && request.refundNo().matches("rf[0-9a-f]{32}")) {
            String expectedRequestId = requestId("airwallex-refund", request.refundNo());
            for (int page = 0; page < 10; page++) {
                JsonNode list = call(account, "GET", "/pa/refunds?payment_intent_id=" + safeId(request.tradeNo())
                        + "&page_size=100&page_num=" + page, null);
                JsonNode items = list.path("items");
                if (!items.isArray() || !list.path("has_more").isBoolean()) throw upstream();
                for (JsonNode refund : items) {
                    if (expectedRequestId.equals(text(refund, "request_id"))
                            || request.refundNo().equals(text(refund.path("metadata"), "refundNo"))) {
                        RefundResult result = refundResult(account, refund);
                        if (!request.tradeNo().equals(result.tradeNo()) || request.amountMinor() != result.amountMinor()) throw upstream();
                        return result;
                    }
                }
                if (!list.path("has_more").booleanValue()) break;
                if (items.isEmpty()) throw upstream();
            }
            throw com.aiwriter.backend.common.ApiException.conflict("REFUND_NOT_FOUND", "未查到对应渠道退款，请稍后查单确认");
        }
        RefundResult result = refundResult(account, call(account, "GET", "/pa/refunds/" + safeId(request.refundNo()), null));
        if (!request.refundNo().equals(result.refundNo()) || !request.tradeNo().equals(result.tradeNo())
                || request.amountMinor() != result.amountMinor()) throw upstream();
        return result;
    }

    private RefundResult refundResult(Account account, JsonNode refund) {
        String currency = currency(requiredText(refund, "currency"));
        sameCurrency(currency, account.currency());
        String status = switch (requiredText(refund, "status")) {
            case "SETTLED" -> "SUCCEEDED";
            case "FAILED" -> "FAILED";
            default -> "PENDING";
        };
        return new RefundResult(requiredText(refund, "id"), status, decimalMinor(requiredText(refund, "amount"), currency),
                currency, requiredText(refund, "payment_intent_id"));
    }

    @Override public void cancel(Account account, String orderNo, String tradeNo) {
        PaymentResult current = query(account, orderNo, tradeNo);
        if (current.status().equals("CANCELLED")) return;
        if (current.status().equals("PAID")) throw invalid("已支付订单不能关闭");
        String actualTrade = current.tradeNo();
        PaymentResult result = payment(call(account, "POST", "/pa/payment_intents/" + safeId(actualTrade) + "/cancel",
                Map.of("request_id", requestId("airwallex-cancel", orderNo))), account);
        if (!orderNo.equals(result.orderNo()) || !actualTrade.equals(result.tradeNo()) || !result.status().equals("CANCELLED")) throw upstream();
    }

    private JsonNode call(Account account, String method, String path, Object body) {
        var headers = new LinkedHashMap<String, String>();
        headers.put("Content-Type", "application/json");
        headers.put("Authorization", "Bearer " + token(account));
        String accountId = account.config().getOrDefault("accountId", "").trim();
        if (!accountId.isBlank()) headers.put("x-on-behalf-of", accountId);
        GatewayHttpClient.Response result = http.send(method, base(account.config()) + path, headers, body == null ? null : json(mapper, body));
        if (method.equals("GET") && path.startsWith("/pa/payment_intents/")) {
            if (result.status() == 404) throw orderNotFound();
            if (result.status() == 400 && "resource_not_found".equals(text(parse(mapper, result.body()), "code"))) throw orderNotFound();
        }
        return response(mapper, result);
    }

    private String token(Account account) {
        String fingerprint;
        try {
            String identity = base(account.config()) + "\n" + required(account.config(), "clientId") + "\n"
                    + required(account.config(), "apiKey") + "\n" + account.config().getOrDefault("accountId", "");
            fingerprint = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(identity.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw invalid("Airwallex 配置无效"); }
        synchronized (tokens) {
            Token cached = tokens.get(fingerprint);
            if (cached != null && clock.instant().isBefore(cached.refreshAt())) return cached.value();
            var headers = new LinkedHashMap<String, String>();
            headers.put("Content-Type", "application/json");
            headers.put("x-client-id", required(account.config(), "clientId"));
            headers.put("x-api-key", required(account.config(), "apiKey"));
            String accountId = account.config().getOrDefault("accountId", "").trim();
            if (!accountId.isBlank()) headers.put("x-login-as", accountId);
            JsonNode result = response(mapper, http.send("POST", base(account.config()) + "/authentication/login", headers, "{}"));
            String value = requiredText(result, "token");
            Instant expires;
            try {
                String expiresAt = requiredText(result, "expires_at");
                try { expires = Instant.parse(expiresAt); }
                catch (java.time.format.DateTimeParseException e) {
                    expires = OffsetDateTime.parse(expiresAt, new DateTimeFormatterBuilder()
                            .append(DateTimeFormatter.ISO_LOCAL_DATE_TIME).appendOffset("+HHMM", "Z").toFormatter()).toInstant();
                }
            }
            catch (Exception e) { throw upstream(); }
            if (!expires.isAfter(clock.instant().plusSeconds(120))) throw upstream();
            tokens.entrySet().removeIf(entry -> !clock.instant().isBefore(entry.getValue().refreshAt()));
            if (tokens.size() > 1000) tokens.clear();
            tokens.put(fingerprint, new Token(value, expires.minusSeconds(120)));
            return value;
        }
    }
}
