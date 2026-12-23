package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.aiwriter.backend.billing.gateway.InternationalGatewaySupport.form;
import static com.aiwriter.backend.billing.gateway.InternationalGatewaySupport.hmac;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class InternationalGatewaysTest {
    private final ObjectMapper mapper = new ObjectMapper();
    private final GatewayHttpClient http = mock(GatewayHttpClient.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-16T12:00:00Z"), ZoneOffset.UTC);

    private PaymentGateway.Account stripe() {
        return account("stripe", "USD", Map.of("secretKey", "sk_test_fixture", "publishableKey", "pk_test_fixture", "webhookSecret", "whsec_fixture"));
    }

    private PaymentGateway.Account airwallex() {
        return account("airwallex", "USD", Map.of("clientId", "client_fixture", "apiKey", "api_fixture",
                "webhookSecret", "air_fixture", "accountId", "account_fixture", "apiBase", "https://api-demo.airwallex.com/api/v1"));
    }

    private PaymentGateway.Account easy() {
        return account("easypay", "CNY", Map.of("pid", "1001", "pkey", "key_fixture", "apiBase", "https://merchant.example/mapi.php?removed=yes"));
    }

    private PaymentGateway.Account account(String key, String currency, Map<String, String> config) {
        return new PaymentGateway.Account(UUID.randomUUID(), key, key, currency, List.of("card", "wxpay"), config);
    }

    private GatewayHttpClient.Response json(String body) { return new GatewayHttpClient.Response(200, body, Map.of()); }

    private String stripeEvent() {
        return "{\"id\":\"evt_fixture\",\"type\":\"payment_intent.succeeded\",\"data\":{\"object\":{\"id\":\"pi_fixture\",\"status\":\"succeeded\",\"amount\":1250,\"amount_received\":1250,\"currency\":\"usd\",\"metadata\":{\"orderId\":\"order_fixture\"}}}}";
    }

    private Map<String, String> stripeHeaders(String body, long timestamp) {
        return Map.of("Stripe-Signature", "t=" + timestamp + ",v1=" + "00".repeat(32) + ",v1="
                + hmac("whsec_fixture", timestamp + "." + body));
    }

    private String airEvent() {
        return "{\"id\":\"evt_fixture\",\"name\":\"payment_intent.succeeded\",\"account_id\":\"account_fixture\",\"data\":{\"object\":{\"id\":\"int_fixture\",\"status\":\"SUCCEEDED\",\"merchant_order_id\":\"order_fixture\",\"amount\":12.50,\"currency\":\"USD\"}}}";
    }

    private Map<String, String> airHeaders(String body, long timestamp) {
        return Map.of("X-Timestamp", Long.toString(timestamp), "X-Signature", hmac("air_fixture", timestamp + body));
    }

    @Test void stripeAcceptsAnyMatchingV1AndExtractsActualAmount() {
        var gateway = new StripeGateway(http, mapper, clock);
        var result = gateway.verify(stripe(), stripeEvent(), stripeHeaders(stripeEvent(), clock.instant().getEpochSecond()));
        assertEquals("order_fixture", result.orderNo());
        assertEquals("pi_fixture", result.tradeNo());
        assertEquals("PAID", result.status());
        assertEquals(1250, result.amountMinor());
        assertEquals("USD", result.currency());
        verifyNoInteractions(http);
    }

    @Test void stripeRejectsTamperingExpiredAndFutureTimestamp() {
        var gateway = new StripeGateway(http, mapper, clock);
        long timestamp = clock.instant().getEpochSecond();
        assertThrows(ApiException.class, () -> gateway.verify(stripe(), stripeEvent() + " ", stripeHeaders(stripeEvent(), timestamp)));
        assertThrows(ApiException.class, () -> gateway.verify(stripe(), stripeEvent(), stripeHeaders(stripeEvent(), timestamp - 301)));
        assertThrows(ApiException.class, () -> gateway.verify(stripe(), stripeEvent(), stripeHeaders(stripeEvent(), timestamp + 301)));
        assertThrows(ApiException.class, () -> gateway.verify(stripe(), stripeEvent(), Map.of("Stripe-Signature", "v1=00")));
    }

    @Test void stripeRejectsFractionalAmountAndEventStatusMismatchEvenWhenSigned() {
        var gateway = new StripeGateway(http, mapper, clock);
        String fractional = stripeEvent().replace("\"amount_received\":1250", "\"amount_received\":12.5");
        assertThrows(ApiException.class, () -> gateway.verify(stripe(), fractional, stripeHeaders(fractional, clock.instant().getEpochSecond())));
        String pending = stripeEvent().replace("\"status\":\"succeeded\"", "\"status\":\"processing\"");
        assertThrows(ApiException.class, () -> gateway.verify(stripe(), pending, stripeHeaders(pending, clock.instant().getEpochSecond())));
        String duplicate = stripeEvent().replace("\"amount_received\":1250", "\"amount_received\":1250,\"amount_received\":1");
        assertThrows(ApiException.class, () -> gateway.verify(stripe(), duplicate, stripeHeaders(duplicate, clock.instant().getEpochSecond())));
    }

    @Test void stripeCreateUsesIntegerAmountsAndStableIdempotency() {
        when(http.send(eq("POST"), eq("https://api.stripe.com/v1/payment_intents"), anyMap(), anyString()))
                .thenReturn(json("{\"id\":\"pi_fixture\",\"status\":\"requires_payment_method\",\"amount\":1250,\"currency\":\"usd\",\"client_secret\":\"secret_fixture\",\"metadata\":{\"orderId\":\"order_fixture\"}}"));
        var gateway = new StripeGateway(http, mapper, clock);
        var request = new PaymentGateway.PaymentRequest("order_fixture", 1250, "USD", "subject", "card", "https://writer.example/notify", "https://writer.example/return", "127.0.0.1", false, null);
        var result = gateway.create(stripe(), request);
        var body = ArgumentCaptor.forClass(String.class);
        verify(http).send(eq("POST"), eq("https://api.stripe.com/v1/payment_intents"), argThat(headers -> headers.get("Idempotency-Key").equals("pi-order_fixture")), body.capture());
        Map<String, String> params = EasyPayGateway.parseForm(body.getValue());
        assertEquals("1250", params.get("amount"));
        assertEquals("order_fixture", params.get("metadata[orderId]"));
        assertEquals("wechat_pay", params.get("payment_method_types[1]"));
        assertEquals("web", params.get("payment_method_options[wechat_pay][client]"));
        assertEquals("secret_fixture", result.clientSecret());
    }

    @Test void stripeIgnoresVerifiedIrrelevantEvent() {
        String event = "{\"id\":\"evt_fixture\",\"type\":\"customer.updated\"}";
        assertNull(new StripeGateway(http, mapper, clock).verify(stripe(), event, stripeHeaders(event, clock.instant().getEpochSecond())));
    }

    @Test void airwallexVerifiesMillisecondsAndExactDecimal() {
        var result = new AirwallexGateway(http, mapper, clock).verify(airwallex(), airEvent(), airHeaders(airEvent(), clock.millis()));
        assertEquals(1250, result.amountMinor());
        assertEquals("account_fixture", result.metadata().get("accountId"));
        assertEquals("PAID", result.status());
    }

    @Test void airwallexRejectsWrongAccountStaleFutureAndSubMinorAmount() {
        var gateway = new AirwallexGateway(http, mapper, clock);
        String wrong = airEvent().replace("account_fixture", "another_account");
        assertThrows(ApiException.class, () -> gateway.verify(airwallex(), wrong, airHeaders(wrong, clock.millis())));
        String fractional = airEvent().replace("12.50", "12.501");
        assertThrows(ApiException.class, () -> gateway.verify(airwallex(), fractional, airHeaders(fractional, clock.millis())));
        assertThrows(ApiException.class, () -> gateway.verify(airwallex(), airEvent(), airHeaders(airEvent(), clock.millis() - 300001)));
        assertThrows(ApiException.class, () -> gateway.verify(airwallex(), airEvent(), airHeaders(airEvent(), clock.millis() + 300001)));
        assertThrows(ApiException.class, () -> gateway.verify(airwallex(), airEvent() + " ", airHeaders(airEvent(), clock.millis())));
    }

    @Test void airwallexRestrictsCredentialsToOfficialHosts() {
        var gateway = new AirwallexGateway(http, mapper, clock);
        for (String endpoint : List.of("https://attacker.example/api/v1", "https://api.airwallex.com.evil.example/api/v1",
                "https://api.airwallex.com/api/v1/../evil", "http://api.airwallex.com/api/v1", "https://api.airwallex.com/api/v1?next=evil")) {
            var config = new LinkedHashMap<>(airwallex().config());
            config.put("apiBase", endpoint);
            assertThrows(ApiException.class, () -> gateway.validateConfig(config), endpoint);
        }
        verifyNoInteractions(http);
    }

    @Test void airwallexCachesTokensAndKeepsPendingRefund() throws Exception {
        when(http.send(eq("POST"), endsWith("/authentication/login"), anyMap(), anyString()))
                .thenReturn(json("{\"token\":\"token_fixture\",\"expires_at\":\"2026-12-16T13:00:00Z\"}"));
        when(http.send(eq("POST"), endsWith("/pa/refunds/create"), anyMap(), anyString()))
                .thenReturn(json("{\"id\":\"ref_fixture\",\"payment_intent_id\":\"int_fixture\",\"amount\":12.50,\"currency\":\"USD\",\"status\":\"ACCEPTED\"}"));
        var gateway = new AirwallexGateway(http, mapper, clock);
        var account = airwallex();
        var request = new PaymentGateway.RefundRequest("order_fixture", "int_fixture", "refund_fixture", 1250, "USD", "requested");
        assertEquals("PENDING", gateway.refund(account, request).status());
        gateway.refund(account, request);
        verify(http, times(1)).send(eq("POST"), endsWith("/authentication/login"), anyMap(), anyString());
        var bodies = ArgumentCaptor.forClass(String.class);
        verify(http, times(2)).send(eq("POST"), endsWith("/pa/refunds/create"),
                argThat(headers -> "account_fixture".equals(headers.get("x-on-behalf-of"))), bodies.capture());
        assertEquals(bodies.getAllValues().getFirst(), bodies.getAllValues().getLast());
        assertEquals("12.5", mapper.readTree(bodies.getValue()).path("amount").asText());
        assertNotEquals("", mapper.readTree(bodies.getValue()).path("request_id").asText());
    }

    private Map<String, String> easyParams() {
        var params = new LinkedHashMap<String, String>();
        params.put("pid", "1001");
        params.put("trade_no", "trade_fixture");
        params.put("out_trade_no", "order_fixture");
        params.put("trade_status", "TRADE_SUCCESS");
        params.put("money", "12.50");
        params.put("name", "写作 + 100%\"作品\"");
        return params;
    }

    private String signedEasy(Map<String, String> source) {
        var params = new LinkedHashMap<>(source);
        params.put("sign", EasyPayGateway.sign(params, "key_fixture"));
        params.put("sign_type", "MD5");
        return form(params);
    }

    @Test void easyPayCanonicalSignatureDecodesUnicodeAndPlusExactlyOnce() {
        var params = easyParams();
        params.put("empty", "");
        String raw = signedEasy(params);
        var gateway = new EasyPayGateway(http, mapper);
        var result = gateway.verify(easy(), raw, Map.of());
        assertEquals(1250, result.amountMinor());
        assertEquals("PAID", result.status());
        assertEquals("写作 + 100%\"作品\"", EasyPayGateway.parseForm(raw).get("name"));
        assertEquals(result.eventId(), gateway.verify(easy(), raw, Map.of()).eventId());
        assertEquals("1001", result.metadata().get("merchantId"));
    }

    @Test void easyPayRejectsDuplicateFieldsWrongMerchantAndInvalidAmount() {
        var gateway = new EasyPayGateway(http, mapper);
        String raw = signedEasy(easyParams());
        assertThrows(ApiException.class, () -> gateway.verify(easy(), raw + "&money=1", Map.of()));
        assertThrows(ApiException.class, () -> gateway.verify(easy(), raw + "&%6doney=1", Map.of()));
        assertThrows(ApiException.class, () -> gateway.verify(easy(), raw + "&bad=%GG", Map.of()));
        var wrong = easyParams();
        wrong.put("pid", "other");
        assertThrows(ApiException.class, () -> gateway.verify(easy(), signedEasy(wrong), Map.of()));
        for (String value : List.of("0", "-1", "1.001", "abc", "999999999999999999999999")) {
            var invalid = easyParams();
            invalid.put("money", value);
            assertThrows(ApiException.class, () -> gateway.verify(easy(), signedEasy(invalid), Map.of()), value);
        }
    }

    @Test void easyPayQueryAcceptsNestedDataAndUsesMerchantOrderNumber() {
        when(http.send(eq("POST"), eq("https://merchant.example/api.php"), anyMap(), anyString()))
                .thenReturn(json("{\"code\":1,\"data\":{\"status\":1,\"money\":\"12.50\",\"trade_no\":\"trade_fixture\",\"out_trade_no\":\"order_fixture\"}}"));
        var result = new EasyPayGateway(http, mapper).query(easy(), "order_fixture", "trade_fixture");
        assertEquals("PAID", result.status());
        assertEquals(1250, result.amountMinor());
        verify(http).send(eq("POST"), eq("https://merchant.example/api.php"), anyMap(), argThat(body ->
                EasyPayGateway.parseForm(body).get("out_trade_no").equals("order_fixture")));
    }

    @Test void easyPayRefundRejectsHtmlAndReportsUnsupportedOperations() {
        when(http.send(anyString(), anyString(), anyMap(), anyString())).thenReturn(json("<html>success</html>"));
        var gateway = new EasyPayGateway(http, mapper);
        var request = new PaymentGateway.RefundRequest("order_fixture", "trade_fixture", "refund_fixture", 1250, "CNY", "requested");
        assertThrows(ApiException.class, () -> gateway.refund(easy(), request));
        assertEquals("GATEWAY_OPERATION_UNSUPPORTED", assertThrows(ApiException.class, () -> gateway.queryRefund(easy(), request)).code());
        assertEquals("GATEWAY_OPERATION_UNSUPPORTED", assertThrows(ApiException.class, () -> gateway.cancel(easy(), "order_fixture", "trade_fixture")).code());
    }

    @Test void easyPayRefundOnlyFallsBackOnExplicitOrderNotFound() {
        when(http.send(anyString(), anyString(), anyMap(), anyString()))
                .thenReturn(json("{\"code\":-1,\"msg\":\"order not found\"}"), json("{\"code\":\"1\"}"));
        var request = new PaymentGateway.RefundRequest("order_fixture", "trade_fixture", "refund_fixture", 1250, "CNY", "requested");
        assertEquals("SUCCEEDED", new EasyPayGateway(http, mapper).refund(easy(), request).status());
        var body = ArgumentCaptor.forClass(String.class);
        verify(http, times(2)).send(anyString(), eq("https://merchant.example/api.php?act=refund"), anyMap(), body.capture());
        assertEquals("order_fixture", EasyPayGateway.parseForm(body.getAllValues().getFirst()).get("out_trade_no"));
        assertEquals("trade_fixture", EasyPayGateway.parseForm(body.getAllValues().getLast()).get("trade_no"));
    }

    @Test void cryptographicHelpersMatchIndependentKnownVectors() {
        assertEquals("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",
                hmac("key", "The quick brown fox jumps over the lazy dog"));
        assertEquals("68cc66a460353d70a4d72e180ec85da5", EasyPayGateway.sign(
                Map.of("b", "2", "a", "1", "empty", "", "sign", "ignored", "sign_type", "ignored"), "fixture"));
    }

    @Test void stripeRecoversUnknownRefundByExactMerchantReferenceAfterPagination() {
        String local = "rf" + "a".repeat(32);
        when(http.send(eq("GET"), startsWith("https://api.stripe.com/v1/refunds?"), anyMap(), isNull()))
                .thenReturn(json("{\"has_more\":true,\"data\":[{\"id\":\"re_other\",\"metadata\":{\"refundNo\":\"unrelated\"}}]}"),
                        json("{\"has_more\":false,\"data\":[{\"id\":\"re_fixture\",\"status\":\"succeeded\",\"amount\":1250,\"currency\":\"usd\",\"payment_intent\":\"pi_fixture\",\"metadata\":{\"refundNo\":\"" + local + "\"}}]}"));
        var result = new StripeGateway(http, mapper, clock).queryRefund(stripe(),
                new PaymentGateway.RefundRequest("order_fixture", "pi_fixture", local, 1250, "USD", null));
        assertEquals("re_fixture", result.refundNo());
        assertEquals("SUCCEEDED", result.status());
        verify(http).send(eq("GET"), endsWith("&starting_after=re_other"), anyMap(), isNull());
        verify(http, never()).send(eq("POST"), anyString(), anyMap(), any());
    }

    @Test void stripeDoesNotPickUnrelatedRefundWithSameAmount() {
        when(http.send(eq("GET"), anyString(), anyMap(), isNull()))
                .thenReturn(json("{\"has_more\":false,\"data\":[{\"id\":\"re_other\",\"status\":\"succeeded\",\"amount\":1250,\"currency\":\"usd\",\"payment_intent\":\"pi_fixture\",\"metadata\":{}}]}"));
        var exception = assertThrows(ApiException.class, () -> new StripeGateway(http, mapper, clock).queryRefund(stripe(),
                new PaymentGateway.RefundRequest("order_fixture", "pi_fixture", "rf" + "a".repeat(32), 1250, "USD", null)));
        assertEquals("REFUND_NOT_FOUND", exception.code());
    }

    @Test void airwallexRecoversUnknownRefundByStableRequestIdAndParsesOffsetExpiry() {
        String local = "rf" + "a".repeat(32);
        String requestId = InternationalGatewaySupport.requestId("airwallex-refund", local);
        when(http.send(eq("POST"), endsWith("/authentication/login"), anyMap(), anyString()))
                .thenReturn(json("{\"token\":\"token_fixture\",\"expires_at\":\"2026-12-16T13:00:00+0000\"}"));
        when(http.send(eq("GET"), contains("/pa/refunds?"), anyMap(), isNull()))
                .thenReturn(json("{\"has_more\":false,\"items\":[{\"id\":\"rfd_fixture\",\"request_id\":\"" + requestId
                        + "\",\"payment_intent_id\":\"int_fixture\",\"amount\":12.50,\"currency\":\"USD\",\"status\":\"SETTLED\"}]}"));
        var result = new AirwallexGateway(http, mapper, clock).queryRefund(airwallex(),
                new PaymentGateway.RefundRequest("order_fixture", "int_fixture", local, 1250, "USD", null));
        assertEquals("rfd_fixture", result.refundNo());
        assertEquals("SUCCEEDED", result.status());
        verify(http, never()).send(eq("POST"), endsWith("/pa/refunds/create"), anyMap(), any());
    }

    @Test void stripeRecoversMissingTradeNumberByExactMetadataAfterPagination() {
        when(http.send(eq("GET"), startsWith("https://api.stripe.com/v1/payment_intents?"), anyMap(), isNull()))
                .thenReturn(json("{\"has_more\":true,\"data\":[{\"id\":\"pi_other\",\"amount_received\":1250,\"metadata\":{\"orderId\":\"different_order\"}}]}"),
                        json("{\"has_more\":false,\"data\":[{\"id\":\"pi_fixture\",\"status\":\"succeeded\",\"amount\":1250,\"amount_received\":1250,\"currency\":\"usd\",\"metadata\":{\"orderId\":\"order_fixture\"}}]}"));
        PaymentGateway.PaymentResult result = new StripeGateway(http, mapper, clock).query(stripe(), "order_fixture", null);
        assertEquals("pi_fixture", result.tradeNo());
        assertEquals("order_fixture", result.orderNo());
        assertEquals("USD", result.currency());
        assertEquals(1250, result.amountMinor());
        assertEquals("PAID", result.status());
        verify(http).send(eq("GET"), endsWith("&starting_after=pi_other"), anyMap(), isNull());
        verify(http, never()).send(eq("POST"), anyString(), anyMap(), any());
    }

    @Test void stripeMissingTradeLookupDoesNotGuessByAmountAndReportsNotFound() {
        when(http.send(eq("GET"), anyString(), anyMap(), isNull())).thenReturn(json("{\"has_more\":false,\"data\":[{\"id\":\"pi_other\",\"amount\":1250,\"metadata\":{\"orderId\":\"different_order\"}}]}"));
        ApiException failure = assertThrows(ApiException.class, () -> new StripeGateway(http, mapper, clock).query(stripe(), "order_fixture", ""));
        assertEquals("GATEWAY_ORDER_NOT_FOUND", failure.code());
    }

    @Test void stripeMissingTradeLookupRejectsIncompleteMatchingIntentAndBoundedTruncation() {
        when(http.send(eq("GET"), anyString(), anyMap(), isNull())).thenReturn(json("{\"has_more\":false,\"data\":[{\"id\":\"pi_fixture\",\"status\":\"succeeded\",\"currency\":\"usd\",\"metadata\":{\"orderId\":\"order_fixture\"}}]}"));
        assertThrows(ApiException.class, () -> new StripeGateway(http, mapper, clock).query(stripe(), "order_fixture", null));
        reset(http);
        java.util.concurrent.atomic.AtomicInteger page = new java.util.concurrent.atomic.AtomicInteger();
        when(http.send(eq("GET"), anyString(), anyMap(), isNull())).thenAnswer(invocation -> json("{\"has_more\":true,\"data\":[{\"id\":\"pi_other_" + page.incrementAndGet() + "\",\"metadata\":{}}]}"));
        ApiException failure = assertThrows(ApiException.class, () -> new StripeGateway(http, mapper, clock).query(stripe(), "order_fixture", null));
        assertEquals("GATEWAY_LOOKUP_LIMIT", failure.code());
        verify(http, times(10)).send(eq("GET"), anyString(), anyMap(), isNull());
    }

    @Test void stripeKnownMissingIntentMapsToOrderNotFound() {
        when(http.send(eq("GET"), anyString(), anyMap(), isNull())).thenReturn(new GatewayHttpClient.Response(404, "{}", Map.of()));
        ApiException failure = assertThrows(ApiException.class, () -> new StripeGateway(http, mapper, clock).query(stripe(), "order_fixture", "pi_missing"));
        assertEquals("GATEWAY_ORDER_NOT_FOUND", failure.code());
    }

    @Test void airwallexRecoversMissingTradeNumberByExactMerchantOrderAndScopedRequest() {
        when(http.send(eq("POST"), endsWith("/authentication/login"), anyMap(), anyString()))
                .thenReturn(json("{\"token\":\"token_fixture\",\"expires_at\":\"2026-12-16T13:00:00Z\"}"));
        when(http.send(eq("GET"), contains("/pa/payment_intents?"), anyMap(), isNull()))
                .thenReturn(json("{\"has_more\":true,\"items\":[{\"id\":\"int_other\",\"merchant_order_id\":\"different_order\",\"amount\":12.50}]}"),
                        json("{\"has_more\":false,\"items\":[{\"id\":\"int_fixture\",\"merchant_order_id\":\"order_fixture\",\"amount\":12.50,\"currency\":\"USD\",\"status\":\"SUCCEEDED\"}]}"));
        var result = new AirwallexGateway(http, mapper, clock).query(airwallex(), "order_fixture", null);
        assertEquals("int_fixture", result.tradeNo());
        assertEquals("order_fixture", result.orderNo());
        assertEquals(1250, result.amountMinor());
        assertEquals("USD", result.currency());
        assertEquals("PAID", result.status());
        verify(http).send(eq("GET"), endsWith("merchant_order_id=order_fixture&page_size=100&page_num=1"),
                argThat(headers -> "account_fixture".equals(headers.get("x-on-behalf-of"))), isNull());
    }

    @Test void airwallexMissingTradeLookupDoesNotAcceptAnotherOrderWithSameAmount() {
        when(http.send(eq("POST"), endsWith("/authentication/login"), anyMap(), anyString()))
                .thenReturn(json("{\"token\":\"token_fixture\",\"expires_at\":\"2026-12-16T13:00:00Z\"}"));
        when(http.send(eq("GET"), contains("/pa/payment_intents?"), anyMap(), isNull()))
                .thenReturn(json("{\"has_more\":false,\"items\":[{\"id\":\"int_other\",\"merchant_order_id\":\"different_order\",\"amount\":12.50}]}"));
        ApiException failure = assertThrows(ApiException.class, () -> new AirwallexGateway(http, mapper, clock).query(airwallex(), "order_fixture", ""));
        assertEquals("GATEWAY_ORDER_NOT_FOUND", failure.code());
    }

    @Test void airwallexMissingTradeLookupRequiresExactCurrencyAndPositiveAmount() {
        when(http.send(eq("POST"), endsWith("/authentication/login"), anyMap(), anyString()))
                .thenReturn(json("{\"token\":\"token_fixture\",\"expires_at\":\"2026-12-16T13:00:00Z\"}"));
        when(http.send(eq("GET"), contains("/pa/payment_intents?"), anyMap(), isNull()))
                .thenReturn(json("{\"has_more\":false,\"items\":[{\"id\":\"int_fixture\",\"merchant_order_id\":\"order_fixture\",\"amount\":12.50,\"currency\":\"EUR\",\"status\":\"SUCCEEDED\"}]}"));
        assertThrows(ApiException.class, () -> new AirwallexGateway(http, mapper, clock).query(airwallex(), "order_fixture", null));
    }

    @Test void easyPayMissingOrderReturnsExplicitErrorInsteadOfZeroAmount() {
        when(http.send(eq("POST"), endsWith("/api.php"), anyMap(), anyString()))
                .thenReturn(json("{\"code\":-1,\"msg\":\"order not found\"}"), json("{\"code\":1,\"status\":0,\"data\":{}}"));
        var gateway = new EasyPayGateway(http, mapper);
        for (int attempt = 0; attempt < 2; attempt++) {
            ApiException failure = assertThrows(ApiException.class, () -> gateway.query(easy(), "order_fixture", null));
            assertEquals("GATEWAY_ORDER_NOT_FOUND", failure.code());
        }
    }
}
