package com.aiwriter.backend.skill.controller;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.skill.service.SkillRegistryService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/skills")
public class UserSkillController {
    private final JdbcTemplate jdbc;
    private final AuditService audit;
    private final SkillRegistryService skills;

    public UserSkillController(JdbcTemplate jdbc, AuditService audit, SkillRegistryService skills) {
        this.jdbc = jdbc;
        this.audit = audit;
        this.skills = skills;
    }

    @GetMapping
    public List<Map<String, Object>> installed(@RequestAttribute UUID userId) {
        return jdbc.query("""
                select d.id, d.skill_name, d.title, d.description, d.builtin,
                       coalesce(v.version, 1) as version, coalesce(v.instructions, '') as instructions,
                       coalesce(i.enabled, d.builtin) as enabled,
                       (i.skill_id is not null) as installed
                  from skill_definition d
                  left join user_skill_install i on i.skill_id = d.id and i.user_id = ?
                  left join lateral (
                      select version, instructions from skill_version
                       where skill_id = d.id
                         and version = coalesce(i.installed_version,
                             (select max(v2.version) from skill_version v2 where v2.skill_id = d.id))
                  ) v on true
                 where d.enabled = true and d.archived_at is null
                   and (d.builtin = true or i.user_id is not null)
                 order by d.builtin desc, d.title
                """, (rs, row) -> skillItem(rs.getObject("id", UUID.class), rs.getString("skill_name"),
                rs.getString("title"), rs.getString("description"), rs.getBoolean("builtin"),
                rs.getInt("version"), rs.getString("instructions"), rs.getBoolean("enabled"), rs.getBoolean("installed")), userId);
    }

    @GetMapping("/{skillName}")
    public Map<String, Object> load(@RequestAttribute UUID userId, @PathVariable String skillName) {
        Map<String, Object> loaded = jdbc.query("""
                select d.id, d.skill_name, d.title, d.description, d.builtin,
                       coalesce(v.version, 1) as version, coalesce(v.instructions, '') as instructions,
                       d.bundle_type, d.source_path
                  from skill_definition d
                  left join user_skill_install i on i.skill_id = d.id and i.user_id = ?
                  left join lateral (
                      select version, instructions from skill_version
                       where skill_id = d.id
                         and version = coalesce(i.installed_version,
                             (select max(v2.version) from skill_version v2 where v2.skill_id = d.id))
                  ) v on true
                 where (d.skill_name = ? or d.title = ?) and d.enabled = true and d.archived_at is null
                   and (d.builtin = true or i.enabled = true)
                order by case when d.skill_name = ? then 0 else 1 end limit 1
                """, (rs, row) -> {
            Map<String, Object> result = skillItem(rs.getObject("id", UUID.class), rs.getString("skill_name"),
                    rs.getString("title"), rs.getString("description"), rs.getBoolean("builtin"),
                    rs.getInt("version"), rs.getString("instructions"), true, true);
            result.put("bundleType", rs.getString("bundle_type"));
            result.put("sourcePath", rs.getString("source_path"));
            return result;
        }, userId, skillName, skillName, skillName).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("Skill is not installed or published: " + skillName));
        loaded.put("assets", skills.listUserSkillAssets(userId, String.valueOf(loaded.get("skillName"))));
        return loaded;
    }

    @GetMapping("/{skillName}/assets/content")
    public SkillRegistryService.LoadedSkillAsset loadAsset(@RequestAttribute UUID userId,
                                                           @PathVariable String skillName,
                                                           @RequestParam String path) {
        return skills.loadUserSkillAsset(userId, skillName, path);
    }

    @PutMapping("/plaza/{skillId}/install")
    @Transactional
    public Map<String, Object> install(@RequestAttribute UUID userId, @PathVariable UUID skillId,
                                      @RequestBody Map<String, Object> request) {
        int expectedVersion = number(request.get("expectedVersion"));
        var published = jdbc.query("""
                select d.skill_name, coalesce(v.version, 1) as version
                  from skill_definition d
                  left join lateral (select version from skill_version where skill_id = d.id order by version desc limit 1) v on true
                 where d.id = ? and d.enabled = true and d.archived_at is null
                """, (rs, row) -> Map.of("skillName", rs.getString(1), "version", rs.getInt(2)), skillId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill is not published"));
        int version = (int) published.get("version");
        if (expectedVersion != version) throw ApiException.conflict("SKILL_VERSION_CHANGED", "技能已更新，请刷新广场后重试");
        boolean alreadyInstalled = !jdbc.query("select 1 from user_skill_install where user_id = ? and skill_id = ?",
                (rs, row) -> rs.getInt(1), userId, skillId).isEmpty();
        jdbc.update("""
                insert into user_skill_install(user_id, skill_id, installed_version, enabled)
                values (?, ?, ?, false)
                on conflict(user_id, skill_id) do update set installed_version = excluded.installed_version, updated_at = now()
                """, userId, skillId, version);
        if (!alreadyInstalled) jdbc.update("update skill_definition set plaza_download_count = plaza_download_count + 1 where id = ?", skillId);
        audit.record(alreadyInstalled ? "USER_SKILL_UPDATE" : "USER_SKILL_INSTALL", userId, null, skillId,
                Map.of("skillName", published.get("skillName"), "version", version));
        return Map.of("id", skillId, "skillName", published.get("skillName"), "version", version,
                "installed", true, "enabled", alreadyInstalled && enabled(userId, skillId));
    }

    @PatchMapping("/{skillId}/enabled")
    @Transactional
    public Map<String, Object> setEnabled(@RequestAttribute UUID userId, @PathVariable UUID skillId,
                                         @RequestBody Map<String, Boolean> request) {
        Boolean enabled = request.get("enabled");
        if (enabled == null) throw ApiException.badRequest("INVALID_SKILL_STATE", "enabled is required");
        String skillName = publishedName(skillId);
        boolean builtin = jdbc.query("select builtin from skill_definition where id = ?", (rs, row) -> rs.getBoolean(1), skillId).stream().findFirst().orElse(false);
        if (!builtin && !installExists(userId, skillId)) {
            throw ApiException.notFound("Skill is not installed");
        }
        int version = jdbc.query("select coalesce(max(version), 1) from skill_version where skill_id = ?", (rs, row) -> rs.getInt(1), skillId).getFirst();
        jdbc.update("""
                insert into user_skill_install(user_id, skill_id, installed_version, enabled)
                values (?, ?, ?, ?)
                on conflict(user_id, skill_id) do update set enabled = excluded.enabled, installed_version = excluded.installed_version, updated_at = now()
                """, userId, skillId, version, enabled);
        audit.record("USER_SKILL_ENABLE", userId, null, skillId, Map.of("skillName", skillName, "enabled", enabled));
        return Map.of("id", skillId, "skillName", skillName, "enabled", enabled);
    }

    @DeleteMapping("/installed/{skillId}")
    @Transactional
    public void uninstall(@RequestAttribute UUID userId, @PathVariable UUID skillId) {
        String skillName = publishedName(skillId);
        boolean builtin = jdbc.query("select builtin from skill_definition where id = ?", (rs, row) -> rs.getBoolean(1), skillId).stream().findFirst().orElse(false);
        if (builtin) throw ApiException.conflict("BUILTIN_SKILL", "内置技能不能卸载");
        int removed = jdbc.update("delete from user_skill_install where user_id = ? and skill_id = ?", userId, skillId);
        if (removed > 0) audit.record("USER_SKILL_UNINSTALL", userId, null, skillId, Map.of("skillName", skillName));
    }

    private Map<String, Object> skillItem(UUID id, String skillName, String title, String description,
                                          boolean builtin, int version, String instructions,
                                          boolean enabled, boolean installed) {
        Map<String, Object> item = new LinkedHashMap<>();
        item.put("id", id.toString());
        item.put("skillName", skillName);
        item.put("name", title);
        item.put("title", title);
        item.put("description", description);
        item.put("promptTemplate", instructions);
        item.put("kind", "method");
        item.put("usageMode", "standalone");
        item.put("targets", List.of("chat"));
        item.put("origin", builtin ? "official" : "imported");
        item.put("source", builtin ? null : "online:" + id + "@" + version);
        item.put("enabled", enabled);
        item.put("installed", installed);
        item.put("version", version);
        return item;
    }

    private boolean enabled(UUID userId, UUID skillId) {
        return jdbc.query("select enabled from user_skill_install where user_id = ? and skill_id = ?",
                (rs, row) -> rs.getBoolean(1), userId, skillId).stream().findFirst().orElse(false);
    }

    private boolean installExists(UUID userId, UUID skillId) {
        return !jdbc.query("select 1 from user_skill_install where user_id = ? and skill_id = ?",
                (rs, row) -> rs.getInt(1), userId, skillId).isEmpty();
    }

    private String publishedName(UUID skillId) {
        return jdbc.query("select skill_name from skill_definition where id = ? and enabled = true and archived_at is null",
                (rs, row) -> rs.getString(1), skillId).stream().findFirst()
                .orElseThrow(() -> ApiException.notFound("Skill is not published"));
    }

    private int number(Object value) {
        if (value instanceof Number number) return number.intValue();
        try { return Integer.parseInt(String.valueOf(value)); }
        catch (RuntimeException error) { throw ApiException.badRequest("INVALID_SKILL_VERSION", "Expected skill version is invalid"); }
    }
}
