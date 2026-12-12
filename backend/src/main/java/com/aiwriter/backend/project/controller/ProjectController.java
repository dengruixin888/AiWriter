package com.aiwriter.backend.project.controller;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.vfs.domain.FileCommands;
import com.aiwriter.backend.vfs.service.NovelFileService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects")
public class ProjectController {
    private final JdbcTemplate jdbc; private final ProjectAuthorizationService authorization; private final AuditService audit; private final NovelFileService files; private final ObjectMapper mapper;
    public ProjectController(JdbcTemplate jdbc, ProjectAuthorizationService authorization, AuditService audit, NovelFileService files, ObjectMapper mapper) { this.jdbc = jdbc; this.authorization = authorization; this.audit = audit; this.files = files; this.mapper = mapper; }
    public record CreateProjectRequest(@NotBlank String title, String genre, String pov, Map<String, Object> styleProfile, String targetPlatform) { }

    @PostMapping
    @Transactional
    public Map<String, Object> create(@RequestAttribute UUID userId, @RequestBody CreateProjectRequest request) {
        UUID workspaceId = jdbc.query("select id from workspace where created_by = ? order by created_at limit 1", (rs, row) -> rs.getObject(1, UUID.class), userId).stream().findFirst().orElseGet(() -> {
            UUID id = UUID.randomUUID(); jdbc.update("insert into workspace(id, name, created_by) values (?, '我的工作区', ?)", id, userId); jdbc.update("insert into workspace_member(workspace_id, user_id, role) values (?, ?, 'OWNER')", id, userId); return id;
        });
        UUID projectId = UUID.randomUUID();
        jdbc.update("insert into novel_project(id, workspace_id, title, genre, pov, style_profile, target_platform, created_by) values (?, ?, ?, ?, ?, ?::jsonb, ?, ?)", projectId, workspaceId, request.title(), request.genre(), request.pov(), json(request.styleProfile()), request.targetPlatform(), userId);
        jdbc.update("insert into novel_project_member(project_id, user_id, role) values (?, ?, 'OWNER')", projectId, userId);
        files.createOrOverwrite(userId, projectId, new FileCommands.WriteCommand("设定/00_世界观.md", "# 世界观\n\n在这里记录世界规则、力量体系、地理与历史。\n", null));
        files.createOrOverwrite(userId, projectId, new FileCommands.WriteCommand("设定/人物/主角.md", "# 主角人物卡\n\n姓名：\n目标：\n性格：\n能力与限制：\n", null));
        files.createOrOverwrite(userId, projectId, new FileCommands.WriteCommand("大纲/总纲.md", "# 总纲\n\n核心冲突：\n阶段目标：\n结局承诺：\n", null));
        audit.record("PROJECT_CREATE", userId, workspaceId, projectId, projectId, Map.of("title", request.title()));
        return Map.of("id", projectId, "title", request.title(), "genre", request.genre() == null ? "" : request.genre(), "pov", request.pov() == null ? "" : request.pov(), "targetPlatform", request.targetPlatform() == null ? "" : request.targetPlatform());
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestAttribute UUID userId) {
        return jdbc.queryForList("select p.id, p.title, p.genre, p.pov, p.target_platform, m.role, p.created_at, p.updated_at from novel_project p join novel_project_member m on m.project_id = p.id where m.user_id = ? and p.deleted_at is null order by p.updated_at desc", userId);
    }

    @GetMapping("/{projectId}")
    public Map<String, Object> get(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        return jdbc.query("select id, title, genre, pov, style_profile, target_platform, created_at, updated_at from novel_project where id = ? and deleted_at is null", (rs, row) -> {
            Map<String, Object> result = new java.util.LinkedHashMap<>();
            result.put("id", rs.getObject("id"));
            result.put("title", rs.getString("title"));
            result.put("genre", rs.getString("genre"));
            result.put("pov", rs.getString("pov"));
            result.put("styleProfile", rs.getString("style_profile"));
            result.put("targetPlatform", rs.getString("target_platform"));
            result.put("createdAt", rs.getObject("created_at"));
            result.put("updatedAt", rs.getObject("updated_at"));
            return result;
        }, projectId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Project not found"));
    }

    @DeleteMapping("/{projectId}")
    @Transactional
    public void delete(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireOwner(userId, projectId);
        jdbc.update("update novel_project set deleted_at = now(), updated_at = now() where id = ?", projectId);
        audit.record("PROJECT_DELETE", userId, projectId, projectId, Map.of());
    }

    @PatchMapping("/{projectId}")
    @Transactional
    public Map<String, Object> update(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody Map<String, Object> request) {
        authorization.requireEdit(userId, projectId);
        jdbc.update("update novel_project set title = coalesce(?, title), genre = coalesce(?, genre), pov = coalesce(?, pov), style_profile = coalesce(?::jsonb, style_profile), target_platform = coalesce(?, target_platform), updated_at = now() where id = ? and deleted_at is null", text(request.get("title")), text(request.get("genre")), text(request.get("pov")), request.containsKey("styleProfile") ? json(request.get("styleProfile")) : null, text(request.get("targetPlatform")), projectId);
        audit.record("PROJECT_UPDATE", userId, projectId, projectId, Map.of("fields", request.keySet()));
        return get(userId, projectId);
    }

    @GetMapping("/{projectId}/members")
    public List<Map<String, Object>> members(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        return jdbc.queryForList("select u.id, u.email, u.display_name, m.role, m.created_at from novel_project_member m join app_user u on u.id = m.user_id where m.project_id = ? order by m.created_at", projectId);
    }

    public record MemberRequest(@NotBlank String email, @NotBlank String role) { }

    @PostMapping("/{projectId}/members")
    @Transactional
    public Map<String, Object> addMember(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestBody MemberRequest request) {
        authorization.requireOwner(userId, projectId);
        if (!List.of("OWNER", "EDITOR", "VIEWER").contains(request.role())) throw ApiException.badRequest("INVALID_ROLE", "Role must be OWNER, EDITOR, or VIEWER");
        UUID memberId = jdbc.query("select id from app_user where email = ?", (rs, row) -> rs.getObject(1, UUID.class), request.email()).stream().findFirst().orElseThrow(() -> ApiException.notFound("User not found"));
        jdbc.update("insert into novel_project_member(project_id, user_id, role) values (?, ?, ?) on conflict(project_id, user_id) do update set role = excluded.role", projectId, memberId, request.role());
        audit.record("PROJECT_MEMBER_UPSERT", userId, projectId, memberId, Map.of("role", request.role()));
        return Map.of("projectId", projectId, "userId", memberId, "role", request.role());
    }

    @PatchMapping("/{projectId}/members/{memberId}")
    @Transactional
    public void updateMember(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID memberId, @RequestBody Map<String, String> request) {
        authorization.requireOwner(userId, projectId);
        String role = request.get("role");
        if (!List.of("OWNER", "EDITOR", "VIEWER").contains(role)) throw ApiException.badRequest("INVALID_ROLE", "Role must be OWNER, EDITOR, or VIEWER");
        jdbc.update("update novel_project_member set role = ? where project_id = ? and user_id = ?", role, projectId, memberId);
        audit.record("PROJECT_MEMBER_ROLE_UPDATE", userId, projectId, memberId, Map.of("role", role));
    }

    @DeleteMapping("/{projectId}/members/{memberId}")
    @Transactional
    public void removeMember(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable UUID memberId) {
        authorization.requireOwner(userId, projectId);
        jdbc.update("delete from novel_project_member where project_id = ? and user_id = ? and role <> 'OWNER'", projectId, memberId);
        audit.record("PROJECT_MEMBER_REMOVE", userId, projectId, memberId, Map.of());
    }

    private String text(Object value) { return value == null ? null : String.valueOf(value); }
    private String json(Object value) { try { return mapper.writeValueAsString(value == null ? Map.of() : value); } catch (JsonProcessingException e) { throw new IllegalArgumentException("Invalid project settings", e); } }
}
