package com.aiwriter.backend.billing.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static com.aiwriter.backend.billing.gateway.InternationalGatewaySupport.*;

@Component
public class StripeGateway implements PaymentGateway {
    private static final String API = "https://api.stripe.com/v1";
    private final GatewayHttpClient http;
    private final ObjectMapper mapper;
    private final Clock clock;

    @Autowired
    public StripeGateway(GatewayHttpClient http, ObjectMapper mapper) { this(http, mapper, Clock.systemUTC()); }

    StripeGateway(GatewayHttpClient http, ObjectMapper mapper, Clock clock) {
        this.http = http;
        this.mapper = strictMapper(mapper);
        this.clock = clock;
    }

    @Override public String key() { return "stripe"; }

    @Override public void validateConfig(Map<String, String> config) {
        required(config, "secretKey");
        required(config, "publishableKey");
        required(config, "webhookSecret");
    }

    @Override public PaymentResult create(Account account, PaymentRequest request) {
        validateConfig(account.config());
        sameCurrency(request.currency(), account.currency());
        major(request.amountMinor(), request.currency());
        var params = new LinkedHashMap<String, String>();
        params.put("amount", Long.toString(request.amountMinor()));
        params.put("currency", currency(request.currency()).toLowerCase(Locale.ROOT));
        params.put("description", request.subject());
        params.put("metadata[orderId]", request.orderNo());
        List<String> methods = account.methods() == null || account.methods().isEmpty() ? List.of("card") : account.methods();
        var upstreamMethods = new java.util.LinkedHashSet<String>();
        for (String method : methods.stream().distinct().toList()) {
            String upstreamMethod = switch (method) {
                case "card", "link", "alipay" -> method;
                case "stripe" -> "card";
                case "wxpay", "wechat_pay" -> "wechat_pay";
                default -> throw invalid("Stripe 支付方式无效");
            };
            upstreamMethods.add(upstreamMethod);
        }
        int index = 0;
        for (String upstreamMethod : upstreamMethods) {
            params.put("payment_method_types[" + index++ + "]", upstreamMethod);
            if (upstreamMethod.equals("wechat_pay")) params.put("payment_method_options[wechat_pay][client]", "web");
        }
        JsonNode intent = call(account, "POST", "/payment_intents", params, "pi-" + request.orderNo());
        PaymentResult result = payment(intent, account);
        if (!request.orderNo().equals(result.orderNo()) || result.amountMinor() != request.amountMinor()) throw upstream();
        String secret = requiredText(intent, "client_secret");
        return new PaymentResult(result.orderNo(), result.tradeNo(), result.status(), result.amountMinor(), result.currency(),
                null, null, secret, result.tradeNo(), Map.of("publishableKey", required(account.config(), "publishableKey")));
    }

    @Override public PaymentResult query(Account account, String orderNo, String tradeNo) {
        if (tradeNo == null || tradeNo.isBlank()) return recoverOrder(account, orderNo);
        PaymentResult result = payment(call(account, "GET", "/payment_intents/" + safeId(tradeNo), null, null), account);
        if (!orderNo.equals(result.orderNo()) || !tradeNo.equals(result.tradeNo())) throw upstream();
        return result;
    }

    private PaymentResult recoverOrder(Account account, String orderNo) {
        if (orderNo == null || orderNo.isBlank()) throw invalid("缺少商户订单编号");
        String after = null;
        for (int page = 0; page < 10; page++) {
            String path = "/payment_intents?limit=100" + (after == null ? "" : "&starting_after=" + safeId(after));
            JsonNode list = call(account, "GET", path, null, null);
            JsonNode data = list.path("data");
            if (!data.isArray() || !list.path("has_more").isBoolean()) throw upstream();
            JsonNode match = null;
            for (JsonNode intent : data) {
                if (orderNo.equals(text(intent.path("metadata"), "orderId"))) {
                    if (match != null) throw com.aiwriter.backend.common.ApiException.conflict("GATEWAY_ORDER_AMBIGUOUS", "渠道存在多个同编号交易，请人工查单确认");
                    match = intent;
                }
            }
            if (match != null) return payment(match, account);
            if (!list.path("has_more").booleanValue()) throw orderNotFound();
            if (data.isEmpty()) throw upstream();
            String next = requiredText(data.get(data.size() - 1), "id");
            if (next.equals(after)) throw upstream();
            after = next;
        }
        throw lookupLimit();
    }

    private PaymentResult payment(JsonNode intent, Account account) {
        String currency = currency(requiredText(intent, "currency"));
        sameCurrency(currency, account.currency());
        String status = paymentStatus(requiredText(intent, "status"));
        long amount = positiveMinor(intent, status.equals("PAID") ? "amount_received" : "amount");
        return new PaymentResult(requiredText(intent.path("metadata"), "orderId"), requiredText(intent, "id"),
                status, amount, currency, null, null, null, requiredText(intent, "id"), Map.of());
    }

    private String paymentStatus(String status) {
        return switch (status) {
            case "succeeded" -> "PAID";
            case "canceled" -> "CANCELLED";
            default -> "PENDING";
        };
    }

    @Override public String notificationOrderNo(String rawBody) {
        JsonNode event = notificationRoutingPayload(mapper, rawBody);
        String type = requiredText(event, "type");
        if (!List.of("payment_intent.succeeded", "payment_intent.payment_failed", "payment_intent.canceled").contains(type)) return null;
        return notificationOrderNumber(event.path("data").path("object").path("metadata"), "orderId");
    }

    @Override public Notification verify(Account account, String rawBody, Map<String, String> headers) {
        String signature = header(headers, "Stripe-Signature");
        String timestamp = null;
        var signatures = new ArrayList<String>();
        for (String item : signature.split(",")) {
            String[] field = item.trim().split("=", 2);
            if (field.length != 2) throw invalid("支付回调签名格式无效");
            if (field[0].equals("t")) {
                if (timestamp != null) throw invalid("支付回调时间戳重复");
                timestamp = field[1];
            } else if (field[0].equals("v1")) signatures.add(field[1]);
        }
        try { recent(Math.multiplyExact(Long.parseLong(timestamp), 1000L), clock); }
        catch (NumberFormatException | ArithmeticException e) { throw invalid("支付回调时间戳无效"); }
        String expected = hmac(required(account.config(), "webhookSecret"), timestamp + "." + rawBody);
        boolean valid = false;
        for (String candidate : signatures) valid |= equalHex(expected, candidate);
        if (!valid) throw invalid("支付回调签名无效");
        JsonNode event = parse(mapper, rawBody);
        String type = requiredText(event, "type");
        if (!List.of("payment_intent.succeeded", "payment_intent.payment_failed", "payment_intent.canceled").contains(type)) return null;
        JsonNode intent = event.path("data").path("object");
        String expectedStatus = switch (type) {
            case "payment_intent.succeeded" -> "succeeded";
            case "payment_intent.canceled" -> "canceled";
            default -> "requires_payment_method";
        };
        if (!expectedStatus.equals(requiredText(intent, "status"))) throw invalid("支付事件状态不匹配");
        PaymentResult payment = payment(intent, account);
        // A failed attempt can be retried on the same PaymentIntent.
        String status = type.equals("payment_intent.payment_failed") ? "PENDING" : payment.status();
        return new Notification(requiredText(event, "id"), payment.orderNo(), payment.tradeNo(), status, payment.amountMinor(),
                payment.currency(), Map.of());
    }

    @Override public RefundResult refund(Account account, RefundRequest request) {
        sameCurrency(request.currency(), account.currency());
        major(request.amountMinor(), request.currency());
        var params = new LinkedHashMap<String, String>();
        params.put("payment_intent", safeId(request.tradeNo()));
        params.put("amount", Long.toString(request.amountMinor()));
        params.put("reason", "requested_by_customer");
        params.put("metadata[refundNo]", request.refundNo());
        JsonNode result = call(account, "POST", "/refunds", params, "refund-" + requestId("stripe-refund", request.refundNo()));
        RefundResult refund = refundResult(account, result);
        if (!request.tradeNo().equals(refund.tradeNo()) || request.amountMinor() != refund.amountMinor()
                || !request.refundNo().equals(requiredText(result.path("metadata"), "refundNo"))) throw upstream();
        return refund;
    }

    @Override public RefundResult queryRefund(Account account, RefundRequest request) {
        if (request.refundNo() != null && request.refundNo().matches("rf[0-9a-f]{32}")) {
            String after = null;
            for (int page = 0; page < 10; page++) {
                String path = "/refunds?payment_intent=" + safeId(request.tradeNo()) + "&limit=100";
                if (after != null) path += "&starting_after=" + safeId(after);
                JsonNode list = call(account, "GET", path, null, null);
                JsonNode data = list.path("data");
                if (!data.isArray() || !list.path("has_more").isBoolean()) throw upstream();
                for (JsonNode refund : data) {
                    if (request.refundNo().equals(text(refund.path("metadata"), "refundNo"))) {
                        RefundResult result = refundResult(account, refund);
                        if (!request.tradeNo().equals(result.tradeNo()) || request.amountMinor() != result.amountMinor()) throw upstream();
                        return result;
                    }
                }
                if (!list.path("has_more").booleanValue()) break;
                if (data.isEmpty()) throw upstream();
                String next = requiredText(data.get(data.size() - 1), "id");
                if (next.equals(after)) throw upstream();
                after = next;
            }
            throw com.aiwriter.backend.common.ApiException.conflict("REFUND_NOT_FOUND", "未查到对应渠道退款，请稍后查单确认");
        }
        RefundResult result = refundResult(account, call(account, "GET", "/refunds/" + safeId(request.refundNo()), null, null));
        if (!request.refundNo().equals(result.refundNo()) || !request.tradeNo().equals(result.tradeNo())
                || request.amountMinor() != result.amountMinor()) throw upstream();
        return result;
    }

    private RefundResult refundResult(Account account, JsonNode refund) {
        String currency = currency(requiredText(refund, "currency"));
        sameCurrency(currency, account.currency());
        String status = switch (requiredText(refund, "status")) {
            case "succeeded" -> "SUCCEEDED";
            case "failed", "canceled" -> "FAILED";
            default -> "PENDING";
        };
        return new RefundResult(requiredText(refund, "id"), status, positiveMinor(refund, "amount"), currency, requiredText(refund, "payment_intent"));
    }

    @Override public void cancel(Account account, String orderNo, String tradeNo) {
        PaymentResult current = query(account, orderNo, tradeNo);
        if (current.status().equals("CANCELLED")) return;
        if (current.status().equals("PAID")) throw invalid("已支付订单不能关闭");
        String actualTrade = current.tradeNo();
        PaymentResult result = payment(call(account, "POST", "/payment_intents/" + safeId(actualTrade) + "/cancel", Map.of(),
                "cancel-" + requestId("stripe-cancel", orderNo)), account);
        if (!orderNo.equals(result.orderNo()) || !actualTrade.equals(result.tradeNo()) || !result.status().equals("CANCELLED")) throw upstream();
    }

    private JsonNode call(Account account, String method, String path, Map<String, String> params, String idempotencyKey) {
        var headers = new LinkedHashMap<String, String>();
        headers.put("Authorization", "Bearer " + required(account.config(), "secretKey"));
        headers.put("Content-Type", "application/x-www-form-urlencoded");
        headers.put("Stripe-Version", "2024-06-20");
        if (idempotencyKey != null) headers.put("Idempotency-Key", idempotencyKey);
        GatewayHttpClient.Response result = http.send(method, API + path, headers, params == null ? null : form(params));
        if (result.status() == 404 && method.equals("GET") && path.startsWith("/payment_intents/")) throw orderNotFound();
        return response(mapper, result);
    }
}
