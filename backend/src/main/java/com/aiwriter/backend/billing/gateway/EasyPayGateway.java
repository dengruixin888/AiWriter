package com.aiwriter.backend.billing.gateway;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;
import java.util.stream.Collectors;

import static com.aiwriter.backend.billing.gateway.InternationalGatewaySupport.*;

@Component
public class EasyPayGateway implements PaymentGateway {
    private final GatewayHttpClient http;
    private final ObjectMapper mapper;

    public EasyPayGateway(GatewayHttpClient http, ObjectMapper mapper) {
        this.http = http;
        this.mapper = strictMapper(mapper);
    }

    @Override public String key() { return "easypay"; }

    @Override public void validateConfig(Map<String, String> config) {
        required(config, "pid");
        required(config, "pkey");
        base(config);
        String mode = config.getOrDefault("paymentMode", "qrcode");
        if (!List.of("qrcode", "popup", "").contains(mode)) throw invalid("易支付模式无效");
        customMethods(config);
    }

    private String base(Map<String, String> config) {
        try {
            URI uri = URI.create(required(config, "apiBase"));
            if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) throw new IllegalArgumentException();
            String path = uri.getPath() == null ? "" : uri.getPath().replaceAll("/+$", "");
            for (String endpoint : List.of("/submit.php", "/mapi.php", "/api.php")) {
                if (path.toLowerCase(Locale.ROOT).endsWith(endpoint)) path = path.substring(0, path.length() - endpoint.length());
            }
            return new URI("https", null, uri.getHost(), uri.getPort(), path.replaceAll("/+$", ""), null, null).toASCIIString();
        } catch (Exception e) { throw invalid("易支付 API 地址无效"); }
    }

    private JsonNode customMethods(Map<String, String> config) {
        String raw = config.getOrDefault("customMethods", "");
        if (raw.isBlank()) return mapper.createArrayNode();
        try {
            JsonNode methods = mapper.readTree(raw);
            if (!methods.isArray()) throw new IllegalArgumentException();
            var seen = new java.util.HashSet<String>();
            for (JsonNode method : methods) {
                String name = requiredText(method, "type");
                requiredText(method, "upstreamType");
                if (!seen.add(name)) throw new IllegalArgumentException();
            }
            return methods;
        } catch (Exception e) { throw invalid("易支付自定义支付方式无效"); }
    }

    @Override public PaymentResult create(Account account, PaymentRequest request) {
        validateConfig(account.config());
        sameCurrency(account.currency(), "CNY");
        sameCurrency(request.currency(), "CNY");
        String type = request.method();
        for (JsonNode method : customMethods(account.config())) {
            if (requiredText(method, "type").equals(type)) { type = requiredText(method, "upstreamType"); break; }
        }
        if (type == null || type.isBlank()) throw invalid("缺少支付方式");
        var params = new LinkedHashMap<String, String>();
        params.put("pid", required(account.config(), "pid"));
        params.put("type", type);
        params.put("out_trade_no", request.orderNo());
        params.put("notify_url", url(request.notifyUrl(), account.config().get("notifyUrl")));
        params.put("return_url", url(request.returnUrl(), account.config().get("returnUrl")));
        params.put("name", request.subject());
        params.put("money", major(request.amountMinor(), "CNY").toPlainString());
        String cid = account.config().getOrDefault(type.startsWith("alipay") ? "cidAlipay" : "cidWxpay", "");
        if (cid.isBlank()) cid = account.config().getOrDefault("cid", "");
        if (!cid.isBlank()) params.put("cid", cid);
        if (request.mobile()) params.put("device", "mobile");
        boolean popup = account.config().getOrDefault("paymentMode", "").equals("popup");
        if (!popup && request.clientIp() != null) params.put("clientip", request.clientIp());
        params.put("sign", sign(params, required(account.config(), "pkey")));
        params.put("sign_type", "MD5");
        if (popup) return new PaymentResult(request.orderNo(), null, "PENDING", request.amountMinor(), "CNY",
                base(account.config()) + "/submit.php?" + form(params), null, null, null, Map.of());
        JsonNode result = post(account, "/mapi.php", params);
        success(result);
        String payUrl = request.mobile() && !text(result, "payurl2").isBlank() ? text(result, "payurl2") : text(result, "payurl");
        String qr = text(result, "qrcode");
        if (payUrl.isBlank() && qr.isBlank()) throw upstream();
        if (!payUrl.isBlank()) safePayUrl(payUrl);
        return new PaymentResult(request.orderNo(), requiredText(result, "trade_no"), "PENDING", request.amountMinor(), "CNY",
                payUrl, qr, null, null, Map.of());
    }

    private String url(String request, String fallback) {
        String result = request == null || request.isBlank() ? fallback : request;
        if (result == null || result.isBlank()) throw invalid("缺少支付回调或返回地址");
        safePayUrl(result);
        return result;
    }

    private void safePayUrl(String value) {
        try {
            URI uri = URI.create(value);
            if (!List.of("https", "http").contains(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) throw new IllegalArgumentException();
        } catch (Exception e) { throw upstream(); }
    }

    @Override public PaymentResult query(Account account, String orderNo, String tradeNo) {
        sameCurrency(account.currency(), "CNY");
        JsonNode root = post(account, "/api.php", Map.of("act", "order", "pid", required(account.config(), "pid"),
                "key", required(account.config(), "pkey"), "out_trade_no", orderNo));
        if (!"1".equals(text(root, "code")) && orderNotFound(text(root, "msg"))) throw InternationalGatewaySupport.orderNotFound();
        success(root);
        JsonNode data = root.path("data").isObject() ? root.path("data") : root;
        String pid = field(root, data, "pid");
        if (!pid.isBlank() && !required(account.config(), "pid").equals(pid)) throw upstream();
        String actualOrder = field(root, data, "out_trade_no");
        if (!actualOrder.isBlank() && !orderNo.equals(actualOrder)) throw upstream();
        String returnedTrade = field(root, data, "trade_no");
        if (returnedTrade.isBlank()) returnedTrade = tradeNo;
        if (tradeNo != null && !tradeNo.isBlank() && !tradeNo.equals(returnedTrade)) throw upstream();
        boolean paid = "TRADE_SUCCESS".equals(field(root, data, "trade_status")) || "1".equals(field(root, data, "status"));
        String money = field(root, data, "money");
        if (money.isBlank() && !paid) throw InternationalGatewaySupport.orderNotFound();
        long amount = decimalMinor(money, "CNY");
        if (paid && (returnedTrade == null || returnedTrade.isBlank())) throw upstream();
        return new PaymentResult(orderNo, returnedTrade, paid ? "PAID" : "PENDING", amount, "CNY", null, null, null, null, Map.of());
    }

    private String field(JsonNode root, JsonNode nested, String key) {
        return text(root, key).isBlank() ? text(nested, key) : text(root, key);
    }

    @Override public Notification verify(Account account, String rawBody, Map<String, String> headers) {
        sameCurrency(account.currency(), "CNY");
        Map<String, String> params = parseForm(rawBody);
        String algorithm = params.getOrDefault("sign_type", "MD5");
        if (!algorithm.equals("MD5") || !equalHex(sign(params, required(account.config(), "pkey")), required(params, "sign")))
            throw invalid("支付回调签名无效");
        String pid = required(params, "pid");
        if (!required(account.config(), "pid").equals(pid)) throw invalid("支付回调商户不匹配");
        String trade = required(params, "trade_no");
        String order = required(params, "out_trade_no");
        String tradeStatus = required(params, "trade_status");
        String status = tradeStatus.equals("TRADE_SUCCESS") ? "PAID" : "PENDING";
        long amount = decimalMinor(required(params, "money"), "CNY");
        String eventId = requestId("easypay-event", pid + "|" + order + "|" + trade + "|" + tradeStatus);
        return new Notification(eventId, order, trade, status, amount, "CNY", Map.of("pid", pid, "merchantId", pid));
    }

    static Map<String, String> parseForm(String rawBody) {
        var result = new LinkedHashMap<String, String>();
        try {
            if (rawBody == null || rawBody.isBlank() || rawBody.length() > 2 * 1024 * 1024) throw new IllegalArgumentException();
            for (String part : rawBody.split("&", -1)) {
                String[] field = part.split("=", 2);
                String key = URLDecoder.decode(field[0], StandardCharsets.UTF_8);
                String value = field.length == 2 ? URLDecoder.decode(field[1], StandardCharsets.UTF_8) : "";
                if (key.isBlank() || result.putIfAbsent(key, value) != null) throw new IllegalArgumentException();
            }
            return result;
        } catch (Exception e) { throw invalid("支付回调参数格式无效"); }
    }

    static String sign(Map<String, String> params, String secret) {
        String canonical = new TreeMap<>(params).entrySet().stream()
                .filter(entry -> !List.of("sign", "sign_type").contains(entry.getKey()) && entry.getValue() != null && !entry.getValue().isEmpty())
                .map(entry -> entry.getKey() + "=" + entry.getValue()).collect(Collectors.joining("&"));
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("MD5").digest((canonical + secret).getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) { throw invalid("支付签名配置无效"); }
    }

    @Override public RefundResult refund(Account account, RefundRequest request) {
        sameCurrency(request.currency(), "CNY");
        sameCurrency(account.currency(), "CNY");
        var params = new LinkedHashMap<String, String>();
        params.put("pid", required(account.config(), "pid"));
        params.put("key", required(account.config(), "pkey"));
        params.put("money", major(request.amountMinor(), "CNY").toPlainString());
        if (request.orderNo() != null && !request.orderNo().isBlank()) params.put("out_trade_no", request.orderNo());
        else params.put("trade_no", safeId(request.tradeNo()));
        JsonNode result = post(account, "/api.php?act=refund", params);
        if (!"1".equals(text(result, "code")) && params.containsKey("out_trade_no") && request.tradeNo() != null
                && !request.tradeNo().isBlank() && orderNotFound(text(result, "msg"))) {
            params.remove("out_trade_no");
            params.put("trade_no", safeId(request.tradeNo()));
            result = post(account, "/api.php?act=refund", params);
        }
        success(result);
        return new RefundResult(request.refundNo(), "SUCCEEDED", request.amountMinor(), "CNY", request.tradeNo());
    }

    private boolean orderNotFound(String message) {
        String lower = message.toLowerCase(Locale.ROOT);
        return message.contains("订单不存在") || message.contains("订单编号不存在") || lower.contains("order not found") || lower.contains("order does not exist");
    }

    @Override public RefundResult queryRefund(Account account, RefundRequest request) { throw unsupported(); }
    @Override public void cancel(Account account, String orderNo, String tradeNo) { throw unsupported(); }

    private void success(JsonNode node) { if (!"1".equals(text(node, "code"))) throw upstream(); }

    private JsonNode post(Account account, String endpoint, Map<String, String> params) {
        return response(mapper, http.send("POST", base(account.config()) + endpoint,
                Map.of("Content-Type", "application/x-www-form-urlencoded"), form(params)));
    }
}
