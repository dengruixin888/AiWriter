package com.aiwriter.backend.billing;

import com.aiwriter.backend.billing.service.BillingService;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class BillingServiceTest {
    private JdbcTemplate jdbc;
    private ObjectMapper mapper;
    private AuditService auditService;
    private BillingService billingService;
    private final String secret = "test-webhook-secret-1234567890123456";

    @BeforeEach
    void setup() {
        jdbc = mock(JdbcTemplate.class);
        mapper = new ObjectMapper();
        auditService = mock(AuditService.class);
        billingService = new BillingService(jdbc, mapper, auditService, secret, "test-token", true, "https://billing.example.test/start");
    }

    @Test
    void freeEditionRejectsOrdersAndWebhooksBeforeAccessingTheDatabase() {
        var free = new BillingService(jdbc, mapper, auditService, "", "", false, "");
        assertEquals("BILLING_DISABLED", assertThrows(ApiException.class, () ->
                free.createOrder(UUID.randomUUID(), "svip", "wechat", "one")).code());
        assertThrows(ApiException.class, () -> free.processWebhook("wechat", "{}", null, Map.of()));
        assertThrows(ApiException.class, () -> free.processAfdianWebhook(Map.of(), null));
        verifyNoInteractions(jdbc);
    }

    @Test
    void testCreateOrderRequiresIdempotencyKey() {
        assertThrows(ApiException.class, () ->
                billingService.createOrder(UUID.randomUUID(), "svip", "wechat", null));
    }

    @Test
    void testCreateOrderSuccess() {
        UUID userId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();
        String idempotencyKey = "order-idemp-1";

        // mock no existing order
        when(jdbc.query(contains("where user_id = ? and idempotency_key = ?"), any(RowMapper.class), eq(userId), eq(idempotencyKey)))
                .thenReturn(Collections.emptyList());

        // mock plan query
        when(jdbc.query(contains("where plan_key = ?"), any(RowMapper.class), eq("svip")))
                .thenReturn(List.of(Map.of(
                        "id", planId,
                        "plan_key", "svip",
                        "name", "SVIP会员",
                        "price_minor", 1999,
                        "currency", "CNY"
                )));

        Map<String, Object> result = billingService.createOrder(userId, "svip", "wechat", idempotencyKey);
        assertNotNull(result.get("order_id"));
        assertEquals("PENDING", result.get("status"));
        assertEquals("wechat", result.get("provider"));
        assertEquals(1999, result.get("amount_minor"));
        assertTrue(result.get("checkout_url").toString().startsWith("https://billing.example.test/start?order_id="));
    }

    @Test
    void testWebhookSignatureVerification() throws Exception {
        UUID orderId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();

        Map<String, Object> payload = Map.of(
                "eventId", "evt_123",
                "orderId", orderId.toString(),
                "status", "PAID"
        );
        String rawBody = mapper.writeValueAsString(payload);

        // Compute HMAC
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        byte[] bytes = mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8));
        StringBuilder sb = new StringBuilder();
        for (byte b : bytes) sb.append(String.format("%02x", b));
        String signatureHeader = "sha256=" + sb.toString();

        // mock event count = 0
        when(jdbc.queryForObject(contains("select count(*) from payment_event"), eq(Integer.class), eq("wechat"), eq("evt_123")))
                .thenReturn(0);

        // mock order exists
        when(jdbc.query(contains("select id, user_id, plan_id, status from subscription_order"), any(RowMapper.class), eq(orderId), eq("wechat")))
                .thenReturn(List.of(Map.of("id", orderId, "user_id", userId, "plan_id", planId, "status", "PENDING")));

        when(jdbc.queryForMap(contains("select product_id,grant_points"), eq(orderId)))
                .thenReturn(Map.of("grant_points", 100L, "amount_minor", 1999, "currency", "CNY"));

        // mock existing subscription check
        when(jdbc.query(contains("select plan_id, expires_at from user_subscription"), any(RowMapper.class), eq(userId)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> res = billingService.processWebhook("wechat", rawBody, signatureHeader, payload);
        assertEquals("processed", res.get("status"));
        assertEquals("PAID", res.get("orderStatus"));
    }

    @Test
    void testWebhookFailsOnInvalidSignature() throws Exception {
        Map<String, Object> payload = Map.of("eventId", "e1", "orderId", UUID.randomUUID().toString(), "status", "PAID");
        String rawBody = mapper.writeValueAsString(payload);

        assertThrows(ApiException.class, () ->
                billingService.processWebhook("wechat", rawBody, "sha256=invalidhash", payload));
    }

    @Test
    void testProcessAfdianWebhookSuccess() {
        UUID userId = UUID.randomUUID();
        UUID planId = UUID.randomUUID();

        Map<String, Object> payload = Map.of(
                "ec", 200,
                "data", Map.of(
                        "type", "order",
                        "order", Map.of(
                                "out_trade_no", "afdian_trade_999",
                                "status", 2,
                                "remark", "请为用户 author@writer.com 充值",
                                "month", 1,
                                "total_amount", "19.90"
                        )
                )
        );

        // mock event count = 0
        when(jdbc.queryForObject(contains("select count(*) from payment_event where provider = 'afdian'"), eq(Integer.class), eq("afdian_trade_999")))
                .thenReturn(0);

        // mock user query
        when(jdbc.query(contains("select id from app_user where lower(email) = lower(?)"), any(RowMapper.class), eq("author@writer.com"), eq("author@writer.com")))
                .thenReturn(List.of(userId));

        // mock plan query
        when(jdbc.query(contains("select id, plan_key, price_minor, currency from subscription_plan where plan_key = 'svip'"), any(RowMapper.class)))
                .thenReturn(List.of(Map.of("id", planId, "plan_key", "svip", "price_minor", 1999, "currency", "CNY")));

        // mock existing sub
        when(jdbc.query(contains("select plan_id, expires_at from user_subscription"), any(RowMapper.class), eq(userId)))
                .thenReturn(Collections.emptyList());

        Map<String, Object> response = billingService.processAfdianWebhook(payload, "test-token");
        assertEquals(200, response.get("ec"));
        assertEquals("ok", response.get("em"));

        // Verify update was called
        verify(jdbc, atLeastOnce()).update(contains("insert into user_subscription"), eq(userId), eq(planId), any());
    }

    @Test
    void testProcessAfdianWebhookTokenValidation() {
        BillingService tokenService = new BillingService(jdbc, mapper, auditService, secret, "valid_afdian_token", true, "");
        Map<String, Object> payload = Map.of("ec", 200, "data", Map.of());

        assertThrows(ApiException.class, () ->
                tokenService.processAfdianWebhook(payload, "wrong_token"));
    }
}
