package com.aiwriter.backend.sync.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.vfs.domain.FileCommands;
import com.aiwriter.backend.vfs.service.NovelFileService;
import com.aiwriter.backend.vfs.service.ProjectPath;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.ai.provider.SecretCryptoService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;

@Service
public class SyncService {
    private final NovelFileService files;
    private final JdbcTemplate jdbc; private final ObjectMapper mapper; private final ProjectAuthorizationService authorization; private final AuditService audit; private final SecretCryptoService crypto;
    public SyncService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectAuthorizationService authorization, AuditService audit, SecretCryptoService crypto, NovelFileService files) { this.files = files; this.jdbc = jdbc; this.mapper = mapper; this.authorization = authorization; this.audit = audit; this.crypto = crypto; }

    public PullResponse pull(UUID userId, UUID projectId, long afterRevision) {
        authorization.requireView(userId, projectId);
        long current = currentRevision(projectId);
        List<SyncChange> changes = jdbc.query("""
                select id, file_path, operation, content, content_hash, base_revision, server_revision, device_id, created_at
                  from project_sync_change
                 where project_id = ? and server_revision > ? and server_revision <= ?
                 order by server_revision
                """, (rs, row) -> new SyncChange(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3),
                rs.getString(4), rs.getString(5), rs.getLong(6), rs.getLong(7), rs.getString(8), rs.getObject(9)),
                projectId, afterRevision, current);
        return new PullResponse(current, changes);
    }

    public SyncStatus status(UUID userId, UUID projectId, long afterRevision) {
        authorization.requireView(userId, projectId);
        long current = currentRevision(projectId);
        long pending = jdbc.queryForObject("select count(*) from project_sync_change where project_id = ? and server_revision > ? and server_revision <= ?",
                Long.class, projectId, afterRevision, current);
        return new SyncStatus(current, pending);
    }

    @Transactional
    public PushResponse push(UUID userId, UUID projectId, PushRequest request) {
        authorization.requireEdit(userId, projectId);
        if (request == null || request.deviceId() == null || request.deviceId().isBlank() || request.deviceId().length() > 180) {
            throw ApiException.badRequest("INVALID_DEVICE", "deviceId must contain 1 to 180 characters");
        }
        if (request.changes() != null && request.changes().size() > 100) throw ApiException.badRequest("SYNC_BATCH_TOO_LARGE", "At most 100 changes per request");
        long current = currentRevisionForUpdate(projectId);
        long batchBase = current;
        Set<String> touched = new HashSet<>();
        List<SyncChange> accepted = new ArrayList<>(); List<SyncConflict> conflicts = new ArrayList<>();
        for (PushChange change : request.changes() == null ? List.<PushChange>of() : request.changes()) {
            if (change == null || change.operation() == null) throw ApiException.badRequest("INVALID_CHANGE", "Missing change");
            if (change.clientChangeId() != null && change.clientChangeId().length() > 180) {
                throw ApiException.badRequest("INVALID_CHANGE_ID", "clientChangeId exceeds 180 characters");
            }
            String path = ProjectPath.normalize(change.path());
            if (!List.of("UPSERT", "DELETE").contains(change.operation())) throw ApiException.badRequest("INVALID_SYNC_OPERATION", "operation must be UPSERT or DELETE");
            if (change.content() != null && change.content().getBytes(StandardCharsets.UTF_8).length > 2_000_000) throw ApiException.badRequest("SYNC_FILE_TOO_LARGE", "Synced files are limited to 2 MB");
            if (change.clientChangeId() != null && !change.clientChangeId().isBlank()) {
                var previous = jdbc.query("select id, file_path, operation, content, content_hash, base_revision, server_revision, device_id, created_at from project_sync_change where project_id = ? and device_id = ? and client_change_id = ?", (rs, row) -> new SyncChange(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getLong(6), rs.getLong(7), rs.getString(8), rs.getObject(9)), projectId, request.deviceId(), change.clientChangeId());
                if (!previous.isEmpty()) {
                    SyncChange prior = previous.getFirst();
                    if (!path.equals(prior.path()) || !prior.operation().equals(change.operation()) ||
                            ("UPSERT".equals(prior.operation()) && !Objects.equals(prior.content(), Objects.requireNonNullElse(change.content(), "")))) {
                        throw ApiException.conflict("CHANGE_ID_REUSED", "Change ID already belongs to another mutation");
                    }
                    accepted.add(prior);
                    continue;
                }
            }
            if (change.baseRevision() != current && (change.baseRevision() != batchBase || touched.contains(path))) {
                conflicts.add(new SyncConflict(path, current, change.baseRevision(), latestContent(projectId, path)));
                continue;
            }
            boolean deleting = "DELETE".equals(change.operation());
            String content = deleting ? null : Objects.requireNonNullElse(change.content(), "");
            if (!deleting) {
                files.createOrOverwrite(userId, projectId, new FileCommands.WriteCommand(path, content, null));
            } else if (Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from novel_file_node where project_id=? and path=? and node_type='FILE' and deleted_at is null)", Boolean.class, projectId, path))) {
                files.softDelete(userId, projectId, new FileCommands.DeleteCommand(path, null));
            } else {
                // A deletion received before the first known copy still needs a tombstone.
                jdbc.update("update project_sync_state set server_revision=server_revision+1, updated_at=now() where project_id=?", projectId);
                jdbc.update("insert into project_sync_change(id,project_id,file_path,operation,base_revision,server_revision,device_id,created_by) values (gen_random_uuid(),?,?,'DELETE',?,?,'vfs',?)",
                        projectId, path, current, current + 1, userId);
            }
            current++;
            touched.add(path);
            String clientId = change.clientChangeId() == null || change.clientChangeId().isBlank() ? null : change.clientChangeId();
            SyncChange saved = jdbc.queryForObject("""
                    update project_sync_change set device_id=?,client_change_id=? where project_id=? and server_revision=?
                    returning id,file_path,operation,content,content_hash,base_revision,server_revision,device_id,created_at
                    """, (rs, row) -> new SyncChange(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4),
                    rs.getString(5), rs.getLong(6), rs.getLong(7), rs.getString(8), rs.getObject(9)), request.deviceId(), clientId, projectId, current);
            accepted.add(saved);
        }
        audit.record("SYNC_PUSH", userId, projectId, projectId, Map.of("deviceId", request.deviceId(), "accepted", accepted.size(), "conflicts", conflicts.size()));
        return new PushResponse(current, accepted, conflicts);
    }

    @Transactional
    public BackupManifest backup(UUID userId, UUID projectId, BackupRequest request) {
        authorization.requireEdit(userId, projectId);
        if (request == null || request.files() == null || request.files().isEmpty()) throw ApiException.badRequest("EMPTY_BACKUP", "Backup must contain files");
        if (request.files().size() > 1000) throw ApiException.badRequest("BACKUP_TOO_LARGE", "Backup contains too many files");
        long bytes = 0;
        Set<String> paths = new HashSet<>();
        for (BackupFile file : request.files()) {
            if (file == null || file.content() == null || !paths.add(ProjectPath.normalize(file.path()))) {
                throw ApiException.badRequest("INVALID_BACKUP_FILE", "Each backup entry needs a unique path and text");
            }
            bytes += file.content().getBytes(StandardCharsets.UTF_8).length;
            if (bytes > 100_000_000L) throw ApiException.badRequest("BACKUP_TOO_LARGE", "Backup is limited to 100 MB");
        }
        UUID id = UUID.randomUUID();
        String payload = json(request.files());
        String hash = sha256(payload);
        jdbc.update("insert into backup_manifest(id, project_id, user_id, device_id, content_hash, file_count, byte_count, payload, payload_ciphertext) values (?, ?, ?, ?, ?, ?, ?, '{}'::jsonb, ?)", id, projectId, userId, request.deviceId(), hash, request.files() == null ? 0 : request.files().size(), bytes, crypto.encrypt(payload));
        audit.record("BACKUP_CREATE", userId, projectId, id, Map.of("fileCount", request.files() == null ? 0 : request.files().size(), "byteCount", bytes));
        return new BackupManifest(id, projectId, hash, request.files() == null ? 0 : request.files().size(), bytes);
    }

    public BackupSnapshot latestBackup(UUID userId, UUID projectId) {
        authorization.requireView(userId, projectId);
        return jdbc.query("select id, content_hash, file_count, byte_count, payload, payload_ciphertext, created_at from backup_manifest where project_id = ? order by created_at desc limit 1", (rs, row) -> {
            String encrypted = rs.getString(6);
            String payload = encrypted == null || encrypted.isBlank() ? rs.getString(5) : crypto.decrypt(encrypted);
            return new BackupSnapshot(rs.getObject(1, UUID.class), rs.getString(2), rs.getInt(3), rs.getLong(4), payload, rs.getObject(7));
        }, projectId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Backup not found"));
    }

    private long currentRevision(UUID projectId) { return jdbc.query("select server_revision from project_sync_state where project_id = ?", (rs, row) -> rs.getLong(1), projectId).stream().findFirst().orElse(0L); }
    private long currentRevisionForUpdate(UUID projectId) {
        jdbc.update("insert into project_sync_state(project_id, server_revision) values (?, 0) on conflict(project_id) do nothing", projectId);
        return jdbc.query("select server_revision from project_sync_state where project_id = ? for update", (rs, row) -> rs.getLong(1), projectId).stream().findFirst().orElse(0L);
    }
    private String latestContent(UUID projectId, String path) {
        return jdbc.queryForObject("select (select content from novel_file_node where project_id=? and path=? and deleted_at is null)", String.class, projectId, path);
    }
    private String sha256(String value) { try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); } catch (Exception e) { throw new IllegalStateException(e); } }
    private String json(Object value) { try { return mapper.writeValueAsString(value == null ? List.of() : value); } catch (JsonProcessingException e) { throw new IllegalArgumentException(e); } }

    public record PullResponse(long serverRevision, List<SyncChange> changes) { }
    public record SyncStatus(long serverRevision, long pendingChanges) { }
    public record PushRequest(String deviceId, List<PushChange> changes) { }
    public record PushChange(String path, String operation, String content, long baseRevision, String clientChangeId) { }
    public record SyncChange(UUID id, String path, String operation, String content, String contentHash, long baseRevision, long serverRevision, String deviceId, Object createdAt) { }
    public record SyncConflict(String path, long serverRevision, long clientRevision, String serverContent) { }
    public record PushResponse(long serverRevision, List<SyncChange> accepted, List<SyncConflict> conflicts) { }
    public record BackupRequest(String deviceId, List<BackupFile> files) { }
    public record BackupFile(String path, String content, long revision) { }
    public record BackupManifest(UUID id, UUID projectId, String contentHash, int fileCount, long byteCount) { }
    public record BackupSnapshot(UUID id, String contentHash, int fileCount, long byteCount, String payload, Object createdAt) { }
}
