package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/skills")
public class SkillAdminController {
    private static final String SKILL_SELECT = """
            select d.id, d.skill_name, d.title, d.description, d.builtin, d.enabled,
                   d.archived_at::text as archived_at, d.created_at::text as created_at,
                   d.updated_at::text as updated_at,
                   d.bundle_type, d.source_path, d.module_count, d.resource_count,
                   coalesce(v.version, 0) as version,
                   (select count(*) from project_skill ps where ps.skill_id = d.id) as project_count
              from skill_definition d
              left join lateral (select version from skill_version where skill_id = d.id order by version desc limit 1) v on true
            """;

    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final SkillBundleImportService bundleImports;

    public SkillAdminController(JdbcTemplate jdbc, AuditService audit, SkillBundleImportService bundleImports) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.bundleImports = bundleImports;
    }

    public record SkillWriteRequest(
            @NotBlank @Pattern(regexp = "^[a-z][a-z0-9_]{1,99}$") String skillName,
            @NotBlank @Size(max = 180) String title,
            @NotBlank @Size(max = 500) String description,
            @NotBlank @Size(max = 100000) String instructions,
            @Pattern(regexp = "FLAT|BUNDLE") String bundleType,
            @Size(max = 1000) String sourcePath,
            @Size(max = 500) List<@Valid SkillModuleRequest> modules) { }

    public record SkillModuleRequest(
            @NotBlank @Size(max = 500) String modulePath,
            @NotBlank @Size(max = 180) String title,
            @jakarta.validation.constraints.PositiveOrZero Integer instructionChars,
            @jakarta.validation.constraints.PositiveOrZero Integer resourceCount,
            @jakarta.validation.constraints.PositiveOrZero Integer sortOrder) { }

    public record SkillBundleRequest(
            @NotBlank @Pattern(regexp = "FLAT|BUNDLE") String bundleType,
            @Size(max = 1000) String sourcePath,
            @Size(max = 500) List<@Valid SkillModuleRequest> modules) { }

    public record SkillUpdateRequest(
            @NotBlank @Size(max = 180) String title,
            @NotBlank @Size(max = 500) String description,
            @NotBlank @Size(max = 100000) String instructions,
            @Pattern(regexp = "FLAT|BUNDLE") String bundleType,
            @Size(max = 1000) String sourcePath,
            @Size(max = 500) List<@Valid SkillModuleRequest> modules) { }

    public record StatusRequest(@NotBlank @Pattern(regexp = "PUBLISHED|DRAFT") String status) { }
    public record ProjectEnabledRequest(@NotNull Boolean enabled) { }
    public record SkillListItem(UUID id, String skillName, String title, String description, boolean builtin,
                                boolean enabled, String archivedAt, int version, int projectCount,
                                String bundleType, String sourcePath, int moduleCount, int resourceCount,
                                String createdAt, String updatedAt) { }
    public record SkillVersion(int version, String instructions, String createdAt) { }
    public record SkillDetail(UUID id, String skillName, String title, String description, boolean builtin,
                              boolean enabled, String archivedAt, int version, String instructions,
                              List<SkillVersion> versions, int projectCount, String bundleType, String sourcePath,
                              int moduleCount, int resourceCount, List<SkillModule> modules, List<SkillAsset> assets,
                              String createdAt, String updatedAt) { }
    public record SkillPage(List<SkillListItem> items, long total, int page, int pageSize) { }
    public record ProjectSkill(UUID id, String title, boolean enabled, boolean overridden) { }
    public record SkillModule(UUID id, String modulePath, String title, int instructionChars,
                              int resourceCount, int sortOrder) { }
    public record SkillAsset(String relativePath, String assetType, String mimeType, long byteSize,
                             String sha256, @JsonProperty("isText") boolean isText) { }
    public record ImportConfirmRequest(@Pattern(regexp = "^[a-z][a-z0-9_]{1,99}$") String skillName) { }

    @GetMapping
    public SkillPage list(@RequestAttribute UUID userId,
                          @RequestParam(defaultValue = "") String q,
                          @RequestParam(defaultValue = "all") String status,
                          @RequestParam(defaultValue = "1") int page,
                          @RequestParam(defaultValue = "20") int pageSize,
                          @RequestParam(defaultValue = "updatedAt") String sortBy,
                          @RequestParam(defaultValue = "desc") String sortDir) {
        requireAdmin(userId);
        String normalizedStatus = status.toLowerCase(Locale.ROOT);
        if (!List.of("all", "published", "draft", "archived").contains(normalizedStatus)) {
            throw ApiException.badRequest("INVALID_SKILL_FILTER", "Skill status filter is invalid");
        }
        Map<String, String> sortColumns = Map.of(
                "title", "d.title", "skillName", "d.skill_name", "version", "version",
                "createdAt", "d.created_at", "updatedAt", "d.updated_at");
        String orderColumn = sortColumns.get(sortBy);
        if (orderColumn == null) throw ApiException.badRequest("INVALID_SKILL_SORT", "Skill sort field is invalid");
        String direction = sortDir.equalsIgnoreCase("asc") ? "ASC" : sortDir.equalsIgnoreCase("desc") ? "DESC" : null;
        if (direction == null) throw ApiException.badRequest("INVALID_SKILL_SORT", "Skill sort direction is invalid");

        int safePageSize = Math.max(1, Math.min(100, pageSize));
        String statusClause = switch (normalizedStatus) {
            case "published" -> " and d.archived_at is null and d.enabled = true";
            case "draft" -> " and d.archived_at is null and d.enabled = false";
            case "archived" -> " and d.archived_at is not null";
            default -> "";
        };
        String search = "%" + q.trim().toLowerCase(Locale.ROOT) + "%";
        String baseWhere = " where (lower(d.skill_name) like ? or lower(d.title) like ? or lower(d.description) like ?)" + statusClause;
        long total = jdbc.queryForObject("select count(*) from skill_definition d" + baseWhere,
                Long.class, search, search, search);
        int totalPages = Math.max(1, (int) Math.ceil((double) total / safePageSize));
        int safePage = Math.max(1, Math.min(Math.max(1, page), totalPages));
        String sql = SKILL_SELECT + baseWhere + " order by " + orderColumn + " " + direction + ", d.id limit ? offset ?";
        List<SkillListItem> items = jdbc.query(sql, (rs, row) -> mapListItem(rs),
                search, search, search, safePageSize, (long) (safePage - 1) * safePageSize);
        return new SkillPage(items, total, safePage, safePageSize);
    }

    @PostMapping(value = "/imports", consumes = "multipart/form-data")
    public SkillBundleImportService.Preview stageImport(@RequestAttribute UUID userId, @RequestPart("file") MultipartFile file) {
        requireAdmin(userId);
        return bundleImports.stage(userId, file);
    }

    @GetMapping("/imports/{importId}")
    public SkillBundleImportService.Preview importPreview(@RequestAttribute UUID userId, @PathVariable UUID importId) {
        requireAdmin(userId);
        return bundleImports.preview(importId, userId);
    }

    @DeleteMapping("/imports/{importId}")
    public void cancelImport(@RequestAttribute UUID userId, @PathVariable UUID importId) {
        requireAdmin(userId);
        bundleImports.cancel(importId, userId);
    }

    @GetMapping("/{skillId}/assets")
    public ResponseEntity<byte[]> downloadAsset(@RequestAttribute UUID userId, @PathVariable UUID skillId,
                                                @RequestParam("path") String path) {
        requireAdmin(userId);
        SkillBundleImportService.AssetFile asset = bundleImports.readStoredAsset(skillId, path);
        MediaType mediaType;
        try { mediaType = asset.mimeType() == null ? MediaType.APPLICATION_OCTET_STREAM : MediaType.parseMediaType(asset.mimeType()); }
        catch (IllegalArgumentException ignored) { mediaType = MediaType.APPLICATION_OCTET_STREAM; }
        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(mediaType);
        headers.setContentLength(asset.content().length);
        headers.setContentDisposition(ContentDisposition.attachment().filename(asset.relativePath(), StandardCharsets.UTF_8).build());
        return ResponseEntity.ok().headers(headers).body(asset.content());
    }

    @PostMapping("/imports/{importId}/confirm")
    @Transactional
    public SkillDetail confirmImport(@RequestAttribute UUID userId, @PathVariable UUID importId,
                                     @Valid @RequestBody ImportConfirmRequest request) {
        requireAdmin(userId);
        UUID skillId = bundleImports.confirm(importId, userId, request.skillName());
        return getDetail(skillId);
    }

    @GetMapping("/{skillId}")
    public SkillDetail detail(@RequestAttribute UUID userId, @PathVariable UUID skillId) {
        requireAdmin(userId);
        return getDetail(skillId);
    }

    @PostMapping
    @Transactional
    public SkillDetail create(@RequestAttribute UUID userId, @Valid @RequestBody SkillWriteRequest request) {
        requireAdmin(userId);
        UUID id = UUID.randomUUID();
        String bundleType = normalizeBundleType(request.bundleType());
        List<SkillModuleRequest> modules = request.modules() == null ? List.of() : request.modules();
        validateModules(bundleType, modules);
        String sourcePath = "BUNDLE".equals(bundleType) ? normalizeSourcePath(request.sourcePath()) : null;
        int resourceCount = resourceCount(modules);
        try {
            jdbc.update("""
                    insert into skill_definition(id, skill_name, title, description, builtin, enabled, bundle_type, source_path, module_count, resource_count)
                    values (?, ?, ?, ?, false, false, ?, ?, ?, ?)
                    """, id, request.skillName().trim(), request.title().trim(), request.description().trim(), bundleType,
                    sourcePath, modules.size(), resourceCount);
        } catch (org.springframework.dao.DuplicateKeyException exception) {
            throw ApiException.conflict("SKILL_NAME_EXISTS", "Skill identifier already exists");
        }
        jdbc.update("insert into skill_version(skill_id, version, instructions) values (?, 1, ?)", id, request.instructions().trim());
        replaceModules(id, modules);
        audit.record("ADMIN_SKILL_CREATE", userId, null, id, Map.of("skillName", request.skillName().trim(), "version", 1));
        return getDetail(id);
    }

    @PutMapping("/{skillId}")
    @Transactional
    public SkillDetail update(@RequestAttribute UUID userId, @PathVariable UUID skillId,
                              @Valid @RequestBody SkillUpdateRequest request) {
        requireAdmin(userId);
        SkillDetail current = getDetailForUpdate(skillId);
        if (current.archivedAt() != null) throw ApiException.conflict("SKILL_ARCHIVED", "Restore this Skill before editing it");
        boolean instructionsChanged = !current.instructions().equals(request.instructions().trim());
        int nextVersion = current.version() + (instructionsChanged ? 1 : 0);
        String bundleType = request.bundleType() == null ? current.bundleType() : normalizeBundleType(request.bundleType());
        List<SkillModuleRequest> modules = request.modules() == null ? toModuleRequests(current.modules()) : request.modules();
        validateModules(bundleType, modules);
        String sourcePath = request.sourcePath() == null ? current.sourcePath() : normalizeSourcePath(request.sourcePath());
        if ("FLAT".equals(bundleType)) sourcePath = null;
        int resourceCount = resourceCount(modules);
        jdbc.update("update skill_definition set title = ?, description = ?, updated_at = now() where id = ?",
                request.title().trim(), request.description().trim(), skillId);
        jdbc.update("update skill_definition set bundle_type = ?, source_path = ?, module_count = ?, resource_count = ?, updated_at = now() where id = ?",
                bundleType, sourcePath, modules.size(), resourceCount, skillId);
        if (instructionsChanged) {
            jdbc.update("insert into skill_version(skill_id, version, instructions) values (?, ?, ?)",
                    skillId, nextVersion, request.instructions().trim());
        }
        replaceModules(skillId, modules);
        audit.record("ADMIN_SKILL_UPDATE", userId, null, skillId,
                Map.of("version", nextVersion, "newVersion", instructionsChanged));
        return getDetail(skillId);
    }

    @PutMapping("/{skillId}/bundle")
    @Transactional
    public SkillDetail updateBundle(@RequestAttribute UUID userId, @PathVariable UUID skillId,
                                    @Valid @RequestBody SkillBundleRequest request) {
        requireAdmin(userId);
        SkillDetail current = getDetailForUpdate(skillId);
        if (current.archivedAt() != null) throw ApiException.conflict("SKILL_ARCHIVED", "Restore this Skill before editing its Bundle");

        String bundleType = request.bundleType().trim().toUpperCase(Locale.ROOT);
        List<SkillModuleRequest> modules = request.modules() == null ? List.of() : request.modules();
        validateModules(bundleType, modules);
        String sourcePath = "BUNDLE".equals(bundleType) ? normalizeSourcePath(request.sourcePath()) : null;
        int resourceCount = resourceCount(modules);

        jdbc.update("update skill_definition set bundle_type = ?, source_path = ?, module_count = ?, resource_count = ?, updated_at = now() where id = ?",
                bundleType, sourcePath, modules.size(), resourceCount, skillId);
        replaceModules(skillId, modules);
        audit.record("ADMIN_SKILL_BUNDLE_UPDATE", userId, null, skillId,
                Map.of("bundleType", bundleType, "moduleCount", modules.size(), "resourceCount", resourceCount));
        return getDetail(skillId);
    }

    @PatchMapping("/{skillId}/status")
    @Transactional
    public SkillDetail setStatus(@RequestAttribute UUID userId, @PathVariable UUID skillId,
                                 @Valid @RequestBody StatusRequest request) {
        requireAdmin(userId);
        SkillDetail current = getDetailForUpdate(skillId);
        if (current.archivedAt() != null) throw ApiException.conflict("SKILL_ARCHIVED", "Restore this Skill before publishing it");
        boolean enabled = "PUBLISHED".equals(request.status());
        jdbc.update("update skill_definition set enabled = ?, updated_at = now() where id = ?", enabled, skillId);
        audit.record(enabled ? "ADMIN_SKILL_PUBLISH" : "ADMIN_SKILL_DISABLE", userId, null, skillId,
                Map.of("skillName", current.skillName(), "version", current.version()));
        return getDetail(skillId);
    }

    @PostMapping("/{skillId}/archive")
    @Transactional
    public SkillDetail archive(@RequestAttribute UUID userId, @PathVariable UUID skillId) {
        requireAdmin(userId);
        SkillDetail current = getDetailForUpdate(skillId);
        if (current.archivedAt() != null) return current;
        jdbc.update("update skill_definition set enabled = false, archived_at = now(), updated_at = now() where id = ?", skillId);
        audit.record("ADMIN_SKILL_ARCHIVE", userId, null, skillId, Map.of("skillName", current.skillName()));
        return getDetail(skillId);
    }

    @PostMapping("/{skillId}/restore")
    @Transactional
    public SkillDetail restore(@RequestAttribute UUID userId, @PathVariable UUID skillId) {
        requireAdmin(userId);
        SkillDetail current = getDetailForUpdate(skillId);
        if (current.archivedAt() == null) return current;
        jdbc.update("update skill_definition set archived_at = null, enabled = false, updated_at = now() where id = ?", skillId);
        audit.record("ADMIN_SKILL_RESTORE", userId, null, skillId, Map.of("skillName", current.skillName()));
        return getDetail(skillId);
    }

    @GetMapping("/projects")
    public List<ProjectSkill> projects(@RequestAttribute UUID userId) {
        requireAdmin(userId);
        return jdbc.query("select id, title from novel_project where deleted_at is null order by title, id",
                (rs, row) -> new ProjectSkill(rs.getObject("id", UUID.class), rs.getString("title"), false, false));
    }

    @GetMapping("/{skillId}/projects")
    public List<ProjectSkill> skillProjects(@RequestAttribute UUID userId, @PathVariable UUID skillId) {
        requireAdmin(userId);
        getDetail(skillId);
        return jdbc.query("""
                select p.id, p.title,
                       (s.enabled and s.archived_at is null and coalesce(ps.enabled, true)) as enabled,
                       ps.project_id is not null as overridden
                  from novel_project p
                  left join project_skill ps on ps.project_id = p.id and ps.skill_id = ?
                  join skill_definition s on s.id = ?
                 where p.deleted_at is null
                 order by p.title, p.id
                """, (rs, row) -> new ProjectSkill(rs.getObject("id", UUID.class), rs.getString("title"),
                rs.getBoolean("enabled"), rs.getBoolean("overridden")), skillId, skillId);
    }

    @PutMapping("/{skillId}/projects/{projectId}")
    @Transactional
    public ProjectSkill setProjectEnabled(@RequestAttribute UUID userId, @PathVariable UUID skillId,
                                          @PathVariable UUID projectId, @Valid @RequestBody ProjectEnabledRequest request) {
        requireAdmin(userId);
        SkillDetail skill = getDetailForUpdate(skillId);
        if (skill.archivedAt() != null) throw ApiException.conflict("SKILL_ARCHIVED", "Restore this Skill before changing project access");
        String projectTitle = jdbc.query("select title from novel_project where id = ? and deleted_at is null",
                (rs, row) -> rs.getString(1), projectId).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("Project not found"));
        jdbc.update("""
                insert into project_skill(project_id, skill_id, enabled) values (?, ?, ?)
                on conflict(project_id, skill_id) do update set enabled = excluded.enabled
                """, projectId, skillId, request.enabled());
        audit.record("ADMIN_SKILL_PROJECT_ACCESS", userId, projectId, skillId,
                Map.of("skillName", skill.skillName(), "enabled", request.enabled()));
        return new ProjectSkill(projectId, projectTitle, request.enabled(), true);
    }

    @DeleteMapping("/{skillId}/projects/{projectId}")
    @Transactional
    public void clearProjectEnabled(@RequestAttribute UUID userId, @PathVariable UUID skillId, @PathVariable UUID projectId) {
        requireAdmin(userId);
        SkillDetail skill = getDetailForUpdate(skillId);
        if (skill.archivedAt() != null) throw ApiException.conflict("SKILL_ARCHIVED", "Restore this Skill before changing project access");
        int deleted = jdbc.update("delete from project_skill where skill_id = ? and project_id = ?", skillId, projectId);
        if (deleted > 0) audit.record("ADMIN_SKILL_PROJECT_ACCESS_RESET", userId, projectId, skillId, Map.of("skillName", skill.skillName()));
    }

    private SkillListItem mapListItem(ResultSet rs) throws SQLException {
        return new SkillListItem(rs.getObject("id", UUID.class), rs.getString("skill_name"), rs.getString("title"),
                rs.getString("description"), rs.getBoolean("builtin"), rs.getBoolean("enabled"),
                rs.getString("archived_at"), rs.getInt("version"), rs.getInt("project_count"),
                rs.getString("bundle_type"), rs.getString("source_path"), rs.getInt("module_count"),
                rs.getInt("resource_count"),
                rs.getString("created_at"), rs.getString("updated_at"));
    }

    private SkillDetail getDetail(UUID skillId) {
        SkillListItem item = jdbc.query(SKILL_SELECT + " where d.id = ?", (rs, row) -> mapListItem(rs), skillId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill not found"));
        List<SkillVersion> versions = jdbc.query("select version, instructions, created_at::text as created_at from skill_version where skill_id = ? order by version desc",
                (rs, row) -> new SkillVersion(rs.getInt("version"), rs.getString("instructions"), rs.getString("created_at")), skillId);
        List<SkillModule> modules = jdbc.query("""
                select id, module_path, title, instruction_chars, resource_count, sort_order
                  from skill_module where skill_id = ? order by sort_order, module_path
                """, (rs, row) -> new SkillModule(rs.getObject("id", UUID.class), rs.getString("module_path"),
                rs.getString("title"), rs.getInt("instruction_chars"), rs.getInt("resource_count"), rs.getInt("sort_order")), skillId);
        List<SkillAsset> assets = jdbc.query("""
                select a.relative_path, a.asset_type, a.mime_type, a.byte_size, a.sha256, a.is_text
                  from skill_asset a join skill_version v on v.id = a.skill_version_id
                 where a.skill_id = ? and v.version = ? order by a.relative_path
                """, (rs, row) -> new SkillAsset(rs.getString(1), rs.getString(2), rs.getString(3), rs.getLong(4), rs.getString(5), rs.getBoolean(6)), skillId, item.version());
        String instructions = versions.isEmpty() ? "" : versions.getFirst().instructions();
        return new SkillDetail(item.id(), item.skillName(), item.title(), item.description(), item.builtin(), item.enabled(),
                item.archivedAt(), item.version(), instructions, versions, item.projectCount(), item.bundleType(),
                item.sourcePath(), item.moduleCount(), item.resourceCount(), modules, assets, item.createdAt(), item.updatedAt());
    }

    private void validateModules(String bundleType, List<SkillModuleRequest> modules) {
        if (!Set.of("FLAT", "BUNDLE").contains(bundleType)) {
            throw ApiException.badRequest("INVALID_SKILL_BUNDLE", "Bundle type is invalid");
        }
        Set<String> paths = new HashSet<>();
        for (SkillModuleRequest module : modules) {
            String path = module.modulePath() == null ? "" : module.modulePath().trim();
            if (!isSafeModulePath(path)) {
                throw ApiException.badRequest("INVALID_SKILL_MODULE", "Module paths must be relative and must not contain parent traversal");
            }
            if (!paths.add(path)) {
                throw ApiException.badRequest("DUPLICATE_SKILL_MODULE", "Module paths must be unique");
            }
        }
        if ("FLAT".equals(bundleType) && !modules.isEmpty()) {
            throw ApiException.badRequest("INVALID_SKILL_BUNDLE", "Flat Skills cannot contain modules");
        }
    }

    private String normalizeBundleType(String bundleType) {
        String normalized = bundleType == null || bundleType.isBlank() ? "FLAT" : bundleType.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("FLAT", "BUNDLE").contains(normalized)) {
            throw ApiException.badRequest("INVALID_SKILL_BUNDLE", "Bundle type is invalid");
        }
        return normalized;
    }

    private String normalizeSourcePath(String sourcePath) {
        return sourcePath == null || sourcePath.isBlank() ? null : sourcePath.trim();
    }

    private int resourceCount(List<SkillModuleRequest> modules) {
        return modules.stream().mapToInt(module -> valueOrZero(module.resourceCount())).sum();
    }

    private void replaceModules(UUID skillId, List<SkillModuleRequest> modules) {
        jdbc.update("delete from skill_module where skill_id = ?", skillId);
        for (int index = 0; index < modules.size(); index++) {
            SkillModuleRequest module = modules.get(index);
            jdbc.update("""
                    insert into skill_module(skill_id, module_path, title, instruction_chars, resource_count, sort_order)
                    values (?, ?, ?, ?, ?, ?)
                    """, skillId, module.modulePath().trim(), module.title().trim(), valueOrZero(module.instructionChars()),
                    valueOrZero(module.resourceCount()), valueOrZero(module.sortOrder()) == 0 ? index : valueOrZero(module.sortOrder()));
        }
    }

    private List<SkillModuleRequest> toModuleRequests(List<SkillModule> modules) {
        return modules.stream().map(module -> new SkillModuleRequest(module.modulePath(), module.title(),
                module.instructionChars(), module.resourceCount(), module.sortOrder())).toList();
    }

    private boolean isSafeModulePath(String path) {
        if (path.isBlank() || path.startsWith("/") || path.startsWith("\\") || path.contains(":") || path.contains("\u0000")) return false;
        for (String segment : path.replace('\\', '/').split("/")) if (segment.equals("..") || segment.isBlank()) return false;
        return true;
    }

    private int valueOrZero(Integer value) { return value == null ? 0 : value; }

    private SkillDetail getDetailForUpdate(UUID skillId) {
        jdbc.query("select id from skill_definition where id = ? for update", (rs, row) -> rs.getObject(1, UUID.class), skillId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill not found"));
        return getDetail(skillId);
    }

    private void requireAdmin(UUID userId) {
        String role = jdbc.query("select role from app_user where id = ?", (rs, row) -> rs.getString(1), userId)
                .stream().findFirst().orElseThrow(ApiException::forbidden);
        if (!"ADMIN".equals(role)) throw ApiException.forbidden();
    }
}
