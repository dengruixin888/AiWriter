package com.aiwriter.backend.task.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.time.Instant;

@Service
public class TaskEventService {
    private final JdbcTemplate jdbc; private final ObjectMapper mapper;
    public TaskEventService(JdbcTemplate jdbc, ObjectMapper mapper) { this.jdbc = jdbc; this.mapper = mapper; }
    public UUID createTask(UUID userId, UUID projectId, UUID sessionId, String type, Object request) {
        return createTask(UUID.randomUUID(), userId, projectId, sessionId, type, request);
    }
    public UUID createTask(UUID id, UUID userId, UUID projectId, UUID sessionId, String type, Object request) {
        jdbc.update("insert into ai_task(id, project_id, session_id, task_type, status, request, created_by) values (?, ?, ?, ?, 'QUEUED', ?::jsonb, ?) on conflict (id) do nothing", id, projectId, sessionId, type, json(request), userId);
        return id;
    }
    @Transactional public long append(UUID taskId, String type, Object data) {
        jdbc.queryForObject("select id from ai_task where id = ? for update", UUID.class, taskId);
        Long next = jdbc.queryForObject("select coalesce(max(sequence), 0) + 1 from ai_task_event where task_id = ?", Long.class, taskId);
        jdbc.update("insert into ai_task_event(task_id, sequence, event_type, data) values (?, ?, ?, ?::jsonb)", taskId, next, type, json(envelope(taskId, next, type, data)));
        return next;
    }

    public Map<String, Object> envelope(UUID taskId, long sequence, String type, Object data) {
        Map<String, Object> value = new LinkedHashMap<>();
        String sessionId = jdbc.query("select coalesce(session_id::text, '') from ai_task where id = ?", (rs, row) -> rs.getString(1), taskId).stream().findFirst().orElse("");
        value.put("id", sequence); value.put("type", type); value.put("requestId", taskId); value.put("taskId", taskId); value.put("sessionId", sessionId); value.put("timestamp", Instant.now()); value.put("data", data);
        return value;
    }
    public void status(UUID taskId, String status, String result, String errorCode) { jdbc.update("update ai_task set status = ?, result = ?, error_code = ?, updated_at = now() where id = ?", status, result, errorCode, taskId); }
    public List<TaskEvent> after(UUID taskId, long after) { return jdbc.query("select sequence, event_type, data, created_at from ai_task_event where task_id = ? and sequence > ? order by sequence", (rs, row) -> new TaskEvent(rs.getLong(1), rs.getString(2), parse(rs.getString(3)), rs.getObject(4)), taskId, after); }
    public String status(UUID taskId) {
        return jdbc.query("select status from ai_task where id = ?", (rs, row) -> rs.getString(1), taskId).stream().findFirst().orElse(null);
    }
    public boolean isTerminal(UUID taskId) {
        return switch (String.valueOf(status(taskId))) {
            case "COMPLETED", "FAILED", "CANCELLED", "INTERRUPTED" -> true;
            default -> false;
        };
    }
    public record TaskEvent(long sequence, String type, Object data, Object createdAt) { }
    private Object parse(String value) { try { return mapper.readTree(value); } catch (JsonProcessingException e) { return value; } }
    private String json(Object value) { try { return mapper.writeValueAsString(value); } catch (JsonProcessingException e) { throw new IllegalArgumentException(e); } }
}
