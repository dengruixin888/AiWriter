package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.LinkedHashMap;

@Service
public class EvaluationService {
    private static final List<String> METRICS = List.of("USER_ACCEPTED", "USER_REJECTED", "USER_EDITED", "CITATION_CORRECT", "CONSISTENCY_PASS", "TASK_COMPLETED");
    private final JdbcTemplate jdbc;
    private final ProjectAuthorizationService authorization;
    private final ObjectMapper mapper;

    @Autowired
    public EvaluationService(JdbcTemplate jdbc, ProjectAuthorizationService authorization, ObjectMapper mapper) { this.jdbc = jdbc; this.authorization = authorization; this.mapper = mapper; }

    // Kept for small unit callers that construct this service without a Spring context.
    public EvaluationService(JdbcTemplate jdbc, ProjectAuthorizationService authorization) { this(jdbc, authorization, new ObjectMapper()); }

    public void record(UUID userId, UUID projectId, EvaluationRequest request) {
        authorization.requireEdit(userId, projectId);
        if (request == null || request.requestId() == null || request.metric() == null) throw ApiException.badRequest("INVALID_EVALUATION", "requestId and metric are required");
        String metric = request.metric().trim().toUpperCase(java.util.Locale.ROOT);
        if (!METRICS.contains(metric)) throw ApiException.badRequest("INVALID_EVALUATION_METRIC", "Evaluation metric is not supported");
        double score = request.score() == null ? ((metric.equals("USER_ACCEPTED") || metric.equals("CITATION_CORRECT") || metric.equals("CONSISTENCY_PASS") || metric.equals("TASK_COMPLETED")) ? 1 : 0) : request.score();
        if (!Double.isFinite(score)) throw ApiException.badRequest("INVALID_EVALUATION_SCORE", "Evaluation score must be finite");
        score = Math.max(0, Math.min(1, score));
        jdbc.update("insert into ai_eval_event(request_id, run_id, project_id, user_id, metric, score, metadata) values (?, ?, ?, ?, ?, ?, ?::jsonb) on conflict (request_id, metric) do update set run_id = excluded.run_id, score = excluded.score, metadata = excluded.metadata", request.requestId(), request.runId(), projectId, userId, metric, score, json(safeMetadata(request.metadata())));
    }

    public List<Map<String, Object>> summary(UUID userId, UUID projectId, int days) {
        authorization.requireView(userId, projectId);
        int bounded = Math.max(1, Math.min(90, days));
        return jdbc.queryForList("select metric, count(*) samples, round(avg(score), 4) average_score from ai_eval_event where project_id = ? and created_at >= now() - (? * interval '1 day') group by metric order by metric", projectId, bounded);
    }

    public Map<String, Object> replay(UUID userId, UUID projectId, UUID requestId, int limit) {
        authorization.requireView(userId, projectId);
        if (requestId == null) throw ApiException.badRequest("INVALID_REPLAY_REQUEST", "requestId is required");
        int bounded = Math.max(1, Math.min(200, limit));
        Map<String, Object> result = new java.util.LinkedHashMap<>();
        result.put("requestId", requestId);
        result.put("trace", jdbc.queryForList("select event_type, duration_ms, data, created_at from ai_trace_event where project_id = ? and (request_id = ? or run_id = ?) order by created_at limit ?", projectId, requestId, requestId, bounded));
        result.put("usage", jdbc.queryForList("select provider, model, input_tokens, output_tokens, latency_ms, estimated_cost, cost_status, status, metadata, created_at from ai_usage_event where project_id = ? and (request_id = ? or run_id = ?) order by created_at limit ?", projectId, requestId, requestId, bounded));
        result.put("evaluations", jdbc.queryForList("select metric, score, metadata, created_at from ai_eval_event where project_id = ? and (request_id = ? or run_id = ?) order by created_at limit ?", projectId, requestId, requestId, bounded));
        return result;
    }

    private String json(Map<String, Object> metadata) {
        try {
            return mapper.writeValueAsString(metadata);
        } catch (JsonProcessingException e) { throw ApiException.badRequest("INVALID_EVALUATION_METADATA", "Evaluation metadata is invalid"); }
    }

    private Map<String, Object> safeMetadata(Map<String, Object> metadata) {
        Map<String, Object> safe = new LinkedHashMap<>();
        if (metadata == null) return safe;
        if (metadata.get("source") instanceof String source) {
            String normalized = source.trim().toUpperCase(java.util.Locale.ROOT);
            if (List.of("AGENT_PANEL", "EDITOR", "SYSTEM").contains(normalized)) safe.put("source", normalized);
        }
        if (metadata.get("mode") instanceof String mode && "AGENT".equalsIgnoreCase(mode.trim())) safe.put("mode", "AGENT");
        if (metadata.get("intent") instanceof String intent) {
            String normalized = intent.trim().toUpperCase(java.util.Locale.ROOT);
            if (List.of("CHAT", "PLAN", "CONSISTENCY_CHECK", "WORLD_QUERY", "REWRITE", "FILE_EDIT", "DRAFT", "EXPAND").contains(normalized)) safe.put("intent", normalized);
        }
        if (metadata.get("feedbackCode") instanceof String code && code.matches("[A-Z0-9_]{1,64}")) safe.put("feedbackCode", code);
        return safe;
    }

    public record EvaluationRequest(UUID requestId, UUID runId, String metric, Double score, Map<String, Object> metadata) { }
}
