package com.aiwriter.backend.billing.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.util.UriComponentsBuilder;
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
    private final boolean enabled;
    private final String checkoutUrl;
    @Autowired(required = false)
    private PaymentProviderService paymentProviders;
    private static final java.util.regex.Pattern EMAIL_PATTERN = java.util.regex.Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}");

    @Autowired
    public BillingService(
            JdbcTemplate jdbc,
            ObjectMapper mapper,
            AuditService auditService,
            @Value("${aiwriter.billing.webhook-secret:${AIWRITER_BILLING_WEBHOOK_SECRET:}}") String webhookSecret,
            @Value("${aiwriter.billing.afdian-token:${AIWRITER_AFDIAN_TOKEN:}}") String afdianToken,
            @Value("${aiwriter.billing.enabled:false}") boolean enabled,
            @Value("${aiwriter.billing.checkout-url:}") String checkoutUrl) {
        this.enabled = enabled;
        this.checkoutUrl = checkoutUrl == null ? "" : checkoutUrl.trim();
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.auditService = auditService;
        this.webhookSecret = webhookSecret == null ? "" : webhookSecret.trim();
        this.afdianToken = afdianToken == null ? "" : afdianToken.trim();
    }

    private void requireEnabled() {
        if (!enabled) throw new ApiException("BILLING_DISABLED", "Billing is disabled", HttpStatus.SERVICE_UNAVAILABLE);
    }

    @Transactional
    public Map<String, Object> createOrder(UUID userId, String planKey, String provider, String idempotencyKey) {
        if (paymentProviders != null) throw ApiException.badRequest("LEGACY_CHECKOUT_DISABLED", "请使用新的支付订单接口");
        requireEnabled();
        if (!checkoutUrl.startsWith("https://") || webhookSecret.isBlank()) {
            throw new ApiException("CHECKOUT_UNAVAILABLE", "Checkout is not configured", HttpStatus.SERVICE_UNAVAILABLE);
        }
        if (idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 180) {
            throw ApiException.badRequest("IDEMPOTENCY_KEY_REQUIRED", "Idempotency-Key header is required");
        }
        String cleanProvider = (provider == null || provider.isBlank()) ? "wechat" : provider.trim().toLowerCase();

        if (!cleanProvider.matches("[a-z0-9_-]{1,40}") || cleanProvider.equals("afdian")) {
            throw ApiException.badRequest("INVALID_PROVIDER", "Invalid checkout provider");
        }
        jdbc.queryForObject("select id from app_user where id = ? for update", UUID.class, userId);
        // Serialize concurrent retries for the same account.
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
            var prior = getOrder(userId, (UUID) existing.getFirst().get("order_id"));
            if (prior.get("product_id")!=null || !Objects.equals(prior.get("plan_key"), planKey) || !Objects.equals(prior.get("provider"), cleanProvider)) {
                throw ApiException.conflict("IDEMPOTENCY_CONFLICT", "Idempotency key is already used for a different order");
            }
            return prior;
        }

        // Snapshot the entitlement at checkout, independent of later price changes.
        List<Map<String, Object>> plans = jdbc.query(
                "select id, plan_key, name, price_minor, currency, monthly_points from subscription_plan where plan_key = ? and enabled = true for share",
                (rs, rowNum) -> Map.of(
                        "id", (UUID) rs.getObject("id"),
                        "plan_key", rs.getString("plan_key"),
                        "name", rs.getString("name"),
                        "grant",rs.getLong("monthly_points"),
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
        if (amountMinor <= 0) throw ApiException.badRequest("PLAN_NOT_FOR_SALE", "Set the plan price before accepting orders");
        String checkoutUrl = UriComponentsBuilder.fromHttpUrl(this.checkoutUrl)
                .queryParam("order_id", orderId).queryParam("provider", cleanProvider).build().toUriString();

        jdbc.update(
                "insert into subscription_order (id, user_id, plan_id, provider, idempotency_key, status, amount_minor, currency, checkout_url, created_at, updated_at) " +
                        "values (?, ?, ?, ?, ?, 'PENDING', ?, ?, ?, now(), now())",
                orderId, userId, planId, cleanProvider, idempotencyKey, amountMinor, currency, checkoutUrl
        );

        Map<String, Object> response = new LinkedHashMap<>();
        jdbc.update("update subscription_order set grant_points=? where id=?",plan.get("grant"),orderId);
        response.put("id",orderId);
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
        requireEnabled();
        List<Map<String, Object>> orders = jdbc.query(
                "select o.id, o.user_id, o.provider, o.status, o.amount_minor, o.currency, o.checkout_url, o.paid_at, o.created_at, o.grant_points, o.refund_requested_at, p.plan_key, p.name as plan_name,product.product_key,o.product_id " +
                        "from subscription_order o join subscription_plan p on p.id = o.plan_id left join point_product product on product.id=o.product_id " +
                        "where o.id = ? and o.user_id = ?",
                (rs, rowNum) -> {
                    Map<String, Object> item = new LinkedHashMap<>();
                    item.put("order_id", rs.getObject("id"));
                    item.put("user_id", rs.getObject("user_id"));
                    item.put("id",rs.getObject("id"));
                    item.put("product_id",rs.getObject("product_id"));
                    item.put("product_key",rs.getString("product_key"));
                    item.put("grant_points",rs.getLong("grant_points"));
                    item.put("refund_requested_at",rs.getObject("refund_requested_at"));
                    item.put("plan_key", rs.getString("plan_key"));
                    item.put("plan_name", rs.getString("plan_name"));
                    item.put("provider", rs.getString("provider"));
                    item.put("status", rs.getString("status"));
                    item.put("amount_minor", rs.getInt("amount_minor"));
                    item.put("currency", rs.getString("currency"));
                    item.put("checkout_url", rs.getString("checkout_url"));
                    item.put("code_url", rs.getString("checkout_url"));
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
        requireEnabled();
        if (webhookSecret.isEmpty()) throw new ApiException("WEBHOOK_DISABLED", "Webhook is disabled", HttpStatus.SERVICE_UNAVAILABLE);
        verifySignature(rawBody, signatureHeader);

        String eventId = (String) payload.get("eventId");
        String orderIdStr = (String) payload.get("orderId");
        String status = (String) payload.get("status");

        if (eventId == null || eventId.isBlank() || eventId.length() > 180 || orderIdStr == null || status == null || !Set.of("PAID", "FAILED", "CANCELLED", "REFUNDED").contains(status)) {
            throw ApiException.badRequest("INVALID_WEBHOOK_PAYLOAD", "eventId, orderId, and status are required");
        }

        UUID orderId;
        try {
            orderId = UUID.fromString(orderIdStr);
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest("INVALID_ORDER_ID", "orderId is not a valid UUID");
        }

        lockEvent(provider, eventId);
        Integer eventCount = jdbc.queryForObject(
                "select count(*) from payment_event where provider = ? and provider_event_id = ?",
                Integer.class, provider, eventId);
        if (eventCount != null && eventCount > 0) {
            return Map.of("status", "already_processed", "eventId", eventId);
        }

        // 3. Find order
        List<Map<String, Object>> orders = jdbc.query(
                "select id, user_id, plan_id, status from subscription_order where id = ? and provider = ? and gateway_account_id is null for update",
                (rs, rowNum) -> Map.of(
                        "id", (UUID) rs.getObject("id"),
                        "user_id", (UUID) rs.getObject("user_id"),
                        "plan_id", (UUID) rs.getObject("plan_id"),
                        "status", rs.getString("status")
                ), orderId, provider);

        if (orders.isEmpty()) {
            throw ApiException.notFound("Order not found: " + orderId);
        }
        Map<String, Object> order = orders.get(0);
        UUID userId = (UUID) order.get("user_id");
        UUID planId = (UUID) order.get("plan_id");

        if (status.equals(order.get("status"))) return Map.of("status", "already_processed", "eventId", eventId);
        if (!("PENDING".equals(order.get("status")) && !"REFUNDED".equals(status)) &&
                !("PAID".equals(order.get("status")) && "REFUNDED".equals(status))) {
            throw ApiException.conflict("ORDER_STATUS_CONFLICT", "Unexpected order state transition");
        }
        jdbc.queryForObject("select id from app_user where id = ? for update", UUID.class, userId);

        OffsetDateTime now = OffsetDateTime.now();
        OffsetDateTime paidAt = "PAID".equalsIgnoreCase(status) ? now : null;
        jdbc.update(
                "update subscription_order set status = ?, paid_at = coalesce(?, paid_at), updated_at = now() where id = ?",
                status.toUpperCase(), paidAt, orderId);

        var snapshot=jdbc.queryForMap("select product_id,grant_points,entitlement_start,entitlement_end,amount_minor,currency from subscription_order where id=?",orderId);
        boolean topup=snapshot.get("product_id")!=null;
        long grant=((Number)snapshot.get("grant_points")).longValue();
        if (payload.containsKey("amountMinor") && !String.valueOf(snapshot.get("amount_minor")).equals(String.valueOf(payload.get("amountMinor"))) ||
                payload.containsKey("currency") && !snapshot.get("currency").equals(payload.get("currency")))
            throw ApiException.conflict("PAYMENT_MISMATCH","订单金额或币种不匹配");
        if ("REFUNDED".equals(status)) {
            jdbc.update("""
                insert into point_entry(user_id,kind,reference,delta)
                select user_id,'REFUND',reference,-delta from point_entry
                where (reference=? or order_id=?) and kind in ('TOPUP','MONTHLY') on conflict do nothing
                """,orderId,orderId);
            if(!topup && snapshot.get("entitlement_end")!=null) {
                jdbc.update("""
                    update user_subscription s set expires_at=greatest(now(),s.expires_at-(o.entitlement_end-o.entitlement_start)),
                           updated_at=now() from subscription_order o where o.id=? and s.user_id=o.user_id
                           and s.plan_id=o.plan_id and s.expires_at>=o.entitlement_end and o.entitlement_end>now()
                    """,orderId);
            }
        } else if ("PAID".equals(status) && topup) {
            jdbc.update("insert into point_entry(user_id,kind,reference,delta) values(?,'TOPUP',?,?)",userId,orderId,grant);
        } else if ("PAID".equals(status)) {
            // Check existing user subscription
            List<Map<String, Object>> existingSubs = jdbc.query(
                    "select plan_id, expires_at from user_subscription where user_id = ?",
                    (rs, rowNum) -> {
                        Map<String, Object> item = new HashMap<>();
                        item.put("plan_id", rs.getObject("plan_id"));
                        item.put("expires_at", rs.getObject("expires_at", OffsetDateTime.class));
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

            jdbc.update("update subscription_order set entitlement_start=?,entitlement_end=? where id=?",newExpiresAt.minusDays(30),newExpiresAt,orderId);
            issueDueGrants(userId);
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
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Invalid payment event", e);
        }

        return Map.of("status", "processed", "orderId", orderId, "orderStatus", status);
    }

    private void lockEvent(String provider, String eventId) {
        jdbc.queryForObject("select pg_advisory_xact_lock(hashtext(?), hashtext(?))", Object.class, provider, eventId);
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
        requireEnabled();
        if (afdianToken.isBlank()) throw new ApiException("WEBHOOK_DISABLED", "Afdian is disabled", HttpStatus.SERVICE_UNAVAILABLE);
        if (providedToken == null || !MessageDigest.isEqual(afdianToken.getBytes(StandardCharsets.UTF_8), providedToken.trim().getBytes(StandardCharsets.UTF_8))) {
            throw new ApiException("UNAUTHORIZED", "Invalid Afdian token", HttpStatus.UNAUTHORIZED);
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

        if (outTradeNo.isBlank() || outTradeNo.length() > 170) throw ApiException.badRequest("INVALID_ORDER_ID", "Missing trade number");
        lockEvent("afdian", outTradeNo);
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
                    "select id from app_user where lower(email) = lower(?) or display_name = ? order by id for update",
                    (rs, rowNum) -> (UUID) rs.getObject("id"),
                    targetEmail, targetEmail);
            if (userIds.size() == 1) {
                userId = userIds.get(0);
            }
        }

        // Snapshot the entitlement at checkout, independent of later price changes. svip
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

        if (userId == null || planId == null) throw ApiException.notFound("Account or subscription plan unavailable");
        int amountMinor;
        try {
            amountMinor = new java.math.BigDecimal(String.valueOf(order.get("total_amount"))).movePointRight(2).intValueExact();
        } catch (NumberFormatException | ArithmeticException ex) {
            throw ApiException.badRequest("INVALID_PAYMENT", "Invalid payment amount");
        }
        if (amountMinor <= 0 || month > 120) throw ApiException.badRequest("INVALID_PAYMENT", "Invalid payment amount or duration");
        UUID orderId = UUID.randomUUID();
        {
            // Activate / extend SVIP subscription
            List<Map<String, Object>> existingSubs = jdbc.query(
                    "select plan_id, expires_at from user_subscription where user_id = ?",
                    (rs, rowNum) -> {
                        Map<String, Object> item = new HashMap<>();
                        item.put("plan_id", rs.getObject("plan_id"));
                        item.put("expires_at", rs.getObject("expires_at", OffsetDateTime.class));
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
            jdbc.update(
                    "insert into subscription_order (id, user_id, plan_id, provider, provider_order_id, idempotency_key, status, amount_minor, currency, checkout_url, paid_at, created_at, updated_at) " +
                            "values (?, ?, ?, 'afdian', ?, ?, 'PAID', ?, 'CNY', 'https://afdian.com', now(), now(), now())",
                    orderId, userId, planId, outTradeNo, "afdian_" + outTradeNo, amountMinor);

            jdbc.update("""
                    update subscription_order set entitlement_start=?,entitlement_end=?,grant_points=
                    (select monthly_points from subscription_plan where id=?) where id=?
                    """,newExpiresAt.minusDays(daysToAdd),newExpiresAt,planId,orderId);
            issueDueGrants(userId);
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
                    "insert into payment_event (provider, provider_event_id, order_id, payload, processed_at) values ('afdian', ?, ?, ?::jsonb, now())",
                    outTradeNo, orderId, payloadJson);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("Invalid payment event", e);
        }

        return Map.of("ec", 200, "em", "ok");
    }

    public boolean checkoutReady() {
        return paymentProviders == null && enabled && checkoutUrl.startsWith("https://") && !webhookSecret.isBlank();
    }

    @Transactional
    public Map<String,Object> topup(UUID user,String key,String retry) {
        if (paymentProviders != null) throw ApiException.badRequest("LEGACY_CHECKOUT_DISABLED", "请使用新的支付订单接口");
        requireEnabled();
        if(!checkoutReady()) throw ApiException.badRequest("CHECKOUT_UNAVAILABLE","支付渠道未配置");
        if(retry==null || retry.isBlank() || retry.length()>180) throw ApiException.badRequest("INVALID_RETRY","请提供有效订单标识");
        jdbc.queryForObject("select id from app_user where id=? for update",UUID.class,user);
        var prior=jdbc.queryForList("""
            select o.id,p.product_key from subscription_order o left join point_product p on o.product_id=p.id
            where o.user_id=? and o.idempotency_key=?
            """,user,retry);
        if(!prior.isEmpty()) {
            if(key==null || !key.equals(prior.getFirst().get("product_key"))) throw ApiException.conflict("IDEMPOTENCY_CONFLICT","订单标识已使用");
            return getOrder(user,(UUID)prior.getFirst().get("id"));
        }
        UUID id=UUID.randomUUID();
        String url=UriComponentsBuilder.fromHttpUrl(checkoutUrl).queryParam("order_id",id).queryParam("provider","wechat").build().toUriString();
        int n=jdbc.update("""
            insert into subscription_order(id,user_id,plan_id,product_id,provider,status,idempotency_key,amount_minor,grant_points,currency,checkout_url)
            select ?,?,s.id,p.id,'wechat','PENDING',?,p.price_minor,p.points,'CNY',? from point_product p
            cross join subscription_plan s where p.product_key=? and p.enabled and s.plan_key='free'
            """,id,user,retry,url,key);
        if(n!=1) throw ApiException.notFound("充值包不存在或已下架");
        return getOrder(user,id);
    }

    // Each paid 30-day period is a separate immutable credit, including multi-period renewals.
    @Transactional
    public void issueDueGrants(UUID user) {
        // Serialize monthly grants with payment fulfillment and refund entitlement reversal.
        jdbc.queryForObject("select id from app_user where id = ? for update", UUID.class, user);
        jdbc.update("""
            insert into point_entry(user_id,kind,reference,delta,order_id)
            select o.user_id,'MONTHLY',md5(o.id::text||'/'||n)::uuid,o.grant_points,o.id
            from subscription_order o cross join lateral generate_series(0,119) n
            where o.user_id=? and o.status='PAID' and o.grant_points>0
              and (o.gateway_account_id is null or o.fulfillment_status='COMPLETED')
              and o.entitlement_start+n*interval '720 hours' <= now()
              and o.entitlement_start+n*interval '720 hours' < o.entitlement_end
            on conflict do nothing
            """,user);
    }
}
