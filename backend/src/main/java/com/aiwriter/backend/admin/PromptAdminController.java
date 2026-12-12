package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/prompts")
public class PromptAdminController {
    private static final String PROMPT_SELECT = """
            select d.id, d.prompt_key, d.title, d.description, d.builtin, d.enabled,
                   d.archived_at::text as archived_at, d.created_at::text as created_at,
                   d.updated_at::text as updated_at, coalesce(v.version, 0) as version,
                   (select count(*) from project_prompt pp where pp.prompt_id = d.id) as project_count
              from prompt_definition d
              left join lateral (select version from prompt_version where prompt_id = d.id order by version desc limit 1) v on true
            """;

    private final JdbcTemplate jdbc;
    private final AuditService audit;

    public PromptAdminController(JdbcTemplate jdbc, AuditService audit) {
        this.jdbc = jdbc;
        this.audit = audit;
    }

    public record PromptCreateRequest(
            @NotBlank @Pattern(regexp = "^[a-z][a-z0-9_]{1,99}$") String promptKey,
            @NotBlank @Size(max = 180) String title,
            @NotBlank @Size(max = 500) String description,
            @NotBlank @Size(max = 100000) String content) { }
    public record PromptUpdateRequest(
            @NotBlank @Size(max = 180) String title,
            @NotBlank @Size(max = 500) String description,
            @NotBlank @Size(max = 100000) String content) { }
    public record StatusRequest(@NotBlank @Pattern(regexp = "PUBLISHED|DRAFT") String status) { }
    public record ProjectEnabledRequest(@NotNull Boolean enabled) { }
    public record PromptListItem(UUID id, String promptKey, String title, String description, boolean builtin,
                                 boolean enabled, String archivedAt, int version, int projectCount,
                                 String createdAt, String updatedAt) { }
    public record PromptVersion(int version, String content, String createdAt) { }
    public record PromptDetail(UUID id, String promptKey, String title, String description, boolean builtin,
                               boolean enabled, String archivedAt, int version, String content,
                               List<PromptVersion> versions, int projectCount, String createdAt, String updatedAt) { }
    public record PromptPage(List<PromptListItem> items, long total, int page, int pageSize) { }
    public record PromptProject(UUID id, String title, boolean enabled, boolean overridden) { }

    @GetMapping
    public PromptPage list(@RequestAttribute UUID userId,
                           @RequestParam(defaultValue = "") String q,
                           @RequestParam(defaultValue = "all") String status,
                           @RequestParam(defaultValue = "1") int page,
                           @RequestParam(defaultValue = "20") int pageSize,
                           @RequestParam(defaultValue = "updatedAt") String sortBy,
                           @RequestParam(defaultValue = "desc") String sortDir) {
        requireAdmin(userId);
        String normalizedStatus = status.toLowerCase(Locale.ROOT);
        if (!List.of("all", "published", "draft", "archived").contains(normalizedStatus)) {
            throw ApiException.badRequest("INVALID_PROMPT_FILTER", "Prompt status filter is invalid");
        }
        Map<String, String> sortColumns = Map.of(
                "title", "d.title", "promptKey", "d.prompt_key", "version", "version",
                "createdAt", "d.created_at", "updatedAt", "d.updated_at");
        String orderColumn = sortColumns.get(sortBy);
        if (orderColumn == null) throw ApiException.badRequest("INVALID_PROMPT_SORT", "Prompt sort field is invalid");
        String direction = sortDir.equalsIgnoreCase("asc") ? "ASC" : sortDir.equalsIgnoreCase("desc") ? "DESC" : null;
        if (direction == null) throw ApiException.badRequest("INVALID_PROMPT_SORT", "Prompt sort direction is invalid");
        int safePageSize = Math.max(1, Math.min(100, pageSize));
        String statusClause = switch (normalizedStatus) {
            case "published" -> " and d.archived_at is null and d.enabled = true";
            case "draft" -> " and d.archived_at is null and d.enabled = false";
            case "archived" -> " and d.archived_at is not null";
            default -> "";
        };
        String search = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        String where = " where (lower(d.prompt_key) like ? or lower(d.title) like ? or lower(d.description) like ?)" + statusClause;
        long total = jdbc.queryForObject("select count(*) from prompt_definition d" + where, Long.class, search, search, search);
        int totalPages = Math.max(1, (int) Math.ceil((double) total / safePageSize));
        int safePage = Math.max(1, Math.min(Math.max(1, page), totalPages));
        List<PromptListItem> items = jdbc.query(PROMPT_SELECT + where + " order by " + orderColumn + " " + direction + ", d.id limit ? offset ?",
                (rs, row) -> mapListItem(rs), search, search, search, safePageSize, (long) (safePage - 1) * safePageSize);
        return new PromptPage(items, total, safePage, safePageSize);
    }

    @GetMapping("/{promptId}")
    public PromptDetail detail(@RequestAttribute UUID userId, @PathVariable UUID promptId) {
        requireAdmin(userId);
        return getDetail(promptId);
    }

    @PostMapping
    @Transactional
    public PromptDetail create(@RequestAttribute UUID userId, @Valid @RequestBody PromptCreateRequest request) {
        requireAdmin(userId);
        UUID id = UUID.randomUUID();
        String key = request.promptKey().trim();
        try {
            jdbc.update("insert into prompt_definition(id, prompt_key, title, description, builtin, enabled) values (?, ?, ?, ?, false, false)",
                    id, key, request.title().trim(), request.description().trim());
        } catch (org.springframework.dao.DuplicateKeyException exception) {
            throw ApiException.conflict("PROMPT_KEY_EXISTS", "Prompt key already exists");
        }
        jdbc.update("insert into prompt_version(prompt_id, version, content) values (?, 1, ?)", id, request.content().trim());
        audit.record("ADMIN_PROMPT_CREATE", userId, null, id, Map.of("promptKey", key, "version", 1));
        return getDetail(id);
    }

    @PutMapping("/{promptId}")
    @Transactional
    public PromptDetail update(@RequestAttribute UUID userId, @PathVariable UUID promptId,
                               @Valid @RequestBody PromptUpdateRequest request) {
        requireAdmin(userId);
        PromptDetail current = getDetailForUpdate(promptId);
        if (current.archivedAt() != null) throw ApiException.conflict("PROMPT_ARCHIVED", "Restore this prompt before editing it");
        boolean contentChanged = !current.content().equals(request.content().trim());
        int nextVersion = current.version() + (contentChanged ? 1 : 0);
        jdbc.update("update prompt_definition set title = ?, description = ?, updated_at = now() where id = ?",
                request.title().trim(), request.description().trim(), promptId);
        if (contentChanged) jdbc.update("insert into prompt_version(prompt_id, version, content) values (?, ?, ?)",
                promptId, nextVersion, request.content().trim());
        audit.record("ADMIN_PROMPT_UPDATE", userId, null, promptId,
                Map.of("version", nextVersion, "newVersion", contentChanged));
        return getDetail(promptId);
    }

    @PatchMapping("/{promptId}/status")
    @Transactional
    public PromptDetail setStatus(@RequestAttribute UUID userId, @PathVariable UUID promptId,
                                  @Valid @RequestBody StatusRequest request) {
        requireAdmin(userId);
        PromptDetail current = getDetailForUpdate(promptId);
        if (current.archivedAt() != null) throw ApiException.conflict("PROMPT_ARCHIVED", "Restore this prompt before publishing it");
        boolean enabled = "PUBLISHED".equals(request.status());
        jdbc.update("update prompt_definition set enabled = ?, updated_at = now() where id = ?", enabled, promptId);
        audit.record(enabled ? "ADMIN_PROMPT_PUBLISH" : "ADMIN_PROMPT_DISABLE", userId, null, promptId,
                Map.of("promptKey", current.promptKey(), "version", current.version()));
        return getDetail(promptId);
    }

    @PostMapping("/{promptId}/archive")
    @Transactional
    public PromptDetail archive(@RequestAttribute UUID userId, @PathVariable UUID promptId) {
        requireAdmin(userId);
        PromptDetail current = getDetailForUpdate(promptId);
        if (current.archivedAt() != null) return current;
        jdbc.update("update prompt_definition set enabled = false, archived_at = now(), updated_at = now() where id = ?", promptId);
        audit.record("ADMIN_PROMPT_ARCHIVE", userId, null, promptId, Map.of("promptKey", current.promptKey()));
        return getDetail(promptId);
    }

    @PostMapping("/{promptId}/restore")
    @Transactional
    public PromptDetail restore(@RequestAttribute UUID userId, @PathVariable UUID promptId) {
        requireAdmin(userId);
        PromptDetail current = getDetailForUpdate(promptId);
        if (current.archivedAt() == null) return current;
        jdbc.update("update prompt_definition set archived_at = null, enabled = false, updated_at = now() where id = ?", promptId);
        audit.record("ADMIN_PROMPT_RESTORE", userId, null, promptId, Map.of("promptKey", current.promptKey()));
        return getDetail(promptId);
    }

    @GetMapping("/{promptId}/projects")
    public List<PromptProject> projects(@RequestAttribute UUID userId, @PathVariable UUID promptId) {
        requireAdmin(userId);
        PromptDetail prompt = getDetail(promptId);
        return jdbc.query("""
                select p.id, p.title,
                       (d.enabled and d.archived_at is null and coalesce(pp.enabled, true)) as enabled,
                       pp.project_id is not null as overridden
                  from novel_project p
                  left join project_prompt pp on pp.project_id = p.id and pp.prompt_id = ?
                  join prompt_definition d on d.id = ?
                 where p.deleted_at is null
                 order by p.title, p.id
                """, (rs, row) -> new PromptProject(rs.getObject("id", UUID.class), rs.getString("title"),
                rs.getBoolean("enabled"), rs.getBoolean("overridden")), promptId, promptId);
    }

    @PutMapping("/{promptId}/projects/{projectId}")
    @Transactional
    public PromptProject setProjectEnabled(@RequestAttribute UUID userId, @PathVariable UUID promptId,
                                           @PathVariable UUID projectId, @Valid @RequestBody ProjectEnabledRequest request) {
        requireAdmin(userId);
        PromptDetail prompt = getDetailForUpdate(promptId);
        if (prompt.archivedAt() != null) throw ApiException.conflict("PROMPT_ARCHIVED", "Restore this prompt before changing project availability");
        String projectTitle = jdbc.query("select title from novel_project where id = ? and deleted_at is null",
                (rs, row) -> rs.getString(1), projectId).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        jdbc.update("""
                insert into project_prompt(project_id, prompt_id, enabled) values (?, ?, ?)
                on conflict(project_id, prompt_id) do update set enabled = excluded.enabled
                """, projectId, promptId, request.enabled());
        audit.record("ADMIN_PROMPT_PROJECT_ACCESS", userId, projectId, promptId,
                Map.of("promptKey", prompt.promptKey(), "enabled", request.enabled()));
        return new PromptProject(projectId, projectTitle, prompt.enabled() && request.enabled(), true);
    }

    @DeleteMapping("/{promptId}/projects/{projectId}")
    @Transactional
    public void clearProjectEnabled(@RequestAttribute UUID userId, @PathVariable UUID promptId, @PathVariable UUID projectId) {
        requireAdmin(userId);
        PromptDetail prompt = getDetailForUpdate(promptId);
        if (prompt.archivedAt() != null) throw ApiException.conflict("PROMPT_ARCHIVED", "Restore this prompt before changing project access");
        int deleted = jdbc.update("delete from project_prompt where prompt_id = ? and project_id = ?", promptId, projectId);
        if (deleted > 0) audit.record("ADMIN_PROMPT_PROJECT_ACCESS_RESET", userId, projectId, promptId, Map.of("promptKey", prompt.promptKey()));
    }

    private PromptListItem mapListItem(ResultSet rs) throws SQLException {
        return new PromptListItem(rs.getObject("id", UUID.class), rs.getString("prompt_key"), rs.getString("title"),
                rs.getString("description"), rs.getBoolean("builtin"), rs.getBoolean("enabled"),
                rs.getString("archived_at"), rs.getInt("version"), rs.getInt("project_count"),
                rs.getString("created_at"), rs.getString("updated_at"));
    }

    private PromptDetail getDetail(UUID promptId) {
        PromptListItem item = jdbc.query(PROMPT_SELECT + " where d.id = ?", (rs, row) -> mapListItem(rs), promptId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Prompt not found"));
        List<PromptVersion> versions = jdbc.query("select version, content, created_at::text as created_at from prompt_version where prompt_id = ? order by version desc",
                (rs, row) -> new PromptVersion(rs.getInt("version"), rs.getString("content"), rs.getString("created_at")), promptId);
        String content = versions.isEmpty() ? "" : versions.getFirst().content();
        return new PromptDetail(item.id(), item.promptKey(), item.title(), item.description(), item.builtin(), item.enabled(),
                item.archivedAt(), item.version(), content, versions, item.projectCount(), item.createdAt(), item.updatedAt());
    }

    private PromptDetail getDetailForUpdate(UUID promptId) {
        jdbc.query("select id from prompt_definition where id = ? for update", (rs, row) -> rs.getObject(1, UUID.class), promptId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Prompt not found"));
        return getDetail(promptId);
    }

    private void requireAdmin(UUID userId) {
        String role = jdbc.query("select role from app_user where id = ?", (rs, row) -> rs.getString(1), userId)
                .stream().findFirst().orElseThrow(ApiException::forbidden);
        if (!"ADMIN".equals(role)) throw ApiException.forbidden();
    }
}
