package com.aiwriter.backend.common;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.UUID;

@Service
public class AuditService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public AuditService(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    public void record(String action, UUID actorId, UUID workspaceId, UUID projectId, UUID resourceId, Map<String, ?> metadata) {
        try {
            String json = mapper.writeValueAsString(metadata == null ? Map.of() : metadata);
            jdbc.update("insert into audit_log(workspace_id, project_id, actor_id, action, resource_id, metadata) values (?, ?, ?, ?, ?, ?::jsonb)",
                    workspaceId, projectId, actorId, action, resourceId, json);
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException("Audit metadata cannot be serialized", exception);
        }
    }

    public void record(String action, UUID actorId, UUID projectId, UUID resourceId, Map<String, ?> metadata) {
        record(action, actorId, null, projectId, resourceId, metadata);
    }
}
