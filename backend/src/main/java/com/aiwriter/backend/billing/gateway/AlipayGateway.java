package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.LinkedHashMap;
import java.util.Map;

import static com.aiwriter.backend.billing.gateway.CnGatewayCrypto.*;

/** Alipay RSA2 protocol adapter, using the merchant's app and Alipay public key. */
@Component
public class AlipayGateway implements PaymentGateway {
    private static final ZoneId ZONE = ZoneId.of("Asia/Shanghai");
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss").withResolverStyle(ResolverStyle.STRICT);
    private final GatewayHttpClient http;
    private final ObjectMapper mapper;

    public AlipayGateway(GatewayHttpClient http, ObjectMapper mapper) { this.http = http; this.mapper = mapper; }
    @Override public String key() { return "alipay"; }

    @Override public void validateConfig(Map<String, String> config) {
        required(config, "appId");
        privateKey(required(config, "privateKey"));
        publicKey(alipayKey(config));
        currency(config.getOrDefault("currency", "CNY"));
    }

    private String alipayKey(Map<String, String> config) {
        return config.getOrDefault("publicKey", "").isBlank() ? required(config, "alipayPublicKey") : required(config, "publicKey");
    }

    private String endpoint(Account account) {
        return "true".equalsIgnoreCase(account.config().get("sandbox")) ?
                "https://openapi-sandbox.dl.alipaydev.com/gateway.do" : "https://openapi.alipay.com/gateway.do";
    }

    private Map<String, String> parameters(Account account, String method, Map<String, Object> business) {
        var params = new LinkedHashMap<String, String>();
        params.put("app_id", required(account.config(), "appId"));
        params.put("method", method);
        params.put("format", "JSON");
        params.put("charset", "utf-8");
        params.put("sign_type", "RSA2");
        params.put("timestamp", TIME.format(LocalDateTime.now(ZONE)));
        params.put("version", "1.0");
        params.put("biz_content", json(mapper, business));
        return params;
    }

    private void signParameters(Account account, Map<String, String> params) {
        params.put("sign", sign(canonical(params, false), required(account.config(), "privateKey")));
    }

    private JsonNode invoke(Account account, String method, Map<String, Object> business) {
        var params = parameters(account, method, business);
        signParameters(account, params);
        var response = http.send("POST", endpoint(account), Map.of("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8"), form(params));
        if (response.status() < 200 || response.status() >= 300) throw failure("GATEWAY_UNAVAILABLE", "支付宝请求失败，请查单确认");
        JsonNode envelope = json(mapper, response.body());
        String nodeName = method.replace('.', '_') + "_response";
        String signature = text(envelope, "sign");
        String raw = rawObject(mapper, response.body(), nodeName);
        CnGatewayCrypto.verify(raw, signature, alipayKey(account.config()));
        JsonNode result = envelope.get(nodeName);
        if (!"10000".equals(result.path("code").asText())) {
            String subCode = result.path("sub_code").asText();
            if ("alipay.trade.fastpay.refund.query".equals(method) &&
                    ("ACQ.TRADE_NOT_EXIST".equals(subCode) || "TRADE_NOT_EXIST".equals(subCode)))
                throw failure("GATEWAY_REFUND_NOT_FOUND", "支付宝尚未找到退款记录");
            if ("ACQ.TRADE_NOT_EXIST".equals(subCode) || "TRADE_NOT_EXIST".equals(subCode))
                throw failure("GATEWAY_ORDER_NOT_FOUND", "支付宝尚未找到订单");
            throw failure("GATEWAY_REJECTED", "支付宝未受理请求，请检查渠道配置或查单确认");
        }
        return result;
    }

    @Override public PaymentResult create(Account account, PaymentRequest request) {
        currency(account.currency());
        currency(request.currency());
        var business = new LinkedHashMap<String, Object>();
        business.put("out_trade_no", request.orderNo());
        business.put("total_amount", major(request.amountMinor()));
        business.put("subject", request.subject());
        String method;
        if (request.mobile()) { method = "alipay.trade.wap.pay"; business.put("product_code", "QUICK_WAP_WAY"); }
        else if ("redirect".equalsIgnoreCase(account.config().get("paymentMode"))) {
            method = "alipay.trade.page.pay"; business.put("product_code", "FAST_INSTANT_TRADE_PAY");
        } else {
            business.put("product_code", "FACE_TO_FACE_PAYMENT");
            var params = parameters(account, "alipay.trade.precreate", business);
            params.put("notify_url", request.notifyUrl());
            signParameters(account, params);
            var response = http.send("POST", endpoint(account), Map.of("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8"), form(params));
            try {
                JsonNode result = signedResponse(account, response, "alipay_trade_precreate_response");
                if (!request.orderNo().equals(text(result, "out_trade_no")))
                    throw failure("PAYMENT_MISMATCH", "支付宝预下单订单标识不匹配");
                return payment(request.orderNo(), "", "PENDING", request.amountMinor(), "", text(result, "qr_code"));
            } catch (ApiException e) {
                // A verified business rejection can indicate that QR precreate is not enabled.
                if (!"GATEWAY_REJECTED".equals(e.code())) throw e;
                method = "alipay.trade.page.pay";
                business.put("product_code", "FAST_INSTANT_TRADE_PAY");
            }
        }
        var params = parameters(account, method, business);
        params.put("notify_url", request.notifyUrl());
        if (request.returnUrl() != null && !request.returnUrl().isBlank()) params.put("return_url", request.returnUrl());
        signParameters(account, params);
        return payment(request.orderNo(), "", "PENDING", request.amountMinor(), endpoint(account) + "?" + form(params), "");
    }

    private JsonNode signedResponse(Account account, GatewayHttpClient.Response response, String name) {
        if (response.status() < 200 || response.status() >= 300) throw failure("GATEWAY_UNAVAILABLE", "支付宝请求失败，请查单确认");
        JsonNode envelope = json(mapper, response.body());
        CnGatewayCrypto.verify(rawObject(mapper, response.body(), name), text(envelope, "sign"), alipayKey(account.config()));
        JsonNode node = envelope.get(name);
        if (!"10000".equals(node.path("code").asText())) throw failure("GATEWAY_REJECTED", "支付宝未受理下单，请检查渠道配置");
        return node;
    }

    @Override public PaymentResult query(Account account, String orderNo, String tradeNo) {
        currency(account.currency());
        JsonNode result = invoke(account, "alipay.trade.query", Map.of("out_trade_no", orderNo));
        if (!orderNo.equals(text(result, "out_trade_no"))) throw failure("PAYMENT_MISMATCH", "支付宝订单标识不匹配");
        String status = tradeStatus(text(result, "trade_status"));
        String returnedTrade = result.path("trade_no").asText("");
        if ("PAID".equals(status) && returnedTrade.isBlank()) throw failure("INVALID_GATEWAY_RESPONSE", "支付宝响应缺少交易号");
        return payment(orderNo, returnedTrade, status, minor(text(result, "total_amount")), "", "");
    }

    @Override public Notification verify(Account account, String rawBody, Map<String, String> headers) {
        currency(account.currency());
        Map<String, String> params = parseForm(rawBody);
        if (!"RSA2".equals(params.get("sign_type"))) throw ApiException.badRequest("INVALID_SIGNATURE", "支付宝签名算法无效");
        CnGatewayCrypto.verify(canonical(params, true), required(params, "sign"), alipayKey(account.config()));
        if (!required(account.config(), "appId").equals(required(params, "app_id")))
            throw failure("PAYMENT_MISMATCH", "支付宝应用标识不匹配");
        String seller = account.config().getOrDefault("sellerId", account.config().getOrDefault("merchantId", ""));
        if (!seller.isBlank() && !seller.equals(required(params, "seller_id"))) throw failure("PAYMENT_MISMATCH", "支付宝商户标识不匹配");
        if (params.containsKey("currency")) currency(params.get("currency"));
        try {
            // Alipay retries notifications over hours without promising a refreshed notify_time.
            // Signed event and order identities are deduplicated by the persistent payment service.
            LocalDateTime.parse(required(params, "notify_time"), TIME);
        } catch (Exception e) { throw ApiException.badRequest("INVALID_NOTIFICATION_TIME", "支付宝通知时间无效"); }
        String status = tradeStatus(required(params, "trade_status"));
        if ("PENDING".equals(status)) return null;
        return new Notification(required(params, "notify_id"), required(params, "out_trade_no"), required(params, "trade_no"),
                status, minor(required(params, "total_amount")), "CNY", Map.of("appId", params.get("app_id"), "merchantId", params.getOrDefault("seller_id", "")));
    }

    static Map<String, String> parseForm(String value) {
        try {
            var result = new LinkedHashMap<String, String>();
            for (String part : value.split("&")) {
                String[] pair = part.split("=", 2);
                String name = URLDecoder.decode(pair[0], StandardCharsets.UTF_8);
                String decoded = pair.length == 2 ? URLDecoder.decode(pair[1], StandardCharsets.UTF_8) : "";
                if (result.putIfAbsent(name, decoded) != null) throw new IllegalArgumentException();
            }
            return result;
        } catch (Exception e) { throw ApiException.badRequest("INVALID_NOTIFICATION", "支付宝通知表单无效"); }
    }

    @Override public RefundResult refund(Account account, RefundRequest request) {
        currency(request.currency());
        var result = invoke(account, "alipay.trade.refund", Map.of("out_trade_no", request.orderNo(), "out_request_no", request.refundNo(),
                "refund_amount", major(request.amountMinor()), "refund_reason", request.reason() == null ? "用户退款" : request.reason()));
        validateRefund(result, request);
        if ("Y".equals(result.path("fund_change").asText())) return new RefundResult(request.refundNo(), "SUCCEEDED", request.amountMinor(), "CNY", text(result, "trade_no"));
        return queryRefund(account, request);
    }

    @Override public RefundResult queryRefund(Account account, RefundRequest request) {
        currency(request.currency());
        var result = invoke(account, "alipay.trade.fastpay.refund.query", Map.of("out_trade_no", request.orderNo(), "out_request_no", request.refundNo()));
        // Alipay also returns 10000 without refund_status when this reference has no successful refund.
        if (result.path("refund_status").asText("").isBlank()) {
            for (var identity : Map.of("out_trade_no", request.orderNo(), "out_request_no", request.refundNo()).entrySet()) {
                if (result.hasNonNull(identity.getKey()) && !identity.getValue().equals(text(result, identity.getKey())))
                    throw failure("PAYMENT_MISMATCH", "支付宝退款标识不匹配");
            }
            if (result.hasNonNull("trade_no") && request.tradeNo() != null && !request.tradeNo().isBlank() &&
                    !request.tradeNo().equals(text(result, "trade_no")))
                throw failure("PAYMENT_MISMATCH", "支付宝退款交易号不匹配");
            throw failure("GATEWAY_REFUND_NOT_FOUND", "支付宝尚未找到成功退款记录");
        }
        validateRefund(result, request);
        if (!request.refundNo().equals(text(result, "out_request_no"))) throw failure("PAYMENT_MISMATCH", "支付宝退款标识不匹配");
        return new RefundResult(request.refundNo(), "REFUND_SUCCESS".equals(result.path("refund_status").asText()) ? "SUCCEEDED" : "PENDING",
                request.amountMinor(), "CNY", text(result, "trade_no"));
    }

    private void validateRefund(JsonNode result, RefundRequest request) {
        if (!request.orderNo().equals(text(result, "out_trade_no"))) throw failure("PAYMENT_MISMATCH", "支付宝退款订单不匹配");
        String amount = result.hasNonNull("refund_amount") ? result.path("refund_amount").asText() : result.path("refund_fee").asText();
        if (minor(amount) != request.amountMinor()) throw failure("PAYMENT_MISMATCH", "支付宝退款金额不匹配");
        if (request.tradeNo() != null && !request.tradeNo().isBlank() && !request.tradeNo().equals(text(result, "trade_no")))
            throw failure("PAYMENT_MISMATCH", "支付宝退款交易号不匹配");
    }

    @Override public void cancel(Account account, String orderNo, String tradeNo) {
        try { invoke(account, "alipay.trade.close", Map.of("out_trade_no", orderNo)); }
        catch (ApiException e) { if (!e.code().equals("GATEWAY_ORDER_NOT_FOUND")) throw e; }
    }

    private String tradeStatus(String value) {
        return switch (value) { case "TRADE_SUCCESS", "TRADE_FINISHED" -> "PAID"; case "TRADE_CLOSED" -> "CANCELLED"; default -> "PENDING"; };
    }

    private PaymentResult payment(String order, String trade, String status, long amount, String url, String qr) {
        return new PaymentResult(order, trade, status, amount, "CNY", url, qr, "", "", Map.of());
    }
}
