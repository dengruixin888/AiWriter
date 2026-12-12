package com.aiwriter.backend.skill.controller;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.aiwriter.backend.skill.service.SkillRegistryService;
import org.springframework.web.bind.annotation.*;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/skills")
public class SkillController {
    private final SkillRegistryService skills; private final ProjectAuthorizationService authorization; private final JdbcTemplate jdbc;
    public SkillController(SkillRegistryService skills, ProjectAuthorizationService authorization, JdbcTemplate jdbc) { this.skills = skills; this.authorization = authorization; this.jdbc = jdbc; }
    @GetMapping public List<SkillRegistryService.SkillSummary> list(@RequestAttribute UUID userId, @PathVariable UUID projectId) { authorization.requireView(userId, projectId); return skills.listAvailableSkills(projectId); }
    @GetMapping("/{skillName}") public SkillRegistryService.LoadedSkill load(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable String skillName) { authorization.requireView(userId, projectId); return skills.loadSkill(projectId, skillName); }
    @PatchMapping("/{skillName}")
    public java.util.Map<String, Object> toggle(@RequestAttribute UUID userId, @PathVariable UUID projectId, @PathVariable String skillName, @RequestBody java.util.Map<String, Boolean> request) {
        authorization.requireEdit(userId, projectId);
        Boolean enabled = request.get("enabled");
        if (enabled == null) throw com.aiwriter.backend.common.ApiException.badRequest("INVALID_SKILL_STATE", "enabled is required");
        UUID skillId = jdbc.query("select id from skill_definition where skill_name = ?", (rs, row) -> rs.getObject(1, UUID.class), skillName).stream().findFirst().orElseThrow(() -> com.aiwriter.backend.common.ApiException.notFound("Skill not found"));
        jdbc.update("insert into project_skill(project_id, skill_id, enabled) values (?, ?, ?) on conflict(project_id, skill_id) do update set enabled = excluded.enabled", projectId, skillId, enabled);
        return java.util.Map.of("skillName", skillName, "enabled", enabled);
    }
}
