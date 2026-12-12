package com.aiwriter.backend.billing.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.util.*;

@Service
public class BillingService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final AuditService auditService;
    private final String webhookSecret;
    private final String afdianToken;
    private static final java.util.regex.Pattern EMAIL_PATTERN = java.util.regex.Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}");

    @Autowired
    public BillingService(
            JdbcTemplate jdbc,
            ObjectMapper mapper,
            AuditService auditService,
            @Value("${aiwriter.billing.webhook-secret:${AIWRITER_BILLING_WEBHOOK_SECRET:}}") String webhookSecret,
            @Value("${aiwriter.billing.afdian-token:${AIWRITER_AFDIAN_TOKEN:}}") String afdianToken) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.auditService = auditService;
        this.webhookSecret = webhookSecret == null ? "" : webhookSecret.trim();
        this.afdianToken = afdianToken == null ? "" : afdianToken.trim();
    }

    public BillingService(
            JdbcTemplate jdbc,
            ObjectMapper mapper,
            AuditService auditService,
            String webhookSecret) {
        this(jdbc, mapper, auditService, webhookSecret, "");
    }

    @Transactional
    public Map<String, Object> createOrder(UUID userId, String planKey, String provider, String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw ApiException.badRequest("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required");
        }
        String cleanProvider = (provider == null || provider.isBlank()) ? "wechat" : provider.trim().toLowerCase();

        // Check if existing order for this idempotency key exists
        List<Map<String, Object>> existing = jdbc.query(
                "select id, user_id, plan_id, provider, status, amount_minor, currency, checkout_url, created_at from subscription_order where user_id = ? and idempotency_key = ?",
                (rs, rowNum) -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("order_id", rs.getObject("id"));
                    item.put("user_id", rs.getObject("user_id"));
                    item.put("provider", rs.getString("provider"));
                    item.put("status", rs.getString("status"));
                    item.put("amount_minor", rs.getInt("amount_minor"));
                    item.put("currency", rs.getString("currency"));
                    item.put("checkout_url", rs.getString("checkout_url"));
                    item.put("created_at", rs.getObject("created_at"));
                    return item;
                }, userId, idempotencyKey);
        if (!existing.isEmpty()) {
            return existing.get(0);
        }

        // Fetch plan
        List<Map<String, Object>> plans = jdbc.query(
                "select id, plan_key, name, price_minor, currency from subscription_plan where plan_key = ? and enabled = true",
                (rs, rowNum) -> Map.of(
                        "id", (UUID) rs.getObject("id"),
                        "plan_key", rs.getString("plan_key"),
                        "name", rs.getString("name"),
                        "price_minor", rs.getInt("price_minor"),
                        "currency", rs.getString("currency")
                ), planKey);

        if (plans.isEmpty()) {
            throw ApiException.notFound("Subscription plan not found: " + planKey);
        }
        Map<String, Object> plan = plans.get(0);
        UUID planId = (UUID) plan.get("id");
        int amountMinor = (int) plan.get("price_minor");
        String currency = (String) plan.get("currency");

        UUID orderId = UUID.randomUUID();
        // Generate simulated or real checkout/QR URL based on provider
        String checkoutUrl;
        if ("wechat".equalsIgnoreCase(cleanProvider)) {
            checkoutUrl = "weixin://wxpay/bizpayurl?pr=aiwriter_" + orderId;
        } else if ("alipay".equalsIgnoreCase(cleanProvider)) {
            checkoutUrl = "https://openapi.alipay.com/gateway.do?order_id=" + orderId;
        } else {
            checkoutUrl = "https://checkout.aiwriter.com/pay/" + orderId;
        }

        jdbc.update(
                "insert into subscription_order (id, user_id, plan_id, provider, idempotency_key, status, amount_minor, currency, checkout_url, created_at, updated_at) " +
                        "values (?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, now(), now())",
                orderId, userId, planId, cleanProvider, idempotencyKey, amountMinor, currency, checkoutUrl
        );

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("order_id", orderId);
        response.put("user_id", userId);
        response.put("plan_key", planKey);
        response.put("plan_name", plan.get("name"));
        response.put("provider", cleanProvider);
        response.put("status", "PENDING");
        response.put("amount_minor", amountMinor);
        response.put("currency", currency);
        response.put("checkout_url", checkoutUrl);
        response.put("code_url", checkoutUrl); // For WeChat QR rendering
        return response;
    }

    public Map<String, Object> getOrder(UUID userId, UUID orderId) {
        List<Map<String, Object>> orders = jdbc.query(
                "select o.id, o.user_id, o.provider, o.status, o.amount_minor, o.currency, o.checkout_url, o.paid_at, o.created_at, p.plan_key, p.name as plan_name " +
                        "from subscription_order o join subscription_plan p on p.id = o.plan_id " +
                        "where o.id = ? and o.user_id = ?",
                (rs, rowNum) -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("order_id", rs.getObject("id"));
                    item.put("user_id", rs.getObject("user_id"));
                    item.put("plan_key", rs.getString("plan_key"));
                    item.put("plan_name", rs.getString("plan_name"));
                    item.put("provider", rs.getString("provider"));
                    item.put("status", rs.getString("status"));
                    item.put("amount_minor", rs.getInt("amount_minor"));
                    item.put("currency", rs.getString("currency"));
                    item.put("checkout_url", rs.getString("checkout_url"));
                    item.put("paid_at", rs.getObject("paid_at"));
                    item.put("created_at", rs.getObject("created_at"));
                    return item;
                }, orderId, userId);

        if (orders.isEmpty()) {
            throw ApiException.notFound("Order not found");
        }
        return orders.get(0);
    }

    @Transactional
    public Map<String, Object> processWebhook(String provider, String rawBody, String signatureHeader, Map<String, Object> payload) {
        // 1. Verify signature if webhook secret is configured
        if (!webhookSecret.isEmpty()) {
            verifySignature(rawBody, signatureHeader);
        }

        String eventId = (String) payload.get("eventId");
        String orderIdStr = (String) payload.get("orderId");
        String status = (String) payload.get("status");

        if (eventId == null || orderIdStr == null || status == null) {
            throw ApiException.badRequest("INVALID_WEBHOOK_PAYLOAD", "eventId, orderId, and status are required");
        }

        UUID orderId;
        try {
            orderId = UUID.fromString(orderIdStr);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("INVALID_ORDER_ID", "orderId is not a valid UUID");
        }

        // 2. Check if payment event has already been processed (Idempotency)
        Integer eventCount = jdbc.queryForObject(
                "select count(*) from payment_event where provider = ? and provider_event_id = ?",
                Integer.class, provider, eventId);
        if (eventCount != null && eventCount > 0) {
            return Map.of("status", "already_processed", "eventId", eventId);
        }

        // 3. Find order
        List<Map<String, Object>> orders = jdbc.query(
                "select id, user_id, plan_id, status from subscription_order where id = ?",
                (rs, rowNum) -> Map.of(
                        "id", (UUID) rs.getObject("id"),
                        "user_id", (UUID) rs.getObject("user_id"),
                        "plan_id", (UUID) rs.getObject("plan_id"),
                        "status", rs.getString("status")
                ), orderId);

        if (orders.isEmpty()) {
            throw ApiException.notFound("Order not found: " + orderId);
        }
        Map<String, Object> order = orders.get(0);
        UUID userId = (UUID) order.get("user_id");
        UUID planId = (UUID) order.get("plan_id");

        // 4. Update order status
        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime paidAt = "PAID".equalsIgnoreCase(status) ? now : null;
        jdbc.update(
                "update subscription_order set status = ?, paid_at = coalesce(?, paid_at), updated_at = now() where id = ?",
                status.toUpperCase(), paidAt, orderId);

        // 5. If PAID, grant / extend user subscription
        if ("PAID".equalsIgnoreCase(status)) {
            // Check existing user subscription
            List<Map<String, Object>> existingSubs = jdbc.query(
                    "select plan_id, expires_at from user_subscription where user_id = ?",
                    (rs, rowNum) -> {
                        Map<String, Object> item = new HashMap<>();
                        item.put("plan_id", rs.getObject("plan_id"));
                        item.put("expires_at", rs.getObject("expires_at"));
                        return item;
                    }, userId);

            OffsetDateTime newExpiresAt = now.plusDays(30);
            if (!existingSubs.isEmpty()) {
                Object expObj = existingSubs.get(0).get("expires_at");
                if (expObj instanceof OffsetDateTime currentExp && currentExp.isAfter(now)) {
                    newExpiresAt = currentExp.plusDays(30);
                }
                jdbc.update(
                        "update user_subscription set plan_id = ?, status = 'ACTIVE', expires_at = ?, updated_at = now() where user_id = ?",
                        planId, newExpiresAt, userId);
            } else {
                jdbc.update(
                        "insert into user_subscription (user_id, plan_id, status, started_at, expires_at, updated_at) values (?, ?, 'ACTIVE', now(), ?, now())",
                        userId, planId, newExpiresAt);
            }

            auditService.record("BILLING_ORDER_PAID", userId, null, orderId, Map.of(
                    "orderId", orderId.toString(),
                    "planId", planId.toString(),
                    "expiresAt", newExpiresAt.toString(),
                    "provider", provider
            ));
        }

        // 6. Record payment event for audit and idempotency
        try {
            String payloadJson = mapper.writeValueAsString(payload);
            jdbc.update(
                    "insert into payment_event (provider, provider_event_id, order_id, payload, processed_at) values (?, ?, ?, ?::jsonb, now())",
                    provider, eventId, orderId, payloadJson);
        } catch (DuplicateKeyException e) {
            // Handled concurrently
            return Map.of("status", "already_processed", "eventId", eventId);
        } catch (JsonProcessingException e) {
            // ignore
        }

        return Map.of("status", "processed", "orderId", orderId, "orderStatus", status);
    }

    private void verifySignature(String rawBody, String signatureHeader) {
        if (signatureHeader == null || !signatureHeader.startsWith("sha256=")) {
            throw new ApiException("INVALID_SIGNATURE", "Missing or invalid X-Provider-Signature header", HttpStatus.UNAUTHORIZED);
        }
        String expectedHash = signatureHeader.substring("sha256=".length()).trim();
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] hmacBytes = mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hmacBytes) {
                sb.append(String.format("%02x", b));
            }
            String calculatedHash = sb.toString();
            if (!MessageDigest.isEqual(calculatedHash.getBytes(StandardCharsets.UTF_8), expectedHash.getBytes(StandardCharsets.UTF_8))) {
                throw new ApiException("SIGNATURE_MISMATCH", "Webhook signature verification failed", HttpStatus.UNAUTHORIZED);
            }
        } catch (ApiException e) {
            throw e;
        } catch (Exception e) {
            throw new ApiException("CRYPTO_ERROR", "Failed to compute HMAC signature: " + e.getMessage(), HttpStatus.INTERNAL_SERVER_ERROR);
        }
    }

    @Transactional
    public Map<String, Object> processAfdianWebhook(Map<String, Object> payload, String providedToken) {
        if (!afdianToken.isEmpty()) {
            if (providedToken == null || !MessageDigest.isEqual(afdianToken.getBytes(StandardCharsets.UTF_8), providedToken.trim().getBytes(StandardCharsets.UTF_8))) {
                throw new ApiException("UNAUTHORIZED", "Invalid Afdian token", HttpStatus.UNAUTHORIZED);
            }
        }

        if (payload == null || !payload.containsKey("data")) {
            return Map.of("ec", 400, "em", "Invalid payload");
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> data = (Map<String, Object>) payload.get("data");
        if (data == null || !data.containsKey("order")) {
            return Map.of("ec", 200, "em", "Ignored non-order event");
        }

        @SuppressWarnings("unchecked")
        Map<String, Object> order = (Map<String, Object>) data.get("order");
        if (order == null) {
            return Map.of("ec", 200, "em", "Missing order data");
        }

        String outTradeNo = String.valueOf(order.getOrDefault("out_trade_no", ""));
        Object statusObj = order.get("status");
        int status = 0;
        if (statusObj instanceof Number n) {
            status = n.intValue();
        } else if (statusObj != null) {
            try { status = Integer.parseInt(statusObj.toString()); } catch (Exception ignored) {}
        }

        // Afdian status 2 = paid
        if (status != 2) {
            return Map.of("ec", 200, "em", "Order status is not paid (" + status + ")");
        }

        // Idempotency check
        Integer eventCount = jdbc.queryForObject(
                "select count(*) from payment_event where provider = 'afdian' and provider_event_id = ?",
                Integer.class, outTradeNo);
        if (eventCount != null && eventCount > 0) {
            return Map.of("ec", 200, "em", "already_processed");
        }

        int month = 1;
        Object monthObj = order.get("month");
        if (monthObj instanceof Number nm) {
            month = Math.max(1, nm.intValue());
        }

        String remark = String.valueOf(order.getOrDefault("remark", "")).trim();
        String targetEmail = null;
        java.util.regex.Matcher matcher = EMAIL_PATTERN.matcher(remark);
        if (matcher.find()) {
            targetEmail = matcher.group();
        } else if (!remark.isBlank()) {
            targetEmail = remark;
        }

        // Resolve user
        UUID userId = null;
        if (targetEmail != null && !targetEmail.isBlank()) {
            List<UUID> userIds = jdbc.query(
                    "select id from app_user where lower(email) = lower(?) or display_name = ?",
                    (rs, rowNum) -> (UUID) rs.getObject("id"),
                    targetEmail, targetEmail);
            if (!userIds.isEmpty()) {
                userId = userIds.get(0);
            }
        }

        // Fetch plan svip
        List<Map<String, Object>> plans = jdbc.query(
                "select id, plan_key, price_minor, currency from subscription_plan where plan_key = 'svip'",
                (rs, rowNum) -> Map.of(
                        "id", (UUID) rs.getObject("id"),
                        "plan_key", rs.getString("plan_key"),
                        "price_minor", rs.getInt("price_minor"),
                        "currency", rs.getString("currency")
                ));

        UUID planId = plans.isEmpty() ? null : (UUID) plans.get(0).get("id");
        OffsetDateTime now = OffsetDateTime.now();

        if (userId != null && planId != null) {
            // Activate / extend SVIP subscription
            List<Map<String, Object>> existingSubs = jdbc.query(
                    "select plan_id, expires_at from user_subscription where user_id = ?",
                    (rs, rowNum) -> {
                        Map<String, Object> item = new HashMap<>();
                        item.put("plan_id", rs.getObject("plan_id"));
                        item.put("expires_at", rs.getObject("expires_at"));
                        return item;
                    }, userId);

            int daysToAdd = month * 30;
            OffsetDateTime newExpiresAt = now.plusDays(daysToAdd);
            if (!existingSubs.isEmpty()) {
                Object expObj = existingSubs.get(0).get("expires_at");
                if (expObj instanceof OffsetDateTime currentExp && currentExp.isAfter(now)) {
                    newExpiresAt = currentExp.plusDays(daysToAdd);
                }
                jdbc.update(
                        "update user_subscription set plan_id = ?, status = 'ACTIVE', expires_at = ?, updated_at = now() where user_id = ?",
                        planId, newExpiresAt, userId);
            } else {
                jdbc.update(
                        "insert into user_subscription (user_id, plan_id, status, started_at, expires_at, updated_at) values (?, ?, 'ACTIVE', now(), ?, now())",
                        userId, planId, newExpiresAt);
            }

            // Create record in subscription_order
            UUID orderId = UUID.randomUUID();
            int amountMinor = (int) Math.round(Double.parseDouble(String.valueOf(order.getOrDefault("total_amount", "19.90"))) * 100);
            jdbc.update(
                    "insert into subscription_order (id, user_id, plan_id, provider, provider_order_id, idempotency_key, status, amount_minor, currency, checkout_url, paid_at, created_at, updated_at) " +
                            "values (?, ?, ?, 'afdian', ?, ?, 'PAID', ?, 'CNY', 'https://afdian.com', now(), now(), now())",
                    orderId, userId, planId, outTradeNo, "afdian_" + outTradeNo, amountMinor);

            auditService.record("BILLING_AFDIAN_ORDER_PAID", userId, null, orderId, Map.of(
                    "outTradeNo", outTradeNo,
                    "months", month,
                    "email", targetEmail,
                    "expiresAt", newExpiresAt.toString()
            ));
        }

        // Record payment_event
        try {
            String payloadJson = mapper.writeValueAsString(payload);
            jdbc.update(
                    "insert into payment_event (provider, provider_event_id, order_id, payload, processed_at) values ('afdian', ?, null, ?::jsonb, now())",
                    outTradeNo, payloadJson);
        } catch (DuplicateKeyException e) {
            return Map.of("ec", 200, "em", "already_processed");
        } catch (JsonProcessingException ignored) {}

        if (userId == null) {
            return Map.of("ec", 200, "em", "acknowledged_user_not_found", "note", "Remark could not be matched to an existing user: " + remark);
        }

        return Map.of("ec", 200, "em", "ok");
    }
}
