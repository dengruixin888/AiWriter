package com.aiwriter.backend.vfs.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.aiwriter.backend.vfs.domain.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class JdbcNovelFileService implements NovelFileService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    private final ProjectAuthorizationService authorization;
    private final AuditService audit;

    public JdbcNovelFileService(JdbcTemplate jdbc, ObjectMapper objectMapper, ProjectAuthorizationService authorization, AuditService audit) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
        this.authorization = authorization;
        this.audit = audit;
    }

    @Override
    public List<FileTreeNode> getTree(UUID userId, UUID projectId, String directory) {
        authorization.requireView(userId, projectId);
        String prefix = directory == null || directory.isBlank() ? "" : ProjectPath.normalize(directory);
        if (!prefix.isBlank()) prefix += "/";
        List<TreeRow> rows = jdbc.query("""
                select id, path, name, node_type, revision, summary, word_count
                  from novel_file_node
                 where project_id = ? and deleted_at is null and starts_with(path, ?)
                 order by path collate "C"
                """, (rs, row) -> new TreeRow(rs.getObject("id", UUID.class), rs.getString("path"),
                rs.getString("name"), rs.getString("node_type"), rs.getLong("revision"),
                rs.getString("summary"), rs.getInt("word_count")), projectId, prefix);
        Map<String, MutableTree> nodes = new LinkedHashMap<>();
        for (TreeRow row : rows) nodes.put(row.path(), new MutableTree(row));
        Deque<FileTreeNode> result = new ArrayDeque<>();
        // Build children first. toResponse takes an immutable copy of each child list.
        for (TreeRow row : rows.reversed()) {
            String parentPath = row.path().contains("/") ? row.path().substring(0, row.path().lastIndexOf('/')) : "";
            MutableTree parent = nodes.get(parentPath);
            FileTreeNode node = nodes.get(row.path()).toResponse();
            if (parent != null) parent.children.addFirst(node); else result.addFirst(node);
        }
        return List.copyOf(result);
    }

    @Override
    public List<FileContentResponse> readFiles(UUID userId, UUID projectId, List<String> paths) {
        authorization.requireView(userId, projectId);
        return paths.stream().map(ProjectPath::normalize).map(path -> jdbc.query("""
                select id, path, content, revision, summary, word_count
                  from novel_file_node where project_id = ? and path = ? and node_type = 'FILE' and deleted_at is null
                """, (rs, row) -> new FileContentResponse(rs.getObject("id", UUID.class), rs.getString("path"),
                rs.getString("content"), rs.getLong("revision"), rs.getString("summary"), rs.getInt("word_count")), projectId, path)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("File not found: " + path))).toList();
    }

    @Override
    @Transactional
    public FileMutationResult createOrOverwrite(UUID userId, UUID projectId, FileCommands.WriteCommand command) {
        authorization.requireEdit(userId, projectId);
        lockProject(projectId);
        String path = ProjectPath.normalize(command.path());
        validateContent(command.content());
        List<FileRow> existing = findFile(projectId, path, true);
        if (existing.isEmpty()) return insertFile(userId, projectId, path, command.content());
        FileRow old = existing.getFirst();
        checkRevision(old.revision(), command.expectedRevision());
        if (old.deletedAt() != null) return restoreFile(userId, projectId, old, command.content(), "OVERWRITE");
        return updateFile(userId, projectId, old, command.content(), "OVERWRITE", null, null);
    }

    @Override
    @Transactional
    public FileMutationResult patch(UUID userId, UUID projectId, FileCommands.PatchCommand command) {
        authorization.requireEdit(userId, projectId);
        lockProject(projectId);
        String path = ProjectPath.normalize(command.path());
        FileRow old = findFile(projectId, path, false).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("File not found: " + path));
        checkRevision(old.revision(), command.expectedRevision());
        int first = old.content().indexOf(command.searchBlock());
        if (first < 0) throw ApiException.conflict("PATCH_NOT_FOUND", "searchBlock was not found");
        if (first != old.content().lastIndexOf(command.searchBlock())) {
            throw ApiException.conflict("PATCH_NOT_UNIQUE", "searchBlock matched multiple locations");
        }
        String content = old.content().substring(0, first) + command.replaceBlock()
                + old.content().substring(first + command.searchBlock().length());
        return updateFile(userId, projectId, old, content, "PATCH", command.searchBlock(), command.replaceBlock());
    }

    @Override
    @Transactional
    public FileMutationResult softDelete(UUID userId, UUID projectId, FileCommands.DeleteCommand command) {
        authorization.requireEdit(userId, projectId);
        lockProject(projectId);
        String path = ProjectPath.normalize(command.path());
        FileRow old = findFile(projectId, path, false).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("File not found: " + path));
        checkRevision(old.revision(), command.expectedRevision());
        long next = old.revision() + 1;
        int updated = jdbc.update("update novel_file_node set deleted_at = now(), revision = ?, updated_by = ?, updated_at = now() where id = ? and revision = ? and deleted_at is null",
                next, userId, old.id(), old.revision());
        if (updated != 1) throw ApiException.conflict("REVISION_CONFLICT", "File changed by another writer");
        UUID historyId = insertHistory(projectId, old, "DELETE", next, old.content(), null, null, null, userId);
        Long changeId = insertChange(projectId, old.id(), next, "FILE_DELETED", userId);
        audit.record("FILE_DELETE", userId, projectId, old.id(), Map.of("path", path, "revision", next));
        return new FileMutationResult(changeId, old.id(), path, next, "DELETE", historyId, "file moved to recycle bin");
    }

    @Override
    @Transactional
    public FileMutationResult rollback(UUID userId, UUID projectId, FileCommands.RollbackCommand command) {
        authorization.requireEdit(userId, projectId);
        lockProject(projectId);
        HistoryRow history = jdbc.query("select id, file_id, operation, revision_after, content_before from novel_file_history where id = ? and project_id = ?",
                (rs, row) -> new HistoryRow(rs.getObject("id", UUID.class), rs.getObject("file_id", UUID.class), rs.getString("operation"),
                        rs.getLong("revision_after"), rs.getString("content_before")), command.historyId(), projectId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("History not found"));
        FileRow old = findById(projectId, history.fileId()).orElseThrow(() -> ApiException.notFound("File not found"));
        checkRevision(old.revision(), command.expectedRevision());
        FileMutationResult result;
        if ("CREATE".equals(history.operation()) && history.contentBefore() == null) {
            long next = old.revision() + 1;
            int updated = jdbc.update("update novel_file_node set deleted_at = now(), revision = ?, updated_by = ?, updated_at = now() where id = ? and revision = ? and deleted_at is null", next, userId, old.id(), old.revision());
            if (updated != 1) throw ApiException.conflict("REVISION_CONFLICT", "File changed by another writer");
            UUID historyId = insertHistory(projectId, old, "RESTORE", next, old.content(), null, null, null, userId);
            Long changeId = insertChange(projectId, old.id(), next, "FILE_RESTORE", userId);
            result = new FileMutationResult(changeId, old.id(), old.path(), next, "RESTORE", historyId, "file creation rolled back");
        } else {
            result = old.deletedAt() == null ? updateFile(userId, projectId, old, history.contentBefore(), "RESTORE", null, null) : restoreFile(userId, projectId, old, history.contentBefore(), "RESTORE");
        }
        audit.record("FILE_ROLLBACK", userId, projectId, old.id(), Map.of("historyId", command.historyId(), "revision", result.revision()));
        return result;
    }

    private FileMutationResult insertFile(UUID userId, UUID projectId, String path, String content) {
        String name = path.substring(path.lastIndexOf('/') + 1);
        String parentPath = path.contains("/") ? path.substring(0, path.lastIndexOf('/')) : null;
        UUID parentId = parentPath == null ? null : findDirectory(projectId, parentPath).orElseGet(() -> insertDirectory(userId, projectId, parentPath));
        UUID id = UUID.randomUUID();
        jdbc.update("insert into novel_file_node(id, project_id, parent_id, path, name, node_type, content, summary, word_count, created_by, updated_by) values (?, ?, ?, ?, ?, 'FILE', ?, ?, ?, ?, ?)",
                id, projectId, parentId, path, name, content, summarize(content), countWords(content), userId, userId);
        FileRow created = findById(projectId, id).orElseThrow();
        UUID historyId = insertHistory(projectId, created, "CREATE", 1, null, content, null, null, userId);
        Long changeId = insertChange(projectId, id, 1, "FILE_CREATED", userId);
        audit.record("FILE_CREATE", userId, projectId, id, Map.of("path", path, "revision", 1));
        return new FileMutationResult(changeId, id, path, 1, "CREATE", historyId, "file created");
    }

    private UUID insertDirectory(UUID userId, UUID projectId, String path) {
        String name = path.substring(path.lastIndexOf('/') + 1);
        String parentPath = path.contains("/") ? path.substring(0, path.lastIndexOf('/')) : null;
        UUID parentId = parentPath == null ? null : findDirectory(projectId, parentPath).orElseGet(() -> insertDirectory(userId, projectId, parentPath));
        UUID id = UUID.randomUUID();
        jdbc.update("insert into novel_file_node(id, project_id, parent_id, path, name, node_type, content, created_by, updated_by) values (?, ?, ?, ?, ?, 'DIRECTORY', null, ?, ?)",
                id, projectId, parentId, path, name, userId, userId);
        return id;
    }

    private FileMutationResult updateFile(UUID userId, UUID projectId, FileRow old, String content, String operation, String search, String replace) {
        validateContent(content);
        long next = old.revision() + 1;
        int updated = jdbc.update("update novel_file_node set content = ?, summary = ?, word_count = ?, revision = ?, updated_by = ?, updated_at = now() where id = ? and revision = ? and deleted_at is null",
                content, summarize(content), countWords(content), next, userId, old.id(), old.revision());
        if (updated != 1) throw ApiException.conflict("REVISION_CONFLICT", "File changed by another writer");
        UUID historyId = insertHistory(projectId, old, operation, next, old.content(), content, search, replace, userId);
        Long changeId = insertChange(projectId, old.id(), next, "FILE_" + operation, userId);
        audit.record("FILE_" + operation, userId, projectId, old.id(), Map.of("path", old.path(), "revision", next));
        return new FileMutationResult(changeId, old.id(), old.path(), next, operation, historyId, operation.equals("PATCH") ? "search/replace applied" : "file overwritten");
    }

    private FileMutationResult restoreFile(UUID userId, UUID projectId, FileRow old, String content, String operation) {
        validateContent(content);
        long next = old.revision() + 1;
        int updated = jdbc.update("update novel_file_node set content = ?, summary = ?, word_count = ?, revision = ?, deleted_at = null, updated_by = ?, updated_at = now() where id = ? and revision = ? and deleted_at is not null",
                content, summarize(content), countWords(content), next, userId, old.id(), old.revision());
        if (updated != 1) throw ApiException.conflict("REVISION_CONFLICT", "File changed by another writer");
        UUID historyId = insertHistory(projectId, old, operation.equals("RESTORE") ? "RESTORE" : "OVERWRITE", next, old.content(), content, null, null, userId);
        Long changeId = insertChange(projectId, old.id(), next, "FILE_" + operation, userId);
        audit.record("FILE_" + operation, userId, projectId, old.id(), Map.of("path", old.path(), "revision", next));
        return new FileMutationResult(changeId, old.id(), old.path(), next, operation, historyId, "file restored");
    }

    private UUID insertHistory(UUID projectId, FileRow old, String operation, long next, String before, String after,
                               String search, String replace, UUID actor) {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into novel_file_history(id, project_id, file_id, operation, revision_before, revision_after, content_before, content_after, search_block, replace_block, diff_summary, actor_id) values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?)",
                id, projectId, old.id(), operation, old.revision(), next, before, after, search, replace,
                json(Map.of("beforeWords", countWords(before), "afterWords", countWords(after))), actor);
        return id;
    }

    // Take the project cursor lock before touching file rows, including on direct VFS edits.
    private void lockProject(UUID projectId) {
        jdbc.update("insert into project_sync_state(project_id) values (?) on conflict do nothing", projectId);
        jdbc.queryForObject("select server_revision from project_sync_state where project_id=? for update", Long.class, projectId);
    }

    private Long insertChange(UUID projectId, UUID entityId, long revision, String type, UUID actor) {
        jdbc.update("""
                with cursor as (
                    update project_sync_state set server_revision=server_revision+1, updated_at=now()
                    where project_id=? returning server_revision
                )
                insert into project_sync_change(id,project_id,file_path,operation,content,content_hash,base_revision,server_revision,device_id,created_by)
                select gen_random_uuid(),f.project_id,f.path,case when f.deleted_at is null then 'UPSERT' else 'DELETE' end,
                    case when f.deleted_at is null then f.content end,
                    case when f.deleted_at is null then encode(sha256(convert_to(f.content,'UTF8')),'hex') end,
                    cursor.server_revision-1,cursor.server_revision,'vfs',? from novel_file_node f cross join cursor where f.id=?
                """, projectId, actor, entityId);
        return jdbc.queryForObject("insert into project_change_log(project_id, change_type, entity_id, revision, payload, actor_id) values (?, ?, ?, ?, '{}'::jsonb, ?) returning id",
                Long.class, projectId, type, entityId, revision, actor);
    }

    private List<FileRow> findFile(UUID projectId, String path, boolean includeDeleted) {
        return jdbc.query("select id, path, content, revision, deleted_at from novel_file_node where project_id = ? and path = ? and node_type = 'FILE' " + (includeDeleted ? "" : "and deleted_at is null"),
                (rs, row) -> new FileRow(rs.getObject("id", UUID.class), rs.getString("path"), rs.getString("content"), rs.getLong("revision"), rs.getObject("deleted_at", OffsetDateTime.class)), projectId, path);
    }

    private Optional<FileRow> findById(UUID projectId, UUID id) { return jdbc.query("select id, path, content, revision, deleted_at from novel_file_node where project_id = ? and id = ?", (rs, row) -> new FileRow(rs.getObject("id", UUID.class), rs.getString("path"), rs.getString("content"), rs.getLong("revision"), rs.getObject("deleted_at", OffsetDateTime.class)), projectId, id).stream().findFirst(); }
    private Optional<UUID> findDirectory(UUID projectId, String path) { return jdbc.query("select id from novel_file_node where project_id = ? and path = ? and node_type = 'DIRECTORY' and deleted_at is null", (rs, row) -> rs.getObject(1, UUID.class), projectId, path).stream().findFirst(); }
    private void checkRevision(long current, Long expected) { if (expected != null && current != expected) throw ApiException.conflict("REVISION_CONFLICT", "Expected revision " + expected + " but current revision is " + current); }
    private void validateContent(String content) { if (content == null || content.length() > 2_000_000) throw ApiException.badRequest("CONTENT_TOO_LARGE", "File content must be at most 2 MB"); }
    private int countWords(String text) { return text == null ? 0 : text.codePoints().filter(cp -> !Character.isWhitespace(cp)).toArray().length; }
    private String summarize(String text) { if (text == null) return null; return text.replaceAll("\\s+", " ").trim().substring(0, Math.min(500, text.replaceAll("\\s+", " ").trim().length())); }
    private String json(Object value) { try { return objectMapper.writeValueAsString(value); } catch (JsonProcessingException e) { throw new IllegalStateException(e); } }
    private record FileRow(UUID id, String path, String content, long revision, OffsetDateTime deletedAt) { }
    private record HistoryRow(UUID id, UUID fileId, String operation, long revisionAfter, String contentBefore) { }
    private record TreeRow(UUID id, String path, String name, String nodeType, long revision, String summary, int wordCount) { }
    private static final class MutableTree {
        private final TreeRow row; private final Deque<FileTreeNode> children = new ArrayDeque<>();
        private MutableTree(TreeRow row) { this.row = row; }
        private FileTreeNode toResponse() { return new FileTreeNode(row.id(), row.path(), row.name(), row.nodeType(), row.revision(), row.summary(), row.wordCount(), List.copyOf(children)); }
    }
}
