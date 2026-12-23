package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;

import static com.aiwriter.backend.billing.gateway.PaymentGateway.*;
import static org.junit.jupiter.api.Assertions.*;

class ChineseGatewayTest {
    private static KeyPair merchant;
    private static KeyPair platform;
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String API_KEY = "0123456789abcdef0123456789abcdef";

    @BeforeAll static void keys() throws Exception {
        var generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        merchant = generator.generateKeyPair();
        platform = generator.generateKeyPair();
    }

    record Call(String method, String url, Map<String, String> headers, String body) {}
    static class MockTransport extends GatewayHttpClient {
        Function<Call, Response> handler;
        int calls;
        @Override public Response send(String method, String url, Map<String, String> headers, String body) {
            calls++;
            return handler.apply(new Call(method, url, headers, body));
        }
    }

    private static Account alipay(Map<String, String> extra) {
        var config = new LinkedHashMap<>(Map.of("appId", "app123", "sellerId", "seller123", "privateKey", privatePem(merchant), "publicKey", publicPem(platform)));
        config.putAll(extra);
        return new Account(UUID.randomUUID(), "alipay", "Alipay", "CNY", List.of("alipay"), config);
    }
    private static Account wechat() {
        return new Account(UUID.randomUUID(), "wxpay", "WeChat", "CNY", List.of("wxpay"), Map.of("appId", "wx123", "mchId", "mch123",
                "certSerial", "serial123", "privateKey", privatePem(merchant), "publicKey", publicPem(platform), "publicKeyId", "PUB_KEY_ID_123", "apiV3Key", API_KEY));
    }
    private static PaymentRequest request(boolean mobile, String openId) {
        return request("writer_order_123", mobile, openId);
    }
    private static PaymentRequest request(String orderNo, boolean mobile, String openId) {
        return new PaymentRequest(orderNo, 1999, "CNY", "写作会员", "wxpay", "https://writer.example.test/notify", "https://writer.example.test/payment/result", "127.0.0.1", mobile, openId);
    }
    private static String privatePem(KeyPair key) { return "-----BEGIN PRIVATE KEY-----\n" + Base64.getEncoder().encodeToString(key.getPrivate().getEncoded()) + "\n-----END PRIVATE KEY-----"; }
    private static String publicPem(KeyPair key) { return "-----BEGIN PUBLIC KEY-----\n" + Base64.getEncoder().encodeToString(key.getPublic().getEncoded()) + "\n-----END PUBLIC KEY-----"; }
    private static String sign(KeyPair key, String message) {
        try {
            var signature = Signature.getInstance("SHA256withRSA");
            signature.initSign(key.getPrivate());
            signature.update(message.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(signature.sign());
        } catch (Exception e) { throw new AssertionError(e); }
    }
    private static boolean valid(KeyPair key, String message, String signature) {
        try {
            var verifier = Signature.getInstance("SHA256withRSA");
            verifier.initVerify(key.getPublic());
            verifier.update(message.getBytes(StandardCharsets.UTF_8));
            return verifier.verify(Base64.getDecoder().decode(signature));
        } catch (Exception e) { throw new AssertionError(e); }
    }
    private static String json(Object value) {
        try { return MAPPER.writeValueAsString(value); } catch (Exception e) { throw new AssertionError(e); }
    }
    private static GatewayHttpClient.Response aliResponse(String method, Map<String, Object> data) {
        String raw = json(data);
        return new GatewayHttpClient.Response(200, "{\"" + method.replace('.', '_') + "_response\":" + raw + ",\"sign\":\"" + sign(platform, raw) + "\"}", Map.of());
    }
    private static Map<String, String> aliNotification() {
        return new LinkedHashMap<>(Map.of("app_id", "app123", "seller_id", "seller123", "out_trade_no", "writer_order_123", "trade_no", "ali_trade_1",
                "trade_status", "TRADE_SUCCESS", "total_amount", "19.99", "notify_id", "notify_1", "notify_time",
                DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").format(LocalDateTime.now(ZoneId.of("Asia/Shanghai"))), "sign_type", "RSA2"));
    }
    private static String aliSignedForm(Map<String, String> values) {
        values.put("sign", sign(platform, CnGatewayCrypto.canonical(values, true)));
        return CnGatewayCrypto.form(values);
    }
    private static Map<String, String> wxHeaders(String body, long timestamp) {
        String nonce = "notification-nonce";
        return Map.of("Wechatpay-Timestamp", Long.toString(timestamp), "Wechatpay-Nonce", nonce, "Wechatpay-Serial", "PUB_KEY_ID_123",
                "Wechatpay-Signature", sign(platform, timestamp + "\n" + nonce + "\n" + body + "\n"));
    }
    private static GatewayHttpClient.Response wxResponse(int status, Object value) {
        String body = value == null ? "" : json(value);
        var headers = new LinkedHashMap<String, List<String>>();
        wxHeaders(body, Instant.now().getEpochSecond()).forEach((name, field) -> headers.put(name, List.of(field)));
        return new GatewayHttpClient.Response(status, body, headers);
    }
    private static Map<String, Object> transaction(String merchantId) {
        return Map.of("appid", "wx123", "mchid", merchantId, "out_trade_no", "writer_order_123", "transaction_id", "wx_trade_1",
                "trade_state", "SUCCESS", "amount", Map.of("total", 1999, "currency", "CNY"));
    }
    private static String encryptedNotification(Map<String, Object> transaction) throws Exception {
        var cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(API_KEY.getBytes(StandardCharsets.UTF_8), "AES"), new GCMParameterSpec(128, "0123456789ab".getBytes(StandardCharsets.UTF_8)));
        cipher.updateAAD("transaction".getBytes(StandardCharsets.UTF_8));
        String ciphertext = Base64.getEncoder().encodeToString(cipher.doFinal(json(transaction).getBytes(StandardCharsets.UTF_8)));
        return json(Map.of("id", "wx_event_1", "event_type", "TRANSACTION.SUCCESS", "resource", Map.of("algorithm", "AEAD_AES_256_GCM", "nonce", "0123456789ab", "associated_data", "transaction", "ciphertext", ciphertext)));
    }

    @Test void alipayDesktopAndMobileHaveValidRsa2RedirectsAndNeverExposePageUrlAsQr() throws Exception {
        var transport = new MockTransport();
        transport.handler = call -> { fail("redirect payment must not send a provider request"); return null; };
        var gateway = new AlipayGateway(transport, MAPPER);
        Account account = alipay(Map.of("paymentMode", "redirect"));
        gateway.validateConfig(account.config());
        for (boolean mobile : List.of(false, true)) {
            PaymentResult result = gateway.create(account, request(mobile, ""));
            var params = AlipayGateway.parseForm(URI.create(result.payUrl()).getRawQuery());
            assertTrue(valid(merchant, CnGatewayCrypto.canonical(params, false), params.get("sign")));
            assertEquals(mobile ? "alipay.trade.wap.pay" : "alipay.trade.page.pay", params.get("method"));
            assertEquals("19.99", MAPPER.readTree(params.get("biz_content")).path("total_amount").asText());
            assertEquals("", result.qrCode());
        }
        assertEquals(0, transport.calls);
    }

    @Test void alipayQrAndQueryRequireValidSignedResponseObjects() {
        var transport = new MockTransport();
        transport.handler = call -> {
            var params = AlipayGateway.parseForm(call.body());
            assertTrue(valid(merchant, CnGatewayCrypto.canonical(params, false), params.get("sign")));
            return aliResponse(params.get("method"), Map.of("code", "10000", "qr_code", "https://qr.alipay.com/example", "out_trade_no", "writer_order_123", "trade_no", "ali_trade_1", "trade_status", "TRADE_SUCCESS", "total_amount", "19.99"));
        };
        var gateway = new AlipayGateway(transport, MAPPER);
        assertEquals("https://qr.alipay.com/example", gateway.create(alipay(Map.of()), request(false, "")).qrCode());
        assertEquals("PAID", gateway.query(alipay(Map.of()), "writer_order_123", "").status());
        transport.handler = call -> new GatewayHttpClient.Response(200, "{\"alipay_trade_query_response\":{\"code\":\"10000\"},\"sign\":\"bad\"}", Map.of());
        assertEquals("INVALID_SIGNATURE", assertThrows(ApiException.class, () -> gateway.query(alipay(Map.of()), "writer_order_123", "")).code());
    }

    @Test void alipayFallsBackAfterSignedQrRejectionAndRejectsDuplicateResponseObjects() {
        var transport = new MockTransport();
        transport.handler = call -> aliResponse("alipay.trade.precreate", Map.of("code", "40004", "sub_code", "ACQ.ACCESS_FORBIDDEN"));
        var gateway = new AlipayGateway(transport, MAPPER);
        var result = gateway.create(alipay(Map.of()), request(false, ""));
        assertEquals("alipay.trade.page.pay", AlipayGateway.parseForm(URI.create(result.payUrl()).getRawQuery()).get("method"));
        assertEquals("", result.qrCode());
        transport.handler = call -> {
            String raw = "{\"code\":\"10000\",\"out_trade_no\":\"writer_order_123\",\"total_amount\":\"19.99\",\"trade_status\":\"WAIT_BUYER_PAY\"}";
            return new GatewayHttpClient.Response(200, "{\"alipay_trade_query_response\":" + raw + ",\"alipay_trade_query_response\":{\"code\":\"10000\",\"trade_status\":\"TRADE_SUCCESS\"},\"sign\":\"" + sign(platform, raw) + "\"}", Map.of());
        };
        assertEquals("INVALID_GATEWAY_RESPONSE", assertThrows(ApiException.class, () -> gateway.query(alipay(Map.of()), "writer_order_123", "")).code());
    }

    @Test void alipaySignedQrSuccessMustBindTheRequestedMerchantOrderWithoutFallback() {
        var transport = new MockTransport();
        var gateway = new AlipayGateway(transport, MAPPER);
        for (String orderNo : List.of("another_order", "", "missing")) {
            var result = new LinkedHashMap<String, Object>(Map.of("code", "10000", "qr_code", "https://qr.alipay.com/another-order"));
            if (!"missing".equals(orderNo)) result.put("out_trade_no", orderNo);
            transport.handler = call -> aliResponse("alipay.trade.precreate", result);
            ApiException error = assertThrows(ApiException.class, () -> gateway.create(alipay(Map.of()), request(false, "")));
            assertEquals("another_order".equals(orderNo) ? "PAYMENT_MISMATCH" : "INVALID_GATEWAY_RESPONSE", error.code());
        }
        assertEquals(3, transport.calls);
    }

    @Test void signedMissingOrdersArePropagatedAndPendingOrdersKeepTheirAuthoritativeAmounts() {
        var aliTransport = new MockTransport();
        var alipay = new AlipayGateway(aliTransport, MAPPER);
        aliTransport.handler = call -> aliResponse("alipay.trade.query", Map.of("code", "40004", "sub_code", "ACQ.TRADE_NOT_EXIST"));
        assertEquals("GATEWAY_ORDER_NOT_FOUND", assertThrows(ApiException.class, () -> alipay.query(alipay(Map.of()), "writer_order_123", "")).code());
        aliTransport.handler = call -> aliResponse("alipay.trade.query", Map.of("code", "10000", "out_trade_no", "writer_order_123", "total_amount", "19.99", "trade_status", "WAIT_BUYER_PAY"));
        PaymentResult aliPending = alipay.query(alipay(Map.of()), "writer_order_123", "");
        assertEquals("PENDING", aliPending.status());
        assertEquals(1999, aliPending.amountMinor());
        assertEquals("", aliPending.tradeNo());

        var wxTransport = new MockTransport();
        var wechat = new WechatPayGateway(wxTransport, MAPPER);
        for (String code : List.of("ORDER_NOT_EXIST", "RESOURCE_NOT_EXISTS")) {
            wxTransport.handler = call -> wxResponse(404, Map.of("code", code, "message", "订单不存在"));
            assertEquals("GATEWAY_ORDER_NOT_FOUND", assertThrows(ApiException.class, () -> wechat.query(wechat(), "writer_order_123", "")).code());
        }
        var tx = new LinkedHashMap<>(transaction("mch123"));
        tx.remove("transaction_id");
        tx.put("trade_state", "NOTPAY");
        wxTransport.handler = call -> wxResponse(200, tx);
        PaymentResult wxPending = wechat.query(wechat(), "writer_order_123", "");
        assertEquals("PENDING", wxPending.status());
        assertEquals(1999, wxPending.amountMinor());
        assertEquals("", wxPending.tradeNo());
    }

    @Test void alipayNotificationBindsMerchantAmountAndRejectsTamperingMalformedTimeAndDuplicateFields() {
        var gateway = new AlipayGateway(new MockTransport(), MAPPER);
        String body = aliSignedForm(aliNotification());
        Notification result = gateway.verify(alipay(Map.of()), body, Map.of());
        assertEquals(1999, result.amountMinor());
        assertEquals("CNY", result.currency());
        assertEquals("seller123", result.metadata().get("merchantId"));
        assertThrows(ApiException.class, () -> gateway.verify(alipay(Map.of()), body.replace("19.99", "0.01"), Map.of()));
        var wrongMerchant = aliNotification();
        wrongMerchant.put("seller_id", "another_seller");
        assertEquals("PAYMENT_MISMATCH", assertThrows(ApiException.class, () -> gateway.verify(alipay(Map.of()), aliSignedForm(wrongMerchant), Map.of())).code());
        for (String timestamp : List.of("2026-02-30 00:00:00", "2026-12-16 25:00:00", "2026-12-16T00:00:00", "")) {
            var malformedTime = aliNotification();
            malformedTime.put("notify_time", timestamp);
            assertEquals("INVALID_NOTIFICATION_TIME", assertThrows(ApiException.class, () -> gateway.verify(alipay(Map.of()), aliSignedForm(malformedTime), Map.of())).code());
        }
        var missingTime = aliNotification();
        missingTime.remove("notify_time");
        assertEquals("INVALID_NOTIFICATION_TIME", assertThrows(ApiException.class, () -> gateway.verify(alipay(Map.of()), aliSignedForm(missingTime), Map.of())).code());
        assertThrows(ApiException.class, () -> gateway.verify(alipay(Map.of()), body + "&app_id=app123", Map.of()));
        var malformed = aliNotification();
        malformed.put("total_amount", "0.001");
        assertThrows(ApiException.class, () -> gateway.verify(alipay(Map.of()), aliSignedForm(malformed), Map.of()));
    }

    @Test void alipayAcceptsAuthenticatedDelayedRetriesWithTheSameEventIdentity() {
        var gateway = new AlipayGateway(new MockTransport(), MAPPER);
        var timestamps = List.of(
                LocalDateTime.now(ZoneId.of("Asia/Shanghai")).minusMinutes(10),
                LocalDateTime.now(ZoneId.of("Asia/Shanghai")).minusHours(2),
                LocalDateTime.now(ZoneId.of("Asia/Shanghai")).minusHours(26),
                LocalDateTime.of(2020, 1, 1, 0, 0));
        for (LocalDateTime timestamp : timestamps) {
            var params = aliNotification();
            params.put("notify_time", DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss").format(timestamp));
            String body = aliSignedForm(params);
            Notification first = gateway.verify(alipay(Map.of()), body, Map.of());
            Notification retry = gateway.verify(alipay(Map.of()), body, Map.of());
            assertEquals(first, retry);
            assertEquals("notify_1", retry.eventId());
            assertEquals("writer_order_123", retry.orderNo());
            assertEquals("ali_trade_1", retry.tradeNo());
            assertEquals("PAID", retry.status());
            assertEquals(1999, retry.amountMinor());
            assertEquals("INVALID_SIGNATURE", assertThrows(ApiException.class, () -> gateway.verify(alipay(Map.of()), body.replace("19.99", "0.01"), Map.of())).code());
        }
    }

    @Test void alipayRefundUsesStableMerchantRefundNumberAndChecksQueryIdentity() {
        var transport = new MockTransport();
        transport.handler = call -> {
            var params = AlipayGateway.parseForm(call.body());
            var biz = CnGatewayCrypto.json(MAPPER, params.get("biz_content"));
            assertFalse(biz.path("out_request_no").asText().isBlank());
            return aliResponse(params.get("method"), Map.of("code", "10000", "out_trade_no", "writer_order_123", "trade_no", "ali_trade_1",
                    "out_request_no", "refund_fixed_1", "refund_fee", "19.99", "refund_amount", "19.99", "fund_change", "Y", "refund_status", "REFUND_SUCCESS"));
        };
        var gateway = new AlipayGateway(transport, MAPPER);
        var refund = new RefundRequest("writer_order_123", "ali_trade_1", "refund_fixed_1", 1999, "CNY", "requested");
        assertEquals("SUCCEEDED", gateway.refund(alipay(Map.of()), refund).status());
        assertEquals("SUCCEEDED", gateway.queryRefund(alipay(Map.of()), refund).status());
        assertThrows(ApiException.class, () -> gateway.queryRefund(alipay(Map.of()), new RefundRequest(refund.orderNo(), refund.tradeNo(), "refund_wrong", 1999, "CNY", "")));
    }

    @Test void wechatNativeH5AndJsapiSignTheExactRequestBodyAndValidateSignedResponses() throws Exception {
        var transport = new MockTransport();
        transport.handler = call -> {
            var values = new LinkedHashMap<String, String>();
            var matcher = Pattern.compile("([a-z_]+)=\"([^\"]+)\"").matcher(call.headers().get("Authorization"));
            while (matcher.find()) values.put(matcher.group(1), matcher.group(2));
            URI uri = URI.create(call.url());
            String path = uri.getRawPath() + (uri.getRawQuery() == null ? "" : "?" + uri.getRawQuery());
            assertTrue(valid(merchant, call.method() + "\n" + path + "\n" + values.get("timestamp") + "\n" + values.get("nonce_str") + "\n" + call.body() + "\n", values.get("signature")));
            assertEquals("mch123", values.get("mchid"));
            var payload = CnGatewayCrypto.json(MAPPER, call.body());
            assertEquals(1999, payload.path("amount").path("total").asLong());
            if (uri.getPath().endsWith("native")) return wxResponse(200, Map.of("code_url", "weixin://wxpay/example"));
            if (uri.getPath().endsWith("h5")) {
                assertEquals("127.0.0.1", payload.path("scene_info").path("payer_client_ip").asText());
                return wxResponse(200, Map.of("h5_url", "https://wx.tenpay.com/cgi-bin/mmpayweb-bin/checkmweb?prepay_id=test"));
            }
            assertEquals("openid123", payload.path("payer").path("openid").asText());
            return wxResponse(200, Map.of("prepay_id", "prepay123"));
        };
        var gateway = new WechatPayGateway(transport, MAPPER);
        gateway.validateConfig(wechat().config());
        assertEquals("weixin://wxpay/example", gateway.create(wechat(), request(false, "")).qrCode());
        assertTrue(gateway.create(wechat(), request(true, "")).payUrl().contains("redirect_url="));
        PaymentResult jsapi = gateway.create(wechat(), request(true, "openid123"));
        @SuppressWarnings("unchecked") var payload = (Map<String, String>) jsapi.extra().get("jsapi");
        assertTrue(valid(merchant, payload.get("appId") + "\n" + payload.get("timeStamp") + "\n" + payload.get("nonceStr") + "\n" + payload.get("package") + "\n", payload.get("paySign")));
        transport.handler = call -> new GatewayHttpClient.Response(200, "{\"code_url\":\"weixin://fake\"}", Map.of());
        assertThrows(ApiException.class, () -> gateway.create(wechat(), request(false, "")));
    }

    @Test void wechatRejectsInvalidMerchantOrderNumbersBeforeSendingAnyRequest() {
        var transport = new MockTransport();
        var gateway = new WechatPayGateway(transport, MAPPER);
        transport.handler = call -> wxResponse(200, Map.of("code_url", "weixin://wxpay/example"));
        for (String orderNo : List.of("123456", "a".repeat(32), "a_1-|*")) {
            assertEquals(orderNo, gateway.create(wechat(), request(orderNo, false, "")).orderNo());
        }
        assertEquals(3, transport.calls);
        for (String orderNo : java.util.Arrays.asList(null, "", "12345", "a".repeat(33), "订单编号1234", "abc/def", "abc def", "abc@def")) {
            assertEquals("INVALID_ORDER_NO", assertThrows(ApiException.class, () -> gateway.create(wechat(), request(orderNo, false, ""))).code());
        }
        assertEquals(3, transport.calls);
    }

    @Test void wechatVerifiesRsaEnvelopeThenDecryptsAesGcmAndBindsMerchant() throws Exception {
        var gateway = new WechatPayGateway(new MockTransport(), MAPPER);
        String body = encryptedNotification(transaction("mch123"));
        var headers = wxHeaders(body, Instant.now().getEpochSecond());
        Notification notification = gateway.verify(wechat(), body, headers);
        assertEquals("PAID", notification.status());
        assertEquals(1999, notification.amountMinor());
        assertEquals("wx_trade_1", notification.tradeNo());
        assertEquals("mch123", notification.metadata().get("merchantId"));
        assertEquals("INVALID_SIGNATURE", assertThrows(ApiException.class, () -> gateway.verify(wechat(), body + " ", headers)).code());
        assertEquals("INVALID_NOTIFICATION_TIME", assertThrows(ApiException.class, () -> gateway.verify(wechat(), body, wxHeaders(body, Instant.now().minusSeconds(600).getEpochSecond()))).code());
        String wrongMerchant = encryptedNotification(transaction("other_merchant"));
        assertEquals("PAYMENT_MISMATCH", assertThrows(ApiException.class, () -> gateway.verify(wechat(), wrongMerchant, wxHeaders(wrongMerchant, Instant.now().getEpochSecond()))).code());
        var wrongCurrencyTx = new LinkedHashMap<>(transaction("mch123"));
        wrongCurrencyTx.put("amount", Map.of("total", 1999, "currency", "USD"));
        String wrongCurrency = encryptedNotification(wrongCurrencyTx);
        assertEquals("UNSUPPORTED_CURRENCY", assertThrows(ApiException.class, () -> gateway.verify(wechat(), wrongCurrency, wxHeaders(wrongCurrency, Instant.now().getEpochSecond()))).code());
        String irrelevant = json(Map.of("id", "event2", "event_type", "REFUND.SUCCESS"));
        assertNull(gateway.verify(wechat(), irrelevant, wxHeaders(irrelevant, Instant.now().getEpochSecond())));
        String brokenCiphertext = body.replace("AEAD_AES_256_GCM", "AES_INVALID");
        assertThrows(ApiException.class, () -> gateway.verify(wechat(), brokenCiphertext, wxHeaders(brokenCiphertext, Instant.now().getEpochSecond())));
    }

    @Test void wechatRefundQueriesAuthoritativeTotalAndBindsRefundResponse() {
        var transport = new MockTransport();
        transport.handler = call -> {
            if (call.url().contains("/pay/transactions/")) return wxResponse(200, transaction("mch123"));
            if (call.method().equals("POST")) {
                var body = CnGatewayCrypto.json(MAPPER, call.body());
                assertEquals(1999, body.path("amount").path("total").asLong());
                assertEquals(999, body.path("amount").path("refund").asLong());
                assertEquals("refund_fixed_1", body.path("out_refund_no").asText());
            }
            return wxResponse(200, Map.of("out_trade_no", "writer_order_123", "out_refund_no", "refund_fixed_1", "transaction_id", "wx_trade_1", "status", "SUCCESS", "amount", Map.of("refund", 999, "currency", "CNY")));
        };
        var gateway = new WechatPayGateway(transport, MAPPER);
        var request = new RefundRequest("writer_order_123", "wx_trade_1", "refund_fixed_1", 999, "CNY", "requested");
        assertEquals("SUCCEEDED", gateway.refund(wechat(), request).status());
        assertEquals("SUCCEEDED", gateway.queryRefund(wechat(), request).status());
        assertThrows(ApiException.class, () -> gateway.queryRefund(wechat(), new RefundRequest("writer_order_123", "wx_trade_1", "refund_other", 999, "CNY", "")));
    }

    @Test void signedMissingRefundQueriesUseOneDistinctErrorAndNeverSubmitARefund() {
        var refund = new RefundRequest("writer_order_123", "ali_trade_1", "refund_fixed_1", 1999, "CNY", "requested");
        var aliTransport = new MockTransport();
        var alipay = new AlipayGateway(aliTransport, MAPPER);
        for (String code : List.of("ACQ.TRADE_NOT_EXIST", "TRADE_NOT_EXIST")) {
            aliTransport.handler = call -> {
                assertEquals("alipay.trade.fastpay.refund.query", AlipayGateway.parseForm(call.body()).get("method"));
                return aliResponse("alipay.trade.fastpay.refund.query", Map.of("code", "40004", "sub_code", code));
            };
            assertEquals("GATEWAY_REFUND_NOT_FOUND", assertThrows(ApiException.class, () -> alipay.queryRefund(alipay(Map.of()), refund)).code());
        }
        aliTransport.handler = call -> aliResponse("alipay.trade.fastpay.refund.query", Map.of("code", "10000", "out_trade_no", refund.orderNo(), "out_request_no", refund.refundNo(), "trade_no", refund.tradeNo()));
        assertEquals("GATEWAY_REFUND_NOT_FOUND", assertThrows(ApiException.class, () -> alipay.queryRefund(alipay(Map.of()), refund)).code());
        aliTransport.handler = call -> aliResponse("alipay.trade.fastpay.refund.query", Map.of("code", "10000", "out_trade_no", "another_order"));
        assertEquals("PAYMENT_MISMATCH", assertThrows(ApiException.class, () -> alipay.queryRefund(alipay(Map.of()), refund)).code());
        assertEquals(4, aliTransport.calls);

        var wxTransport = new MockTransport();
        var wechat = new WechatPayGateway(wxTransport, MAPPER);
        wxTransport.handler = call -> {
            assertEquals("GET", call.method());
            assertTrue(call.url().endsWith("/refunds/refund_fixed_1"));
            return wxResponse(404, Map.of("code", "RESOURCE_NOT_EXISTS", "message", "退款单不存在"));
        };
        var wxRefund = new RefundRequest(refund.orderNo(), "wx_trade_1", refund.refundNo(), 1999, "CNY", "requested");
        assertEquals("GATEWAY_REFUND_NOT_FOUND", assertThrows(ApiException.class, () -> wechat.queryRefund(wechat(), wxRefund)).code());
        assertEquals(1, wxTransport.calls);
        wxTransport.handler = call -> new GatewayHttpClient.Response(404, json(Map.of("code", "RESOURCE_NOT_EXISTS")), Map.of());
        assertNotEquals("GATEWAY_REFUND_NOT_FOUND", assertThrows(ApiException.class, () -> wechat.queryRefund(wechat(), wxRefund)).code());
    }

    @Test void channelCancellationUsesProviderCloseAndChecksAuthenticatedResponses() {
        var aliTransport = new MockTransport();
        aliTransport.handler = call -> {
            var params = AlipayGateway.parseForm(call.body());
            assertEquals("alipay.trade.close", params.get("method"));
            assertTrue(valid(merchant, CnGatewayCrypto.canonical(params, false), params.get("sign")));
            return aliResponse("alipay.trade.close", Map.of("code", "10000"));
        };
        new AlipayGateway(aliTransport, MAPPER).cancel(alipay(Map.of()), "writer_order_123", "");
        var wxTransport = new MockTransport();
        wxTransport.handler = call -> {
            assertEquals("POST", call.method());
            assertTrue(call.url().endsWith("/writer_order_123/close"));
            assertEquals("mch123", CnGatewayCrypto.json(MAPPER, call.body()).path("mchid").asText());
            return wxResponse(204, null);
        };
        new WechatPayGateway(wxTransport, MAPPER).cancel(wechat(), "writer_order_123", "");
        assertEquals(1, wxTransport.calls);
    }
}
