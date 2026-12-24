package com.aiwriter.backend.ai.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.billing.service.BillingService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import org.springframework.transaction.support.TransactionTemplate;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;

@Service
public class LlmProxyService {

    private final ObjectMapper mapper;
    private final JdbcTemplate jdbc;
    private final HttpClient httpClient;
    private final TransactionTemplate transaction;
    private final boolean chargePoints;
    private final BillingService billing;

    private final Channel primary;
    private final Channel fallback;

    public LlmProxyService(
            ObjectMapper mapper,
            JdbcTemplate jdbc, TransactionTemplate transaction, BillingService billing,
            @Value("${aiwriter.billing.charge-points:${AIWRITER_BILLING_CHARGE_POINTS:false}}") boolean chargePoints,
            @Value("${aiwriter.llm.primary.base-url:${AIWRITER_LLM_PRIMARY_URL:https://api.deepseek.com/v1}}") String primaryUrl,
            @Value("${aiwriter.llm.primary.api-key:${AIWRITER_LLM_PRIMARY_KEY:}}") String primaryKey,
            @Value("${aiwriter.llm.primary.model:${AIWRITER_LLM_PRIMARY_MODEL:deepseek-chat}}") String primaryModel,
            @Value("${aiwriter.llm.fallback.base-url:${AIWRITER_LLM_FALLBACK_URL:https://dashscope.aliyuncs.com/compatible-mode/v1}}") String fallbackUrl,
            @Value("${aiwriter.llm.fallback.api-key:${AIWRITER_LLM_FALLBACK_KEY:}}") String fallbackKey,
            @Value("${aiwriter.llm.fallback.model:${AIWRITER_LLM_FALLBACK_MODEL:qwen-plus}}") String fallbackModel) {
        this.mapper = mapper;
        this.jdbc = jdbc;
        this.billing=billing;
        this.transaction = transaction;
        this.chargePoints = chargePoints;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.primary = new Channel("primary", primaryUrl, primaryKey, primaryModel);
        this.fallback = new Channel("fallback", fallbackUrl, fallbackKey, fallbackModel);
    }

    private record Channel(String name, String url, String key, String model) {
        Channel {
            url = Objects.toString(url, "").trim().replaceAll("/+$", "");
            key = Objects.toString(key, "").trim();
            model = Objects.toString(model, "").trim();
        }

        boolean configured() {
            if (key.isBlank() || model.isBlank() || model.length() > 180) return false;
            try {
                URI uri = URI.create(url);
                return uri.getHost() != null && ("https".equalsIgnoreCase(uri.getScheme())
                        || "http".equalsIgnoreCase(uri.getScheme()));
            } catch (IllegalArgumentException e) {
                return false;
            }
        }

        Map<String,Object> summary() {
            return Map.of("channel", name, "model", model, "configured", configured());
        }
    }

    public List<Map<String,Object>> channels() {
        return List.of(primary.summary(), fallback.summary());
    }

    public String preferred() {
        return jdbc.queryForObject("select preferred from platform_route where id", String.class);
    }

    public boolean metered() { return chargePoints; }

    private record Rate(int revision, BigDecimal input, BigDecimal output, BigDecimal inPoints, BigDecimal outPoints) {
        BigDecimal total(int in, int out, boolean points) {
            return (points ? inPoints : input).multiply(BigDecimal.valueOf(in))
                    .add((points ? outPoints : output).multiply(BigDecimal.valueOf(out))).movePointLeft(6);
        }
    }

    private Rate rate(String model) {
        return jdbc.query("""
                select revision,input_price_per_million,output_price_per_million,input_points,output_points
                from model_billing_rule where model_key=? and enabled and revision>0
                  and input_price_per_million is not null and output_price_per_million is not null
                """, (r,n) -> new Rate(r.getInt(1),r.getBigDecimal(2),r.getBigDecimal(3),
                        r.getBigDecimal(4),r.getBigDecimal(5)), model)
                .stream().findFirst().orElse(null);
    }

    private record Route(Channel channel, Rate rate) {}

    private Route route(Channel channel) {
        if (!channel.configured()) return null;
        Rate rate = rate(channel.model);
        if (chargePoints && (rate == null || rate.inPoints == null || rate.outPoints == null)) return null;
        return new Route(channel, rate);
    }

    static UUID requestUuid(UUID userId, String requestId) {
        if (requestId == null || requestId.isBlank()) return UUID.randomUUID();
        try {
            return UUID.fromString(requestId);
        } catch (IllegalArgumentException ex) {
            return UUID.nameUUIDFromBytes((userId + ":" + requestId).getBytes(java.nio.charset.StandardCharsets.UTF_8));
        }
    }

    public Map<String,Object> complete(UUID userId, String requestId, Map<String,Object> body) {
        if (!(body.get("messages") instanceof List<?> messages) || messages.isEmpty())
            throw ApiException.badRequest("MESSAGES_REQUIRED", "请填写消息");
        UUID id = requestUuid(userId, requestId);
        boolean first = "primary".equals(preferred());
        Channel backup = first ? fallback : primary;
        Route route = route(first ? primary : fallback);
        if (route == null) {
            route = route(backup);
            backup = null;
        }
        if (route == null) throw unavailable();

        // Claim the request before any network I/O, including across application instances.
        reserve(userId, id, route);
        try {
            while (true) {
                long start = System.nanoTime();
                Completion result;
                try {
                    result = executeCompletion(route.channel, body);
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                    throw unavailable();
                } catch (UpstreamClientException ex) {
                    throw ApiException.badRequest("UPSTREAM_CLIENT_ERROR", "模型请求参数或认证异常 (HTTP " + ex.statusCode + ")");
                } catch (Exception ex) {
                    Route next = backup == null ? null : route(backup);
                    if (next == null) throw unavailable();
                    // The original ID stays reserved until a final outcome is recorded.
                    jdbc.update("""
                            insert into platform_call(id,user_id,model,channel,status,latency_ms,price_revision)
                            values(?,?,?,?,'FAILED',?,?)
                            """, UUID.randomUUID(), userId, route.channel.model, route.channel.name,
                            elapsed(start), revision(route));
                    route = next;
                    backup = null;
                    jdbc.update("update platform_call set model=?,channel=?,price_revision=? where id=? and status='RUNNING'",
                            route.channel.model, route.channel.name, revision(route), id);
                    continue;
                }
                return settle(userId, id, route, result, elapsed(start));
            }
        } catch (RuntimeException error) {
            // Preserve terminal outcomes (including EMPTY and insufficient funds) on API errors.
            try {
                jdbc.update("""
                        update platform_call set status='FAILED',latency_ms=greatest(0,extract(epoch from (now()-created_at))*1000)::bigint
                        where id=? and status='RUNNING'
                        """, id);
            } catch (RuntimeException cleanupFailure) {
                error.addSuppressed(cleanupFailure);
            }
            throw error;
        }
    }

    private static long elapsed(long start) {
        return (System.nanoTime() - start) / 1_000_000;
    }

    private static Integer revision(Route route) {
        return route.rate == null ? null : route.rate.revision;
    }

    private static ApiException unavailable() {
        return ApiException.badRequest("LLM_PROVIDER_ERROR", "暂无可用平台线路，请检查渠道及计价配置");
    }

    private static ApiException insufficient() {
        return ApiException.conflict("INSUFFICIENT_POINTS", "可用积分不足，未扣费");
    }

    private long balance(UUID user) {
        billing.issueDueGrants(user);
        return jdbc.queryForObject("select coalesce(sum(delta),0) from point_entry where user_id=?", Long.class, user);
    }

    private void reserve(UUID user, UUID id, Route route) {
        transaction.executeWithoutResult(tx -> {
            int inserted = jdbc.update("""
                    insert into platform_call(id,user_id,model,channel,status,price_revision)
                    values(?,?,?,?,'RUNNING',?) on conflict do nothing
                    """, id, user, route.channel.model, route.channel.name, revision(route));
            if (inserted == 0) throw ApiException.conflict("DUPLICATE_REQUEST", "该请求已处理或正在执行");
            if (chargePoints && route.rate.inPoints.signum() > 0 && route.rate.outPoints.signum() > 0
                    && balance(user) <= 0) throw insufficient();
        });
    }

    private record Completion(String content, List<?> tools, boolean partial, int in, int out) {
        boolean measured() { return in >= 0 && out >= 0; }
        boolean delivered() { return !content.isBlank() || !tools.isEmpty(); }
    }

    private Map<String,Object> settle(UUID user, UUID id, Route route, Completion result, long latency) {
        Rate rate = route.rate;
        BigDecimal cost = rate != null && result.measured() ? rate.total(result.in, result.out, false) : null;
        long points = chargePoints && result.measured() && result.delivered()
                ? rate.total(result.in, result.out, true).setScale(0, RoundingMode.CEILING).longValueExact() : 0L;
        String status = !result.delivered() ? "EMPTY" : result.partial ? "PARTIAL" : "COMPLETED";
        boolean paid = Boolean.TRUE.equals(transaction.execute(tx -> {
            boolean covered = true;
            if (points > 0) {
                jdbc.queryForObject("select id from app_user where id=? for update", UUID.class, user);
                covered = balance(user) >= points;
            }
            // A provider can incur a cost even when no points may be collected.
            int updated = jdbc.update("""
                    update platform_call set status=?,input_tokens=?,output_tokens=?,latency_ms=?,cost_cny=?,charged=?
                    where id=? and user_id=? and status='RUNNING'
                    """, covered ? status : "FAILED", result.in < 0 ? null : result.in, result.out < 0 ? null : result.out,
                    latency, cost, covered ? points : 0L, id, user);
            if (updated != 1) throw ApiException.conflict("DUPLICATE_REQUEST", "该请求已处理");
            if (covered && points > 0)
                jdbc.update("insert into point_entry(user_id,kind,reference,delta) values(?,'USAGE',?,?)", user, id, -points);
            return covered;
        }));
        if (!paid) throw insufficient();
        if (!result.delivered()) throw ApiException.badRequest("EMPTY_OUTPUT", "本次生成无结果，未扣积分");
        return Map.of("content", result.content, "toolCalls", result.tools, "provider", route.channel.name,
                "model", route.channel.model, "usage", Map.of("inputTokens", Math.max(result.in, 0),
                        "outputTokens", Math.max(result.out, 0), "chargedPoints", points, "model", route.channel.model,
                        "usageSource", result.measured() ? "PROVIDER" : "UNAVAILABLE", "requestId", id));
    }

    private Completion executeCompletion(Channel channel, Map<String, Object> body) throws Exception {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("model", channel.model);
        payload.put("messages", body.get("messages"));
        if (body.get("tools") instanceof List<?> tools && !tools.isEmpty()) payload.put("tools", tools);
        int limit = integer(mapper.valueToTree(body.get("maxOutputTokens")), 4096);
        payload.put("max_tokens", Math.max(256, Math.min(8192, limit)));
        payload.put("stream", false);

        HttpRequest request = HttpRequest.newBuilder(URI.create(channel.url + "/chat/completions"))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + channel.key)
                .timeout(Duration.ofSeconds(60))
                .POST(HttpRequest.BodyPublishers.ofString(mapper.writeValueAsString(payload)))
                .build();
        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        int status = response.statusCode();
        if (status == 400 || status == 401 || status == 403 || status == 422) {
            throw new UpstreamClientException(status);
        }
        if (status < 200 || status >= 300)
            throw new java.io.IOException("Upstream HTTP " + status);

        JsonNode json = mapper.readTree(response.body());
        JsonNode choice = json.path("choices").path(0);
        JsonNode message = choice.path("message");
        if (!message.isObject() || json.hasNonNull("error")) throw new java.io.IOException("Invalid model response");
        JsonNode content = message.path("content");
        StringBuilder text = new StringBuilder(content.asText(""));
        if (content.isArray()) {
            for (JsonNode part : content) {
                if ("text".equals(part.path("type").asText())) text.append(part.path("text").asText(""));
            }
        }
        List<JsonNode> tools = new ArrayList<>();
        if (message.path("tool_calls").isArray()) {
            for (JsonNode tool : message.path("tool_calls")) {
                if (!tool.path("function").path("name").asText("").isBlank()) tools.add(tool);
            }
        }
        JsonNode usage = json.path("usage");
        int in = integer(usage.path(usage.has("prompt_tokens") ? "prompt_tokens" : "input_tokens"), -1);
        int out = integer(usage.path(usage.has("completion_tokens") ? "completion_tokens" : "output_tokens"), -1);
        return new Completion(text.toString(), tools, "length".equals(choice.path("finish_reason").asText()), in, out);
    }

    private static int integer(JsonNode value, int fallback) {
        if (value.isIntegralNumber() && value.canConvertToInt()) return value.intValue();
        if (value.isTextual()) {
            try { return Integer.parseInt(value.textValue()); }
            catch (NumberFormatException ignored) { return fallback; }
        }
        return fallback;
    }

    private static final class UpstreamClientException extends RuntimeException {
        private final int statusCode;
        private UpstreamClientException(int statusCode) {
            super("Upstream client error HTTP " + statusCode);
            this.statusCode = statusCode;
        }
    }
}
