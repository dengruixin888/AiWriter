package com.aiwriter.backend.skill.service;

import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class JdbcSkillRegistryService implements SkillRegistryService {
    private final JdbcTemplate jdbc;
    private final Path storageRoot;

    public JdbcSkillRegistryService(JdbcTemplate jdbc, @Value("${aiwriter.skills.storage-root:data/aiwriter-skills}") String storageRoot) {
        this.jdbc = jdbc;
        this.storageRoot = Path.of(storageRoot).toAbsolutePath().normalize();
    }

    @Override
    public List<SkillSummary> listAvailableSkills(UUID projectId) {
        return jdbc.query("""
                select s.skill_name, s.title, s.description, s.bundle_type, s.module_count, s.resource_count
                  from skill_definition s
                  left join project_skill ps on ps.skill_id = s.id and ps.project_id = ?
                 where s.enabled = true and s.archived_at is null and coalesce(ps.enabled, true) = true
                 order by s.skill_name
                """, (rs, row) -> new SkillSummary(rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getInt(5), rs.getInt(6)), projectId);
    }

    @Override
    public SkillDirectoryPrompt buildDirectoryPrompt(UUID projectId) {
        String entries = listAvailableSkills(projectId).stream()
                .map(skill -> {
                    String bundle = "BUNDLE".equals(skill.bundleType())
                            ? "；Bundle " + skill.moduleCount() + " 个模块，" + skill.resourceCount() + " 个资源" : "";
                    return "[" + skill.skillName() + ": " + skill.description() + bundle + "]";
                })
                .reduce((left, right) -> left + "、" + right).orElse("（暂无）");
        return new SkillDirectoryPrompt("可用 Skills：" + entries + "。如需完整指令，请先调用 load_skill(skill_name)。");
    }

    @Override
    public LoadedSkill loadSkill(UUID projectId, String skillName) {
        LoadedSkillRow row = jdbc.query("""
                select s.id, s.skill_name, s.title, v.version, v.instructions, s.bundle_type, s.source_path
                  from skill_definition s
                  join skill_version v on v.skill_id = s.id
                  left join project_skill ps on ps.skill_id = s.id and ps.project_id = ?
                 where s.skill_name = ? and s.enabled = true and s.archived_at is null and coalesce(ps.enabled, true) = true
                order by v.version desc limit 1
                """, (rs, resultRow) -> new LoadedSkillRow(rs.getObject(1, java.util.UUID.class), rs.getString(2),
                rs.getString(3), rs.getInt(4), rs.getString(5), rs.getString(6), rs.getString(7)), projectId, skillName)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill is not available: " + skillName));
        List<SkillModule> modules = jdbc.query("""
                select module_path, title, instruction_chars, resource_count, sort_order
                  from skill_module where skill_id = ? order by sort_order, module_path
                """, (rs, resultRow) -> new SkillModule(rs.getString(1), rs.getString(2), rs.getInt(3),
                rs.getInt(4), rs.getInt(5)), row.id());
        List<SkillAssetSummary> assets = jdbc.query("""
                select a.relative_path, a.asset_type, a.mime_type, a.byte_size, a.sha256, a.is_text
                  from skill_asset a join skill_version v on v.id = a.skill_version_id
                 where a.skill_id = ? and v.version = ? order by a.relative_path
                """, (rs, resultRow) -> new SkillAssetSummary(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getLong(4), rs.getString(5), rs.getBoolean(6)), row.id(), row.version());
        return new LoadedSkill(row.skillName(), row.title(), row.version(), row.instructions(), row.bundleType(), row.sourcePath(), modules, assets);
    }

    @Override
    public LoadedSkillAsset loadSkillAsset(UUID projectId, String skillName, String relativePath) {
        String path = normalizeAssetPath(relativePath);
        AssetRow asset = jdbc.query("""
                select s.skill_name, a.relative_path, a.mime_type, a.byte_size, a.sha256, a.is_text, a.storage_path
                  from skill_definition s
                  left join project_skill ps on ps.skill_id = s.id and ps.project_id = ?
                  join skill_version v on v.skill_id = s.id
                  join skill_asset a on a.skill_version_id = v.id
                 where s.skill_name = ? and s.enabled = true and s.archived_at is null
                   and coalesce(ps.enabled, true) = true and v.version = (select max(v2.version) from skill_version v2 where v2.skill_id = s.id)
                   and a.relative_path = ?
                """, (rs, resultRow) -> new AssetRow(rs.getString(1), rs.getString(2), rs.getString(3), rs.getLong(4),
                rs.getString(5), rs.getBoolean(6), rs.getString(7)), projectId, skillName, path)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill asset is not available: " + path));
        String content = null;
        if (asset.isText()) {
            if (asset.byteSize() > 2L * 1024 * 1024) throw ApiException.badRequest("SKILL_ASSET_TOO_LARGE", "文本资源超过 2 MB");
            Path file = storageRoot.resolve(asset.storagePath()).normalize();
            if (!file.startsWith(storageRoot) || !Files.isRegularFile(file)) throw ApiException.notFound("Skill asset file not found");
            try { content = Files.readString(file, StandardCharsets.UTF_8); }
            catch (Exception error) { throw new IllegalStateException("Skill asset read failed", error); }
        }
        return new LoadedSkillAsset(asset.skillName(), asset.relativePath(), asset.mimeType(), asset.byteSize(), asset.sha256(), asset.isText(), content);
    }

    @Override
    public List<SkillAssetSummary> listUserSkillAssets(UUID userId, String skillName) {
        InstalledSkill skill = installedSkill(userId, skillName);
        return jdbc.query("""
                select a.relative_path, a.asset_type, a.mime_type, a.byte_size, a.sha256, a.is_text
                  from skill_asset a
                 where a.skill_id = ? and a.skill_version_id = ?
                 order by a.relative_path
                """, (rs, row) -> new SkillAssetSummary(rs.getString(1), rs.getString(2), rs.getString(3),
                rs.getLong(4), rs.getString(5), rs.getBoolean(6)), skill.id(), skill.versionId());
    }

    @Override
    public LoadedSkillAsset loadUserSkillAsset(UUID userId, String skillName, String relativePath) {
        String path = normalizeAssetPath(relativePath);
        InstalledSkill skill = installedSkill(userId, skillName);
        AssetRow asset = jdbc.query("""
                select a.relative_path, a.mime_type, a.byte_size, a.sha256, a.is_text, a.storage_path
                  from skill_asset a
                 where a.skill_id = ? and a.skill_version_id = ? and a.relative_path = ?
                """, (rs, row) -> new AssetRow(skill.skillName(), rs.getString(1), rs.getString(2), rs.getLong(3),
                rs.getString(4), rs.getBoolean(5), rs.getString(6)), skill.id(), skill.versionId(), path)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill asset is not available: " + path));
        String content = null;
        if (asset.isText()) {
            if (asset.byteSize() > 2L * 1024 * 1024) throw ApiException.badRequest("SKILL_ASSET_TOO_LARGE", "文本资源超过 2 MB");
            Path file = storageRoot.resolve(asset.storagePath()).normalize();
            if (!file.startsWith(storageRoot) || !Files.isRegularFile(file)) throw ApiException.notFound("Skill asset file not found");
            try { content = Files.readString(file, StandardCharsets.UTF_8); }
            catch (Exception error) { throw new IllegalStateException("Skill asset read failed", error); }
        }
        return new LoadedSkillAsset(asset.skillName(), asset.relativePath(), asset.mimeType(), asset.byteSize(), asset.sha256(), asset.isText(), content);
    }

    private InstalledSkill installedSkill(UUID userId, String skillName) {
        return jdbc.query("""
                select d.id, d.skill_name, v.id, v.version
                  from skill_definition d
                  left join user_skill_install i on i.skill_id = d.id and i.user_id = ?
                  join skill_version v on v.skill_id = d.id
                   and v.version = coalesce(i.installed_version,
                       (select max(v2.version) from skill_version v2 where v2.skill_id = d.id))
                 where (d.skill_name = ? or d.title = ?) and d.enabled = true and d.archived_at is null
                   and (d.builtin = true or i.enabled = true)
                 order by case when d.skill_name = ? then 0 else 1 end, v.version desc limit 1
                """, (rs, row) -> new InstalledSkill(rs.getObject(1, UUID.class), rs.getString(2),
                rs.getObject(3, UUID.class), rs.getInt(4)), userId, skillName, skillName, skillName)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill is not installed or published: " + skillName));
    }

    private String normalizeAssetPath(String value) {
        if (value == null || value.isBlank()) throw ApiException.badRequest("INVALID_SKILL_ASSET_PATH", "Asset path is required");
        String path = value.replace('\\', '/');
        if (path.startsWith("/") || path.contains(":") || path.contains("//") || java.util.Arrays.stream(path.split("/", -1)).anyMatch(segment -> segment.equals("..") || segment.isBlank())) {
            throw ApiException.badRequest("INVALID_SKILL_ASSET_PATH", "Asset path is invalid");
        }
        return path;
    }

    private record LoadedSkillRow(java.util.UUID id, String skillName, String title, int version,
                                  String instructions, String bundleType, String sourcePath) { }
    private record AssetRow(String skillName, String relativePath, String mimeType, long byteSize, String sha256,
                            boolean isText, String storagePath) { }
    private record InstalledSkill(UUID id, String skillName, UUID versionId, int version) { }
}
