package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class AgentSnapshotService {
    private static final int MAX_CIPHERTEXT_CHARS = 2_100_000;
    private final JdbcTemplate jdbc;
    private final ProjectAuthorizationService authorization;

    public record SnapshotRequest(String deviceId, long expectedRevision, String ciphertext) { }

    public AgentSnapshotService(JdbcTemplate jdbc, ProjectAuthorizationService authorization) {
        this.jdbc = jdbc;
        this.authorization = authorization;
    }

    @Transactional
    public Map<String, Object> put(UUID userId, UUID projectId, UUID runId, String deviceId, long expectedRevision, String ciphertext) {
        authorization.requireEdit(userId, projectId);
        String owner = deviceId == null ? "" : deviceId.trim();
        if (runId == null || owner.isBlank() || owner.length() > 160) throw ApiException.badRequest("INVALID_AGENT_SNAPSHOT", "runId and deviceId are required");
        if (ciphertext == null || ciphertext.isBlank() || ciphertext.length() > MAX_CIPHERTEXT_CHARS) throw ApiException.badRequest("INVALID_AGENT_SNAPSHOT", "Encrypted snapshot size is invalid");
        if (expectedRevision < 0) throw ApiException.badRequest("INVALID_AGENT_SNAPSHOT_REVISION", "Snapshot revision is invalid");

        List<UUID> lease = jdbc.query("select id from agent_run where id = ? and project_id = ? and status = 'RUNNING' and lease_user_id = ? and lease_owner = ? and lease_expires_at > now() for update", (rs, row) -> rs.getObject(1, UUID.class), runId, projectId, userId, owner);
        if (lease.isEmpty()) throw new ApiException("AGENT_RUN_LEASE_MISMATCH", "A current device lease is required to save this snapshot", org.springframework.http.HttpStatus.CONFLICT);
        Long currentRevision = jdbc.query("select revision from agent_run_snapshot where run_id = ? and project_id = ? for update", (rs, row) -> rs.getLong(1), runId, projectId).stream().findFirst().orElse(0L);
        if (currentRevision != expectedRevision) throw new ApiException("AGENT_SNAPSHOT_REVISION_CONFLICT", "Agent snapshot changed on another device", org.springframework.http.HttpStatus.CONFLICT);
        long nextRevision = currentRevision + 1;
        if (currentRevision == 0) jdbc.update("insert into agent_run_snapshot(run_id, project_id, owner_user_id, revision, ciphertext) values (?, ?, ?, ?, ?)", runId, projectId, userId, nextRevision, ciphertext);
        else jdbc.update("update agent_run_snapshot set revision = ?, ciphertext = ?, updated_at = now() where run_id = ? and project_id = ? and owner_user_id = ?", nextRevision, ciphertext, runId, projectId, userId);
        return Map.of("runId", runId, "revision", nextRevision);
    }

    public Map<String, Object> get(UUID userId, UUID projectId, UUID runId) {
        authorization.requireView(userId, projectId);
        List<Map<String, Object>> rows = jdbc.queryForList("select run_id, revision, ciphertext, updated_at from agent_run_snapshot where run_id = ? and project_id = ? and owner_user_id = ?", runId, projectId, userId);
        if (rows.isEmpty()) throw ApiException.notFound("Encrypted Agent snapshot not found");
        return rows.get(0);
    }

    @Transactional
    public void delete(UUID userId, UUID projectId, UUID runId) {
        authorization.requireEdit(userId, projectId);
        int deleted = jdbc.update("delete from agent_run_snapshot where run_id = ? and project_id = ? and owner_user_id = ?", runId, projectId, userId);
        if (deleted == 0) throw ApiException.notFound("Encrypted Agent snapshot not found");
    }
}
