package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class UsageTraceService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectAuthorizationService authorization;
    private final MeterRegistry metrics;

    public UsageTraceService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectAuthorizationService authorization, MeterRegistry metrics) { this.jdbc = jdbc; this.mapper = mapper; this.authorization = authorization; this.metrics = metrics; }

    public void trace(UUID userId, UUID projectId, TraceRequest request) {
        authorization.requireEdit(userId, projectId);
        if (request == null || request.requestId() == null || request.eventType() == null || request.eventType().isBlank()) throw ApiException.badRequest("INVALID_TRACE", "requestId and eventType are required");
        String eventType = request.eventType().trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("MODEL_ROUND_COMPLETED", "MODEL_ROUND_FAILED", "TOOL_COMPLETED", "PLAN_STEP_COMPLETED", "TASK_COMPLETED", "TASK_FAILED").contains(eventType)) throw ApiException.badRequest("INVALID_TRACE_EVENT", "Trace event type is not supported");
        long duration = request.durationMs() == null ? 0 : Math.min(86_400_000L, Math.max(0, request.durationMs()));
        jdbc.update("insert into ai_trace_event(request_id, run_id, task_id, project_id, user_id, event_type, duration_ms, data) values (?, ?, ?, ?, ?, ?, ?, ?::jsonb)", request.requestId(), request.runId(), request.taskId(), projectId, userId, eventType, duration, json(traceData(request.data())));
    }

    public void usage(UUID userId, UUID projectId, UsageRequest request) {
        authorization.requireEdit(userId, projectId);
        if (request == null || request.requestId() == null) throw ApiException.badRequest("INVALID_USAGE", "requestId is required");
        String costStatus = request.costStatus() == null ? "UNPRICED" : request.costStatus().trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("ACTUAL", "ESTIMATED", "UNPRICED").contains(costStatus)) costStatus = "UNPRICED";
        String status = request.status() == null ? "COMPLETED" : request.status().trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("COMPLETED", "FAILED", "CANCELLED", "BUDGET_EXHAUSTED").contains(status)) status = "COMPLETED";
        double estimatedCost = request.estimatedCost() == null || !Double.isFinite(request.estimatedCost()) ? 0 : Math.min(1_000_000_000d, Math.max(0, request.estimatedCost()));
        int inputTokens = Math.min(10_000_000, nonNegative(request.inputTokens())), outputTokens = Math.min(10_000_000, nonNegative(request.outputTokens()));
        long latency = Math.min(86_400_000L, nonNegative(request.latencyMs()));
        int inserted = jdbc.update("insert into ai_usage_event(request_id, run_id, task_id, project_id, user_id, provider, model, input_tokens, output_tokens, latency_ms, estimated_cost, cost_status, status, metadata) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb) on conflict (request_id) do nothing", request.requestId(), request.runId(), request.taskId(), projectId, userId, trim(request.provider(), 120), safeModel(request.model()), inputTokens, outputTokens, latency, estimatedCost, costStatus, status, json(usageMetadata(request.metadata(), costStatus)));
        if (inserted > 0) {
            metrics.counter("aiwriter.agent.model.requests").increment();
            metrics.counter("aiwriter.agent.model.tokens", "direction", "input").increment(inputTokens);
            metrics.counter("aiwriter.agent.model.tokens", "direction", "output").increment(outputTokens);
            Timer.builder("aiwriter.agent.model.latency").register(metrics).record(latency, java.util.concurrent.TimeUnit.MILLISECONDS);
        }
    }

    public List<Map<String, Object>> summary(UUID userId, UUID projectId, int days) {
        authorization.requireView(userId, projectId);
        int bounded = Math.max(1, Math.min(90, days));
        return jdbc.queryForList("select coalesce(model, '') model, coalesce(metadata->>'currency', '') currency, count(*) requests, coalesce(sum(input_tokens), 0) input_tokens, coalesce(sum(output_tokens), 0) output_tokens, coalesce(sum(estimated_cost), 0) estimated_cost, count(*) filter (where cost_status = 'UNPRICED') unpriced_requests, coalesce(avg(latency_ms), 0) avg_latency_ms from ai_usage_event where project_id = ? and created_at >= now() - (? * interval '1 day') group by model, metadata->>'currency' order by requests desc", projectId, bounded);
    }
    private int nonNegative(Integer value) { return value == null ? 0 : Math.max(0, value); }
    private long nonNegative(Long value) { return value == null ? 0L : Math.max(0L, value); }
    private String trim(String value, int max) { if (value == null) return null; String text = value.trim().replaceAll("[\\p{Cntrl}]", ""); return text.substring(0, Math.min(max, text.length())); }
    private String safeModel(String value) { String model = trim(value, 180); if (model == null) return null; return model.replaceAll("[^A-Za-z0-9._:/@+ -]", "_"); }
    private Map<String, Object> traceData(Map<String, Object> data) {
        Map<String, Object> safe = new LinkedHashMap<>(); if (data == null) return safe;
        for (String key : List.of("round", "toolCallCount")) { Object value = data.get(key); if (value instanceof Number number) safe.put(key, Math.max(0, Math.min(100_000, number.intValue()))); }
        if (data.get("status") instanceof String status && List.of("COMPLETED", "FAILED", "BLOCKED").contains(status.toUpperCase(java.util.Locale.ROOT))) safe.put("status", status.toUpperCase(java.util.Locale.ROOT));
        if (data.get("model") instanceof String model) safe.put("model", safeModel(model));
        if (data.get("errorCode") instanceof String errorCode && errorCode.matches("[A-Z0-9_]{1,64}")) safe.put("errorCode", errorCode);
        if (data.get("operation") instanceof String operation && List.of("READ", "WRITE", "PATCH", "DELETE", "SEARCH").contains(operation.toUpperCase(java.util.Locale.ROOT))) safe.put("operation", operation.toUpperCase(java.util.Locale.ROOT));
        if (data.get("tool") instanceof String tool && List.of("read_files", "list_project_files", "search_world", "create_or_overwrite_file", "patch_file_content", "delete_file", "load_skill", "load_skill_asset", "propose_project_memory", "spawn_agent_children").contains(tool)) safe.put("tool", tool);
        return safe;
    }
    private Map<String, Object> usageMetadata(Map<String, Object> data, String costStatus) {
        Map<String, Object> safe = new LinkedHashMap<>(); safe.put("costStatus", costStatus);
        if (data != null && data.get("currency") instanceof String currency) {
            String normalized = currency.trim().toUpperCase(java.util.Locale.ROOT);
            if (normalized.matches("[A-Z]{3,8}")) safe.put("currency", normalized);
        }
        if (data != null && "agent".equals(data.get("mode"))) safe.put("mode", "agent");
        return safe;
    }
    private String json(Map<String, Object> value) {
        try {
            String encoded = mapper.writeValueAsString(value == null ? Map.of() : new LinkedHashMap<>(value));
            if (encoded.length() > 65_536) throw ApiException.badRequest("TRACE_DATA_TOO_LARGE", "Trace data is too large");
            return encoded;
        } catch (JsonProcessingException e) { throw ApiException.badRequest("INVALID_TRACE_DATA", "Trace data is invalid"); }
    }
    public record TraceRequest(UUID requestId, UUID runId, UUID taskId, String eventType, Long durationMs, Map<String, Object> data) { }
    public record UsageRequest(UUID requestId, UUID runId, UUID taskId, String provider, String model, Integer inputTokens, Integer outputTokens, Long latencyMs, Double estimatedCost, String costStatus, String status, Map<String, Object> metadata) { }
}
