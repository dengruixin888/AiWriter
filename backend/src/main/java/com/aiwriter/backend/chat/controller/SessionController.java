package com.aiwriter.backend.chat.controller;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
public class SessionController {
    private static final int MAX_MESSAGE_LENGTH = 2_000_000;
    private static final int MAX_METADATA_LENGTH = 262_144;
    private final JdbcTemplate jdbc;
    private final ProjectAuthorizationService authorization;
    private final ObjectMapper objectMapper;
    public SessionController(JdbcTemplate jdbc, ProjectAuthorizationService authorization, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.authorization = authorization;
        this.objectMapper = objectMapper;
    }
    @GetMapping("/api/v1/projects/{projectId}/sessions")
    public List<Map<String, Object>> list(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        return jdbc.query("select s.id, s.project_id as book_id, s.title, s.mode, coalesce(left(m.content, 120), '') preview, (select count(*) from conversation_message x where x.session_id = s.id) msg_count, s.updated_at from conversation_session s left join lateral (select content from conversation_message where session_id = s.id order by created_at desc limit 1) m on true where s.project_id = ? order by s.updated_at desc", (rs, row) -> sessionRow(rs.getObject("id", UUID.class), rs.getObject("book_id", UUID.class), rs.getString("title"), rs.getString("mode"), rs.getString("preview"), rs.getInt("msg_count"), rs.getObject("updated_at")), projectId);
    }
    @PostMapping("/api/v1/projects/{projectId}/sessions")
    public Map<String, Object> create(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody Map<String, String> request) {
        authorization.requireEdit(userId, projectId); UUID id = UUID.randomUUID(); String title = request.getOrDefault("title", "新会话"); String mode = normalizeMode(request.get("mode"));
        jdbc.update("insert into conversation_session(id, project_id, title, mode, created_by) values (?, ?, ?, ?, ?)", id, projectId, title, mode, userId);
        return Map.of("id", id, "bookId", projectId, "title", title, "mode", mode, "preview", "", "msgCount", 0, "updatedAt", System.currentTimeMillis());
    }
    @PatchMapping("/api/v1/sessions/{sessionId}")
    public void rename(@RequestAttribute UUID userId, @PathVariable UUID sessionId, @RequestBody Map<String, String> request) { UUID projectId = ownerProject(userId, sessionId); authorization.requireEdit(userId, projectId); if (request.containsKey("mode") && request.containsKey("title")) { jdbc.update("update conversation_session set title = ?, mode = ?, updated_at = now() where id = ?", request.get("title"), normalizeMode(request.get("mode")), sessionId); } else if (request.containsKey("mode")) { jdbc.update("update conversation_session set mode = ?, updated_at = now() where id = ?", normalizeMode(request.get("mode")), sessionId); } else jdbc.update("update conversation_session set title = ?, updated_at = now() where id = ?", request.getOrDefault("title", "新会话"), sessionId); }
    @DeleteMapping("/api/v1/sessions/{sessionId}")
    public void delete(@RequestAttribute UUID userId, @PathVariable UUID sessionId) { UUID projectId = ownerProject(userId, sessionId); authorization.requireEdit(userId, projectId); jdbc.update("delete from conversation_session where id = ?", sessionId); }
    @GetMapping("/api/v1/sessions/{sessionId}/messages")
    public List<Map<String, Object>> messages(@RequestAttribute UUID userId, @PathVariable UUID sessionId) { ownerProject(userId, sessionId); return jdbc.queryForList("select coalesce(client_message_id, id::text) as id, session_id, role, content, metadata, created_at from conversation_message where session_id = ? order by created_at, id", sessionId); }
    public record MessageRequest(@Size(max = 160) String clientMessageId, @NotNull @Size(max = MAX_MESSAGE_LENGTH) String content, String role, Map<String, Object> metadata) { }
    @PostMapping("/api/v1/sessions/{sessionId}/messages")
    @Transactional
    public Map<String, Object> upsertMessage(@RequestAttribute UUID userId, @PathVariable UUID sessionId, @Valid @RequestBody MessageRequest request) throws JsonProcessingException {
        UUID projectId = ownerProject(userId, sessionId);
        authorization.requireEdit(userId, projectId);
        String role = normalizeMessageRole(request.role());
        String clientMessageId = request.clientMessageId() == null || request.clientMessageId().isBlank()
                ? UUID.randomUUID().toString() : request.clientMessageId().trim();
        String metadata = objectMapper.writeValueAsString(request.metadata() == null ? Map.of() : new LinkedHashMap<>(request.metadata()));
        if (metadata.length() > MAX_METADATA_LENGTH) throw ApiException.badRequest("MESSAGE_METADATA_TOO_LARGE", "Message metadata is too large");
        Map<String, Object> saved = jdbc.queryForMap("""
                insert into conversation_message(session_id, client_message_id, role, content, metadata)
                values (?, ?, ?, ?, cast(? as jsonb))
                on conflict (session_id, client_message_id) where client_message_id is not null
                do update set role = excluded.role, content = excluded.content, metadata = excluded.metadata, created_at = now()
                returning coalesce(client_message_id, id::text) as id, session_id, role, content, metadata, created_at
                """, sessionId, clientMessageId, role, request.content(), metadata);
        jdbc.update("update conversation_session set updated_at = now() where id = ?", sessionId);
        return saved;
    }
    public record DeleteMessagesRequest(List<String> messageIds) { }
    @DeleteMapping("/api/v1/sessions/{sessionId}/messages")
    public void deleteMessages(@RequestAttribute UUID userId, @PathVariable UUID sessionId, @RequestBody DeleteMessagesRequest request) {
        UUID projectId = ownerProject(userId, sessionId);
        authorization.requireEdit(userId, projectId);
        List<String> ids = request == null || request.messageIds() == null
                ? List.of()
                : request.messageIds().stream()
                        .filter(value -> value != null && !value.isBlank() && value.length() <= 160)
                        .map(String::trim)
                        .distinct()
                        .toList();
        if (ids.isEmpty() || ids.size() > 2) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid message selection");
        String placeholders = String.join(",", java.util.Collections.nCopies(ids.size(), "?"));
        Object[] parameters = new Object[ids.size() * 2 + 1];
        parameters[0] = sessionId;
        for (int index = 0; index < ids.size(); index++) {
            parameters[index + 1] = ids.get(index);
            parameters[index + ids.size() + 1] = ids.get(index);
        }
        jdbc.update("delete from conversation_message where session_id = ? and role in ('USER', 'ASSISTANT') and (id::text in (" + placeholders + ") or client_message_id in (" + placeholders + "))", parameters);
        jdbc.update("update conversation_session set updated_at = now() where id = ?", sessionId);
    }
    private String normalizeMessageRole(String value) {
        String role = value == null ? "" : value.trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("USER", "ASSISTANT", "TOOL").contains(role)) throw ApiException.badRequest("INVALID_MESSAGE_ROLE", "Message role must be USER, ASSISTANT, or TOOL");
        return role;
    }
    private Map<String, Object> sessionRow(UUID id, UUID bookId, String title, String rawMode, String preview, int msgCount, Object updatedAt) {
        String mode = rawMode == null ? inferAndPersistMode(id) : rawMode;
        return Map.of("id", id, "bookId", bookId, "title", title, "mode", mode, "preview", preview, "msgCount", msgCount, "updatedAt", updatedAt == null ? 0 : updatedAt);
    }
    private String inferAndPersistMode(UUID sessionId) {
        boolean agent = jdbc.queryForObject("select exists(select 1 from conversation_message where session_id = ? and (role = 'TOOL' or metadata::text like '%agent%' or metadata::text like '%skill%'))", Boolean.class, sessionId);
        String mode = agent ? "AGENT" : "CHAT";
        jdbc.update("update conversation_session set mode = ? where id = ? and mode is null", mode, sessionId);
        return mode;
    }
    private String normalizeMode(String value) {
        String mode = value == null ? "CHAT" : value.trim().toUpperCase(java.util.Locale.ROOT);
        if (!mode.equals("CHAT") && !mode.equals("AGENT") && !mode.equals("CREW")) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "mode must be CHAT, AGENT, or CREW");
        return mode;
    }
    private UUID ownerProject(UUID userId, UUID sessionId) { return jdbc.query("select s.project_id from conversation_session s join novel_project_member m on m.project_id = s.project_id and m.user_id = ? where s.id = ?", (rs, row) -> rs.getObject(1, UUID.class), userId, sessionId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Session not found")); }
}
