package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class MemoryService {
    private static final int MAX_CONTENT = 100_000;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectAuthorizationService authorization;
    private final AuditService audit;

    public MemoryService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectAuthorizationService authorization, AuditService audit) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.authorization = authorization;
        this.audit = audit;
    }

    public List<Map<String, Object>> search(UUID userId, UUID projectId, String query, int limit) {
        authorization.requireView(userId, projectId);
        String value = query == null ? "" : query.trim();
        int bounded = Math.max(1, Math.min(100, limit));
        if (value.isBlank()) {
            return jdbc.queryForList("select id, kind, subject, predicate, object_value, content, confidence, status, source_path, source_revision, metadata, created_at, updated_at from project_memory_item where project_id = ? and status in ('PROPOSED','CONFIRMED') order by confidence desc, updated_at desc limit ?", projectId, bounded);
        }
        String like = "%" + value.replace("%", "\\%").replace("_", "\\_") + "%";
        return jdbc.queryForList("select id, kind, subject, predicate, object_value, content, confidence, status, source_path, source_revision, metadata, created_at, updated_at from project_memory_item where project_id = ? and status in ('PROPOSED','CONFIRMED') and (subject ilike ? escape '\\' or predicate ilike ? escape '\\' or object_value ilike ? escape '\\' or content ilike ? escape '\\') order by confidence desc, updated_at desc limit ?", projectId, like, like, like, like, bounded);
    }

    public Map<String, Object> create(UUID userId, UUID projectId, MemoryRequest request) {
        authorization.requireEdit(userId, projectId);
        String content = required(request.content(), "content");
        if (content.length() > MAX_CONTENT) throw ApiException.badRequest("MEMORY_TOO_LARGE", "Memory content is too large");
        String kind = normalizeKind(request.kind());
        double confidence = request.confidence() == null ? 0.5 : Math.max(0, Math.min(1, request.confidence()));
        UUID id = UUID.randomUUID();
        // New facts are proposals by design. Confirmation is an explicit,
        // separately audited state transition through PATCH /memory/{id}.
        String status = "PROPOSED";
        jdbc.update("insert into project_memory_item(id, project_id, kind, subject, predicate, object_value, content, confidence, status, source_path, source_revision, metadata, created_by) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?)", id, projectId, kind, trim(request.subject(), 240), trim(request.predicate(), 240), trim(request.objectValue(), 2000), content, confidence, status, trim(request.sourcePath(), 512), request.sourceRevision(), json(request.metadata()), userId);
        audit.record("AGENT_MEMORY_CREATE", userId, projectId, id, Map.of("kind", kind, "status", status, "sourcePath", trim(request.sourcePath(), 512) == null ? "" : trim(request.sourcePath(), 512)));
        return jdbc.queryForMap("select id, project_id, kind, subject, predicate, object_value, content, confidence, status, source_path, source_revision, metadata, created_at, updated_at from project_memory_item where id = ?", id);
    }

    public Map<String, Object> updateStatus(UUID userId, UUID projectId, UUID id, String status) {
        authorization.requireEdit(userId, projectId);
        String normalized = normalizeStatus(status);
        int updated = jdbc.update("update project_memory_item set status = ?, updated_at = now() where id = ? and project_id = ?", normalized, id, projectId);
        if (updated == 0) throw ApiException.notFound("Memory item not found");
        audit.record("AGENT_MEMORY_STATUS", userId, projectId, id, Map.of("status", normalized));
        return jdbc.queryForMap("select id, project_id, kind, subject, predicate, object_value, content, confidence, status, source_path, source_revision, metadata, created_at, updated_at from project_memory_item where id = ?", id);
    }

    private String normalizeKind(String value) {
        String normalized = value == null ? "OTHER" : value.trim().toUpperCase(java.util.Locale.ROOT);
        return List.of("PREFERENCE", "CHARACTER", "RELATIONSHIP", "LOCATION", "FACTION", "RULE", "TIMELINE", "ITEM", "PLOT", "STYLE", "OTHER").contains(normalized) ? normalized : "OTHER";
    }
    private String normalizeStatus(String value) {
        String normalized = value == null ? "PROPOSED" : value.trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("PROPOSED", "CONFIRMED", "REJECTED", "STALE").contains(normalized)) throw ApiException.badRequest("INVALID_MEMORY_STATUS", "Invalid memory status");
        return normalized;
    }
    private String required(String value, String field) { if (value == null || value.isBlank()) throw ApiException.badRequest("INVALID_MEMORY_" + field.toUpperCase(), field + " is required"); return value.trim(); }
    private String trim(String value, int max) { if (value == null) return null; return value.trim().substring(0, Math.min(max, value.trim().length())); }
    private String json(Map<String, Object> value) {
        try {
            String encoded = mapper.writeValueAsString(value == null ? Map.of() : new LinkedHashMap<>(value));
            if (encoded.length() > 65_536) throw ApiException.badRequest("MEMORY_METADATA_TOO_LARGE", "Memory metadata is too large");
            return encoded;
        } catch (JsonProcessingException e) { throw ApiException.badRequest("INVALID_MEMORY_METADATA", "Memory metadata is invalid"); }
    }
    public record MemoryRequest(String kind, String subject, String predicate, String objectValue, String content, Double confidence, String status, String sourcePath, Long sourceRevision, Map<String, Object> metadata) { }
}
