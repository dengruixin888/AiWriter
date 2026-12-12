package com.aiwriter.backend.task.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@Service
public class TaskSubmissionService {
    private static final Set<String> TASK_TYPES = Set.of("WORLD_REINDEX", "MEMORY_CONSISTENCY");
    private final JdbcTemplate jdbc;
    private final TaskEventService events;
    private final ProjectAuthorizationService authorization;
    private final int maxActivePerUserProject;

    public TaskSubmissionService(JdbcTemplate jdbc, TaskEventService events, ProjectAuthorizationService authorization,
                                 @Value("${aiwriter.tasks.max-active-per-user-project:3}") int maxActivePerUserProject) {
        this.jdbc = jdbc;
        this.events = events;
        this.authorization = authorization;
        this.maxActivePerUserProject = Math.max(1, Math.min(10, maxActivePerUserProject));
    }

    @Transactional
    public Map<String, Object> submit(UUID userId, UUID projectId, String requestedType, UUID sessionId) {
        String type = requestedType == null ? "" : requestedType.trim().toUpperCase(java.util.Locale.ROOT);
        if (!TASK_TYPES.contains(type)) throw ApiException.badRequest("INVALID_TASK_TYPE", "Task type is not supported");
        if (type.equals("WORLD_REINDEX")) authorization.requireEdit(userId, projectId);
        else authorization.requireView(userId, projectId);

        if (sessionId != null && !Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists(select 1 from conversation_session where id = ? and project_id = ?)",
                Boolean.class, sessionId, projectId))) {
            throw ApiException.badRequest("SESSION_PROJECT_MISMATCH", "Session does not belong to project");
        }

        List<UUID> lockedMembership = jdbc.query("select project_id from novel_project_member where project_id = ? and user_id = ? for update",
                (rs, row) -> rs.getObject(1, UUID.class), projectId, userId);
        if (lockedMembership.isEmpty()) throw ApiException.notFound("Project membership not found");
        Integer active = jdbc.queryForObject("select count(*) from ai_task where project_id = ? and created_by = ? and task_type in ('WORLD_REINDEX','MEMORY_CONSISTENCY') and status in ('QUEUED','RUNNING')", Integer.class, projectId, userId);
        if (active != null && active >= maxActivePerUserProject) {
            throw new ApiException("TASK_LIMIT", "Active background task limit reached for this project", org.springframework.http.HttpStatus.TOO_MANY_REQUESTS);
        }

        Map<String, Object> metadata = Map.of("kind", type);
        UUID taskId = events.createTask(userId, projectId, sessionId, type, metadata);
        events.append(taskId, "TASK_QUEUED", Map.of("taskType", type));
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", taskId);
        result.put("projectId", projectId);
        result.put("sessionId", sessionId);
        result.put("taskType", type);
        result.put("status", "QUEUED");
        return result;
    }

    public List<Map<String, Object>> list(UUID userId, UUID projectId, int limit) {
        authorization.requireView(userId, projectId);
        int bounded = Math.max(1, Math.min(50, limit));
        return jdbc.queryForList("select id, project_id, session_id, task_type, status, result, error_code, created_at, updated_at from ai_task where project_id = ? and created_by = ? and task_type in ('WORLD_REINDEX','MEMORY_CONSISTENCY') order by created_at desc limit ?", projectId, userId, bounded);
    }
}
