package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.aiwriter.backend.billing.gateway.CnGatewayCrypto.*;

/** WeChat Pay APIv3 direct merchant adapter with pinned platform public keys. */
@Component
public class WechatPayGateway implements PaymentGateway {
    private static final String BASE = "https://api.mch.weixin.qq.com";
    private final GatewayHttpClient http;
    private final ObjectMapper mapper;

    public WechatPayGateway(GatewayHttpClient http, ObjectMapper mapper) { this.http = http; this.mapper = mapper; }
    @Override public String key() { return "wxpay"; }

    @Override public void validateConfig(Map<String, String> config) {
        for (String name : List.of("appId", "mchId", "certSerial", "publicKeyId")) identifier(required(config, name));
        if (!config.getOrDefault("mpAppId", "").isBlank()) identifier(config.get("mpAppId"));
        if (required(config, "apiV3Key").getBytes(StandardCharsets.UTF_8).length != 32)
            throw ApiException.badRequest("PAYMENT_CONFIG_INVALID", "微信 APIv3 密钥必须为 32 字节");
        privateKey(required(config, "privateKey"));
        publicKey(required(config, "publicKey"));
        currency(config.getOrDefault("currency", "CNY"));
    }

    private String identifier(String value) {
        if (!value.matches("[A-Za-z0-9_]{1,100}")) throw ApiException.badRequest("PAYMENT_CONFIG_INVALID", "微信商户标识格式无效");
        return value;
    }

    private JsonNode invoke(Account account, String method, String path, Map<String, Object> content) {
        String body = content == null ? "" : json(mapper, content);
        String timestamp = Long.toString(Instant.now().getEpochSecond());
        String nonce = UUID.randomUUID().toString().replace("-", "");
        String message = method + "\n" + path + "\n" + timestamp + "\n" + nonce + "\n" + body + "\n";
        String auth = "WECHATPAY2-SHA256-RSA2048 mchid=\"" + identifier(required(account.config(), "mchId")) +
                "\",nonce_str=\"" + nonce + "\",timestamp=\"" + timestamp + "\",serial_no=\"" + identifier(required(account.config(), "certSerial")) +
                "\",signature=\"" + sign(message, required(account.config(), "privateKey")) + "\"";
        var response = http.send(method, BASE + path, Map.of("Authorization", auth, "Accept", "application/json",
                "Content-Type", "application/json", "Wechatpay-Serial", required(account.config(), "publicKeyId")), body);
        var headers = new LinkedHashMap<String, String>();
        response.headers().forEach((key, values) -> { if (!values.isEmpty()) headers.put(key.toLowerCase(java.util.Locale.ROOT), values.getFirst()); });
        verifyEnvelope(account, response.body(), headers);
        if (response.status() < 200 || response.status() >= 300) {
            JsonNode error = json(mapper, response.body());
            if ("ORDER_NOT_EXIST".equals(error.path("code").asText()) || "RESOURCE_NOT_EXISTS".equals(error.path("code").asText()))
                throw failure("GATEWAY_ORDER_NOT_FOUND", "微信支付尚未找到订单");
            throw failure("GATEWAY_REJECTED", "微信支付未受理请求，请查单确认");
        }
        return response.body().isBlank() ? mapper.createObjectNode() : json(mapper, response.body());
    }

    private void verifyEnvelope(Account account, String body, Map<String, String> input) {
        var headers = new LinkedHashMap<String, String>();
        input.forEach((name, value) -> headers.put(name.toLowerCase(java.util.Locale.ROOT), value));
        String timestamp = required(headers, "wechatpay-timestamp");
        try {
            long received = Long.parseLong(timestamp);
            if (received < Instant.now().getEpochSecond() - 300 || received > Instant.now().getEpochSecond() + 300) throw new IllegalArgumentException();
        } catch (Exception e) { throw ApiException.badRequest("INVALID_NOTIFICATION_TIME", "微信支付消息时间无效"); }
        if (!required(account.config(), "publicKeyId").equals(required(headers, "wechatpay-serial")))
            throw ApiException.badRequest("INVALID_SIGNATURE", "微信支付平台公钥标识不匹配");
        CnGatewayCrypto.verify(timestamp + "\n" + required(headers, "wechatpay-nonce") + "\n" + body + "\n",
                required(headers, "wechatpay-signature"), required(account.config(), "publicKey"));
    }

    @Override public PaymentResult create(Account account, PaymentRequest request) {
        currency(account.currency());
        currency(request.currency());
        if (request.orderNo() == null || !request.orderNo().matches("[A-Za-z0-9_|*\\-]{6,32}"))
            throw ApiException.badRequest("INVALID_ORDER_NO", "微信支付订单号必须为 6 至 32 位字母、数字或 _-|* 字符");
        if (request.amountMinor() <= 0 || request.amountMinor() > Integer.MAX_VALUE)
            throw ApiException.badRequest("INVALID_AMOUNT", "微信支付金额无效");
        boolean jsapi = request.openId() != null && !request.openId().isBlank();
        String mode = jsapi ? "jsapi" : request.mobile() ? "h5" : "native";
        String appId = jsapi && !account.config().getOrDefault("mpAppId", "").isBlank() ? account.config().get("mpAppId") : required(account.config(), "appId");
        var content = new LinkedHashMap<String, Object>();
        content.put("appid", appId);
        content.put("mchid", required(account.config(), "mchId"));
        content.put("description", request.subject());
        content.put("out_trade_no", request.orderNo());
        content.put("notify_url", request.notifyUrl());
        content.put("amount", Map.of("total", request.amountMinor(), "currency", "CNY"));
        if (jsapi) content.put("payer", Map.of("openid", request.openId()));
        if ("h5".equals(mode)) {
            if (request.clientIp() == null || request.clientIp().isBlank()) throw ApiException.badRequest("CLIENT_IP_REQUIRED", "微信 H5 支付需要客户端 IP");
            var info = new LinkedHashMap<String, Object>();
            info.put("type", "Wap");
            for (var entry : Map.of("h5AppName", "app_name", "h5AppUrl", "app_url").entrySet()) {
                String value = account.config().getOrDefault(entry.getKey(), "");
                if (!value.isBlank()) info.put(entry.getValue(), value);
            }
            content.put("scene_info", Map.of("payer_client_ip", request.clientIp(), "h5_info", info));
        }
        JsonNode result = invoke(account, "POST", "/v3/pay/transactions/" + mode, content);
        if (jsapi) {
            String timestamp = Long.toString(Instant.now().getEpochSecond());
            String nonce = UUID.randomUUID().toString().replace("-", "");
            String packageValue = "prepay_id=" + text(result, "prepay_id");
            var payload = Map.of("appId", appId, "timeStamp", timestamp, "nonceStr", nonce, "package", packageValue,
                    "signType", "RSA", "paySign", sign(appId + "\n" + timestamp + "\n" + nonce + "\n" + packageValue + "\n", required(account.config(), "privateKey")));
            return payment(request.orderNo(), "", "PENDING", request.amountMinor(), "", "", Map.of("result_type", "jsapi_ready", "jsapi", payload));
        }
        String url = "", qr = "";
        if ("native".equals(mode)) qr = text(result, "code_url");
        else {
            url = text(result, "h5_url");
            if (request.returnUrl() != null && !request.returnUrl().isBlank()) {
                String destination = request.returnUrl() + (request.returnUrl().contains("?") ? "&" : "?") + "out_trade_no=" + encode(request.orderNo()) + "&payment_type=wxpay";
                url += (url.contains("?") ? "&" : "?") + "redirect_url=" + encode(destination);
            }
        }
        return payment(request.orderNo(), "", "PENDING", request.amountMinor(), url, qr, Map.of());
    }

    @Override public PaymentResult query(Account account, String orderNo, String tradeNo) {
        currency(account.currency());
        JsonNode tx = invoke(account, "GET", "/v3/pay/transactions/out-trade-no/" + path(orderNo) + "?mchid=" + encode(required(account.config(), "mchId")), null);
        validateTransaction(account, tx);
        if (!orderNo.equals(text(tx, "out_trade_no"))) throw failure("PAYMENT_MISMATCH", "微信支付订单标识不匹配");
        String status = status(text(tx, "trade_state"));
        String returnedTrade = tx.path("transaction_id").asText("");
        if ("PAID".equals(status) && returnedTrade.isBlank()) throw failure("INVALID_GATEWAY_RESPONSE", "微信支付响应缺少交易号");
        return payment(orderNo, returnedTrade, status, amount(tx.path("amount"), "total"), "", "", Map.of("appId", tx.path("appid").asText(), "merchantId", tx.path("mchid").asText()));
    }

    @Override public Notification verify(Account account, String rawBody, Map<String, String> headers) {
        currency(account.currency());
        verifyEnvelope(account, rawBody, headers);
        JsonNode notification = json(mapper, rawBody);
        if (!"TRANSACTION.SUCCESS".equals(text(notification, "event_type"))) return null;
        JsonNode resource = notification.path("resource");
        if (!"AEAD_AES_256_GCM".equals(text(resource, "algorithm"))) throw ApiException.badRequest("INVALID_NOTIFICATION", "微信支付通知加密算法无效");
        JsonNode tx;
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(required(account.config(), "apiV3Key").getBytes(StandardCharsets.UTF_8), "AES"),
                    new GCMParameterSpec(128, text(resource, "nonce").getBytes(StandardCharsets.UTF_8)));
            cipher.updateAAD(resource.path("associated_data").asText("").getBytes(StandardCharsets.UTF_8));
            tx = json(mapper, new String(cipher.doFinal(Base64.getDecoder().decode(text(resource, "ciphertext"))), StandardCharsets.UTF_8));
        } catch (Exception e) { throw ApiException.badRequest("INVALID_NOTIFICATION", "微信支付通知解密失败"); }
        validateTransaction(account, tx);
        if (!"SUCCESS".equals(text(tx, "trade_state"))) throw ApiException.badRequest("INVALID_NOTIFICATION", "微信支付通知交易状态无效");
        return new Notification(text(notification, "id"), text(tx, "out_trade_no"), text(tx, "transaction_id"), "PAID", amount(tx.path("amount"), "total"),
                "CNY", Map.of("appId", text(tx, "appid"), "merchantId", text(tx, "mchid")));
    }

    private void validateTransaction(Account account, JsonNode tx) {
        String appId = text(tx, "appid");
        if (!required(account.config(), "appId").equals(appId) && !account.config().getOrDefault("mpAppId", "").equals(appId))
            throw failure("PAYMENT_MISMATCH", "微信支付应用标识不匹配");
        if (!required(account.config(), "mchId").equals(text(tx, "mchid"))) throw failure("PAYMENT_MISMATCH", "微信支付商户标识不匹配");
        currency(text(tx.path("amount"), "currency"));
        amount(tx.path("amount"), "total");
    }

    @Override public RefundResult refund(Account account, RefundRequest request) {
        currency(request.currency());
        PaymentResult paid = query(account, request.orderNo(), request.tradeNo());
        if (!"PAID".equals(paid.status()) || request.amountMinor() <= 0 || request.amountMinor() > paid.amountMinor())
            throw ApiException.badRequest("INVALID_REFUND", "微信退款金额或订单状态无效");
        if (request.tradeNo() != null && !request.tradeNo().isBlank() && !request.tradeNo().equals(paid.tradeNo()))
            throw failure("PAYMENT_MISMATCH", "微信退款交易号不匹配");
        var body = new LinkedHashMap<String, Object>();
        body.put("out_trade_no", request.orderNo());
        body.put("out_refund_no", request.refundNo());
        body.put("reason", request.reason() == null ? "用户退款" : request.reason());
        body.put("amount", Map.of("refund", request.amountMinor(), "total", paid.amountMinor(), "currency", "CNY"));
        return refundResult(invoke(account, "POST", "/v3/refund/domestic/refunds", body), request);
    }

    @Override public RefundResult queryRefund(Account account, RefundRequest request) {
        currency(request.currency());
        try {
            return refundResult(invoke(account, "GET", "/v3/refund/domestic/refunds/" + path(request.refundNo()), null), request);
        } catch (ApiException e) {
            if ("GATEWAY_ORDER_NOT_FOUND".equals(e.code()))
                throw failure("GATEWAY_REFUND_NOT_FOUND", "微信支付尚未找到退款记录");
            throw e;
        }
    }

    private RefundResult refundResult(JsonNode result, RefundRequest request) {
        if (!request.orderNo().equals(text(result, "out_trade_no")) || !request.refundNo().equals(text(result, "out_refund_no")) ||
                amount(result.path("amount"), "refund") != request.amountMinor()) throw failure("PAYMENT_MISMATCH", "微信退款金额或标识不匹配");
        currency(text(result.path("amount"), "currency"));
        String trade = text(result, "transaction_id");
        if (request.tradeNo() != null && !request.tradeNo().isBlank() && !request.tradeNo().equals(trade))
            throw failure("PAYMENT_MISMATCH", "微信退款交易号不匹配");
        String refundStatus = switch (text(result, "status")) { case "SUCCESS" -> "SUCCEEDED"; case "CLOSED", "ABNORMAL" -> "FAILED"; default -> "PENDING"; };
        return new RefundResult(request.refundNo(), refundStatus, request.amountMinor(), "CNY", trade);
    }

    @Override public void cancel(Account account, String orderNo, String tradeNo) {
        invoke(account, "POST", "/v3/pay/transactions/out-trade-no/" + path(orderNo) + "/close", Map.of("mchid", required(account.config(), "mchId")));
    }

    private String path(String value) { return encode(value).replace("+", "%20"); }
    private long amount(JsonNode node, String name) {
        JsonNode amount = node.get(name);
        if (amount == null || !amount.isIntegralNumber() || !amount.canConvertToLong() || amount.longValue() <= 0)
            throw failure("INVALID_GATEWAY_RESPONSE", "微信支付金额无效");
        return amount.longValue();
    }
    private String status(String value) {
        return switch (value) { case "SUCCESS" -> "PAID"; case "CLOSED", "REVOKED" -> "CANCELLED"; case "PAYERROR" -> "FAILED"; default -> "PENDING"; };
    }
    private PaymentResult payment(String order, String trade, String status, long amount, String url, String qr, Map<String, Object> extra) {
        return new PaymentResult(order, trade, status, amount, "CNY", url, qr, "", "", extra);
    }
}
