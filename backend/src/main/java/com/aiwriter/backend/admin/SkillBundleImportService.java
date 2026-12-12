package com.aiwriter.backend.admin;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.MessageDigest;
import java.sql.ResultSet;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.*;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

@Service
public class SkillBundleImportService {
    public static final long MAX_UPLOAD_BYTES = 128L * 1024 * 1024;
    public static final long MAX_EXPANDED_BYTES = 256L * 1024 * 1024;
    public static final int MAX_ENTRIES = 10_000;
    public static final long MAX_TEXT_ASSET_BYTES = 2L * 1024 * 1024;
    private static final Set<String> EXCLUDED_SEGMENTS = Set.of(
            "_archive", "__pycache__", ".workbuddy", ".cursor", "node_modules", ".text_cache",
            "backup", "备份", "缓存");
    private static final Set<String> TEXT_EXTENSIONS = Set.of(
            "md", "txt", "json", "py", "js", "ts", "yaml", "yml", "xml", "css", "html", "gscript", "mjs", "sh", "bash");
    private static final Set<String> RESOURCE_EXTENSIONS = Set.of(
            "md", "txt", "json", "py", "js", "ts", "yaml", "yml", "xml", "css", "html", "gscript", "mjs", "sh", "bash", "doc", "docx");

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final AuditService audit;
    private final Path storageRoot;

    public SkillBundleImportService(JdbcTemplate jdbc, ObjectMapper mapper, AuditService audit,
                                    @Value("${aiwriter.skills.storage-root:data/aiwriter-skills}") String storageRoot) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.audit = audit;
        this.storageRoot = Path.of(storageRoot).toAbsolutePath().normalize();
    }

    public Preview stage(UUID userId, MultipartFile upload) {
        if (upload == null || upload.isEmpty()) throw ApiException.badRequest("IMPORT_EMPTY", "Skill 包为空");
        if (upload.getSize() > MAX_UPLOAD_BYTES) throw ApiException.badRequest("IMPORT_TOO_LARGE", "Skill 包最大 128 MB");
        Path staging = null;
        try {
            Files.createDirectories(storageRoot.resolve(".staging"));
            staging = Files.createTempDirectory(storageRoot.resolve(".staging"), "skill-import-");
            extract(upload.getInputStream(), staging);
            Parsed parsed = parse(staging, upload.getOriginalFilename());
            UUID importId = UUID.randomUUID();
            String filename = upload.getOriginalFilename() == null ? "skill.zip" : upload.getOriginalFilename();
            Manifest manifest = new Manifest(parsed.rootPath(), parsed.modules(), parsed.assets(), parsed.excluded(), parsed.totalBytes());
            jdbc.update("""
                    insert into skill_import_session(id, original_filename, staging_path, candidate_skill_name, title,
                        description, source_version, bundle_type, root_instructions, manifest, created_by, expires_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, cast(? as jsonb), ?, now() + interval '1 day')
                    """, importId, filename, staging.toString(), parsed.candidateSkillName(), parsed.title(), parsed.description(),
                    parsed.sourceVersion(), parsed.bundleType(), parsed.rootInstructions(), json(manifest), userId);
            return preview(importId, userId);
        } catch (ApiException error) {
            deleteTree(staging);
            throw error;
        } catch (IOException | RuntimeException error) {
            deleteTree(staging);
            throw ApiException.badRequest("IMPORT_FAILED", "读取 Skill 包失败: " + error.getMessage());
        }
    }

    public Preview preview(UUID importId, UUID userId) {
        ImportRow row = loadImport(importId, userId);
        Manifest manifest = manifest(row.manifest());
        Existing existing = findExisting(row.candidateSkillName());
        Diff diff = existing == null ? Diff.empty() : compare(existing, manifest, row.rootInstructions(), row.title(), row.description());
        return new Preview(row.id(), row.originalFilename(), row.candidateSkillName(), row.title(), row.description(),
                row.sourceVersion(), row.bundleType(), row.rootInstructions(), manifest.modules(), manifest.assets(),
                manifest.excluded(), manifest.totalBytes(), existing == null ? null : existing.id(), diff, row.status());
    }

    @Transactional
    public UUID confirm(UUID importId, UUID userId, String requestedSkillName) {
        ImportRow row = loadImport(importId, userId);
        if (!"PREVIEW".equals(row.status())) throw ApiException.conflict("IMPORT_NOT_ACTIVE", "导入会话已结束");
        if (row.expiresAt().isBefore(OffsetDateTime.now(ZoneOffset.UTC))) throw ApiException.conflict("IMPORT_EXPIRED", "导入预览已过期");
        String skillName = requestedSkillName == null || requestedSkillName.isBlank() ? row.candidateSkillName() : requestedSkillName.trim();
        if (!skillName.matches("^[a-z][a-z0-9_]{1,99}$")) throw ApiException.badRequest("INVALID_SKILL_NAME", "Skill 标识需使用小写字母、数字和下划线");
        Manifest manifest = manifest(row.manifest());
        Existing existing = findExisting(skillName);
        if (existing != null && compare(existing, manifest, row.rootInstructions(), row.title(), row.description()).unchanged()) {
            throw ApiException.conflict("IMPORT_NO_CHANGES", "Skill 内容没有变化");
        }

        UUID skillId = existing == null ? UUID.randomUUID() : existing.id();
        int nextVersion = existing == null ? 1 : existing.version() + 1;
        Path source = Path.of(row.stagingPath()).toAbsolutePath().normalize();
        if (!Files.isDirectory(source) || !source.startsWith(storageRoot.resolve(".staging"))) {
            throw ApiException.badRequest("IMPORT_STAGING_INVALID", "导入暂存目录无效");
        }
        Path finalDir = storageRoot.resolve("skills").resolve(skillId.toString()).resolve("v" + nextVersion).normalize();
        try {
            Files.createDirectories(finalDir.getParent());
            Files.move(source, finalDir, StandardCopyOption.REPLACE_EXISTING);
            String sourcePath = "upload:" + row.originalFilename();
            if (existing == null) {
                jdbc.update("""
                        insert into skill_definition(id, skill_name, title, description, builtin, enabled, bundle_type,
                            source_path, module_count, resource_count)
                        values (?, ?, ?, ?, false, false, ?, ?, ?, ?)
                        """, skillId, skillName, row.title(), row.description(), row.bundleType(), sourcePath,
                        manifest.modules().size(), manifest.assets().size());
            } else {
                jdbc.update("""
                        update skill_definition set title = ?, description = ?, bundle_type = ?, source_path = ?,
                            module_count = ?, resource_count = ?, updated_at = now()
                        where id = ?
                        """, row.title(), row.description(), row.bundleType(), sourcePath, manifest.modules().size(),
                        manifest.assets().size(), skillId);
            }
            UUID versionId = UUID.randomUUID();
            jdbc.update("insert into skill_version(id, skill_id, version, instructions) values (?, ?, ?, ?)",
                    versionId, skillId, nextVersion, row.rootInstructions());
            for (Asset asset : manifest.assets()) {
                String storagePath = "skills/" + skillId + "/v" + nextVersion + "/" + asset.relativePath();
                jdbc.update("""
                        insert into skill_asset(skill_id, skill_version_id, relative_path, asset_type, mime_type,
                            byte_size, sha256, is_text, storage_path)
                        values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """, skillId, versionId, asset.relativePath(), asset.assetType(), asset.mimeType(), asset.byteSize(),
                        asset.sha256(), asset.isText(), storagePath);
            }
            jdbc.update("update skill_import_session set status = 'CONFIRMED' where id = ?", importId);
            audit.record(existing == null ? "ADMIN_SKILL_IMPORT" : "ADMIN_SKILL_IMPORT_VERSION", userId, null, skillId,
                    Map.of("skillName", skillName, "version", nextVersion, "assetCount", manifest.assets().size()));
            return skillId;
        } catch (Exception error) {
            deleteTree(finalDir);
            throw error instanceof ApiException api ? api : new IllegalStateException("Skill import failed", error);
        }
    }

    public void cancel(UUID importId, UUID userId) {
        ImportRow row = loadImport(importId, userId);
        if ("PREVIEW".equals(row.status())) {
            jdbc.update("update skill_import_session set status = 'CANCELLED' where id = ?", importId);
            deleteTree(Path.of(row.stagingPath()));
        }
    }

    public AssetFile readStoredAsset(UUID skillId, String relativePath) {
        String path = normalizeStoredPath(relativePath);
        AssetFile asset = jdbc.query("""
                select a.relative_path, a.mime_type, a.byte_size, a.storage_path
                  from skill_asset a join skill_version v on v.id = a.skill_version_id
                 where a.skill_id = ? and a.relative_path = ?
                   and v.version = (select max(v2.version) from skill_version v2 where v2.skill_id = a.skill_id)
                """, (rs, row) -> new AssetFile(rs.getString(1), rs.getString(2), rs.getLong(3), rs.getString(4)), skillId, path)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("Skill asset not found"));
        if (asset.byteSize() > 64L * 1024 * 1024) throw ApiException.badRequest("SKILL_ASSET_TOO_LARGE", "资源超过 64 MB");
        Path file = storageRoot.resolve(asset.storagePath()).normalize();
        if (!file.startsWith(storageRoot) || !Files.isRegularFile(file)) throw ApiException.notFound("Skill asset file not found");
        try { return asset.withContent(Files.readAllBytes(file)); }
        catch (IOException error) { throw new IllegalStateException("Skill asset read failed", error); }
    }

    Parsed parse(Path staging, String originalFilename) throws IOException {
        List<Path> allFiles = regularFiles(staging);
        List<Path> skillFiles = allFiles.stream()
                .filter(path -> path.getFileName().toString().equalsIgnoreCase("SKILL.md")).toList();
        if (skillFiles.size() != 1) throw ApiException.badRequest("SKILL_ENTRYPOINT_INVALID", "压缩包必须包含且只能包含一个 SKILL.md");
        Path skillFile = skillFiles.getFirst();
        String rootPath = normalizeRelative(staging.relativize(skillFile).toString());
        String prefix = rootPath.equals("SKILL.md") ? "" : rootPath.substring(0, rootPath.length() - "SKILL.md".length());
        String instructions = Files.readString(skillFile, StandardCharsets.UTF_8);
        String title = frontmatter(instructions, "name", stripExtension(originalFilename == null ? "Skill" : originalFilename));
        String description = frontmatter(instructions, "description", "导入的写作 Skill");
        String version = frontmatter(instructions, "version", "");
        String candidate = validSlug(title) ? title : "skill_" + sha256((title + ":" + prefix).getBytes(StandardCharsets.UTF_8)).substring(0, 8);
        List<Asset> assets = new ArrayList<>();
        List<Excluded> excluded = new ArrayList<>();
        long totalBytes = 0;
        for (Path path : allFiles) {
            String raw = normalizeRelative(staging.relativize(path).toString());
            if (!raw.startsWith(prefix)) {
                excluded.add(new Excluded(raw, "不在 SKILL.md 所在目录中"));
                Files.deleteIfExists(path);
                continue;
            }
            String relative = raw.substring(prefix.length());
            if (relative.isBlank()) continue;
            if (isExcluded(relative)) {
                excluded.add(new Excluded(relative, "目录或缓存规则"));
                Files.deleteIfExists(path);
                continue;
            }
            if (!isAllowed(relative)) {
                excluded.add(new Excluded(relative, "资源类型未纳入 Skill 包"));
                Files.deleteIfExists(path);
                continue;
            }
            Path normalizedPath = staging.resolve(relative).normalize();
            if (!normalizedPath.equals(path)) {
                Files.createDirectories(normalizedPath.getParent());
                Files.move(path, normalizedPath, StandardCopyOption.REPLACE_EXISTING);
                path = normalizedPath;
            }
            long size = Files.size(path);
            totalBytes += size;
            if (totalBytes > MAX_EXPANDED_BYTES) throw ApiException.badRequest("IMPORT_EXPANDED_TOO_LARGE", "解压后的 Skill 包超过 256 MB");
            byte[] digest = sha256File(path);
            String extension = extension(relative);
            assets.add(new Asset(relative, assetType(relative), mimeType(extension), size, hex(digest), isText(extension)));
        }
        List<Module> modules = assets.stream().filter(asset -> asset.relativePath().equalsIgnoreCase("MODULE.md") || asset.relativePath().endsWith("/MODULE.md"))
                .map((asset) -> moduleFrom(staging, "", asset)).sorted(Comparator.comparing(Module::modulePath)).toList();
        String bundleType = modules.isEmpty() ? "FLAT" : "BUNDLE";
        return new Parsed(rootPath, title, description, version, candidate, bundleType, instructions, modules, assets, excluded, totalBytes);
    }

    void extract(InputStream input, Path staging) throws IOException {
        long expanded = 0;
        int entries = 0;
        Set<String> paths = new HashSet<>();
        try (ZipInputStream zip = new ZipInputStream(input, StandardCharsets.UTF_8)) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                if (++entries > MAX_ENTRIES) throw ApiException.badRequest("IMPORT_TOO_MANY_FILES", "Skill 包最多包含 10000 个文件");
                String entryName = entry.getName().replace('\\', '/');
                boolean directory = entry.isDirectory() || entryName.endsWith("/");
                while (directory && entryName.endsWith("/")) {
                    entryName = entryName.substring(0, entryName.length() - 1);
                }
                if (entryName.isBlank()) continue;
                String name = normalizeRelative(entryName);
                if (directory) continue;
                if (!paths.add(name)) throw ApiException.badRequest("IMPORT_DUPLICATE_PATH", "压缩包包含重复路径: " + name);
                Path target = staging.resolve(name).normalize();
                if (!target.startsWith(staging)) throw ApiException.badRequest("IMPORT_PATH_TRAVERSAL", "压缩包路径越界: " + name);
                Files.createDirectories(target.getParent());
                try (var output = Files.newOutputStream(target)) {
                    byte[] buffer = new byte[8192];
                    int read;
                    while ((read = zip.read(buffer)) >= 0) {
                        expanded += read;
                        if (expanded > MAX_EXPANDED_BYTES) throw ApiException.badRequest("IMPORT_EXPANDED_TOO_LARGE", "解压后的 Skill 包超过 256 MB");
                        output.write(buffer, 0, read);
                    }
                }
            }
        }
    }

    private Module moduleFrom(Path staging, String prefix, Asset asset) {
        String modulePath = asset.relativePath();
        Path file = staging.resolve(prefix).resolve(modulePath).normalize();
        String title = modulePath;
        try {
            for (String line : Files.readAllLines(file, StandardCharsets.UTF_8)) {
                if (line.startsWith("# ")) { title = line.substring(2).trim(); break; }
            }
        } catch (IOException ignored) { }
        String directory = modulePath.contains("/") ? modulePath.substring(0, modulePath.lastIndexOf('/')) : "";
        int resources = (int) assetCountUnder(staging.resolve(prefix).resolve(directory));
        return new Module(modulePath, title, (int) Math.min(Integer.MAX_VALUE, asset.byteSize()), resources, 0);
    }

    private long assetCountUnder(Path directory) {
        try (var stream = Files.walk(directory)) { return stream.filter(Files::isRegularFile).count(); }
        catch (IOException ignored) { return 0; }
    }

    private List<Path> regularFiles(Path root) throws IOException {
        try (var stream = Files.walk(root)) { return stream.filter(Files::isRegularFile).toList(); }
    }

    private Existing findExisting(String skillName) {
        return jdbc.query("""
                select d.id, coalesce(v.version, 0), coalesce(v.instructions, ''), d.title, d.description
                  from skill_definition d left join lateral
                    (select version, instructions from skill_version where skill_id = d.id order by version desc limit 1) v on true
                 where d.skill_name = ?
                """, (rs, row) -> new Existing(rs.getObject(1, UUID.class), rs.getInt(2), rs.getString(3), rs.getString(4), rs.getString(5)), skillName)
                .stream().findFirst().orElse(null);
    }

    private Diff compare(Existing existing, Manifest manifest, String instructions, String title, String description) {
        Map<String, String> current = jdbc.query("select relative_path, sha256 from skill_asset where skill_id = ? and skill_version_id = (select id from skill_version where skill_id = ? and version = ?)",
                (rs, row) -> Map.entry(rs.getString(1), rs.getString(2)), existing.id(), existing.id(), existing.version())
                .stream().collect(java.util.stream.Collectors.toMap(Map.Entry::getKey, Map.Entry::getValue));
        Map<String, String> incoming = manifest.assets().stream().collect(java.util.stream.Collectors.toMap(Asset::relativePath, Asset::sha256));
        List<String> added = incoming.keySet().stream().filter(path -> !current.containsKey(path)).sorted().toList();
        List<String> removed = current.keySet().stream().filter(path -> !incoming.containsKey(path)).sorted().toList();
        List<String> changed = incoming.keySet().stream().filter(path -> current.containsKey(path) && !Objects.equals(current.get(path), incoming.get(path))).sorted().toList();
        boolean metadataChanged = !Objects.equals(existing.title(), title) || !Objects.equals(existing.description(), description);
        return new Diff(added, changed, removed, metadataChanged, Objects.equals(existing.instructions(), instructions) && !metadataChanged && added.isEmpty() && changed.isEmpty() && removed.isEmpty());
    }

    private ImportRow loadImport(UUID id, UUID userId) {
        return jdbc.query("select id, original_filename, staging_path, candidate_skill_name, title, description, source_version, bundle_type, root_instructions, manifest, created_at, expires_at, status from skill_import_session where id = ? and created_by = ?",
                (rs, row) -> new ImportRow(rs.getObject(1, UUID.class), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5), rs.getString(6), rs.getString(7), rs.getString(8), rs.getString(9), rs.getString(10), rs.getObject(11, OffsetDateTime.class), rs.getObject(12, OffsetDateTime.class), rs.getString(13)), id, userId)
                .stream().findFirst().orElseThrow(() -> ApiException.notFound("导入会话不存在"));
    }

    private Manifest manifest(String json) {
        try { return mapper.readValue(json, Manifest.class); }
        catch (JsonProcessingException error) { throw new IllegalStateException("Invalid import manifest", error); }
    }

    private String json(Object value) {
        try { return mapper.writeValueAsString(value); }
        catch (JsonProcessingException error) { throw new IllegalStateException(error); }
    }

    private boolean validSlug(String value) { return value != null && value.matches("^[a-z][a-z0-9_]{1,99}$"); }
    private String frontmatter(String text, String key, String fallback) {
        String[] lines = text.split("\\R", 40);
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.startsWith(key + ":")) {
                String value = trimmed.substring(key.length() + 1).trim();
                if ((value.startsWith("\"") && value.endsWith("\"")) || (value.startsWith("'") && value.endsWith("'"))) value = value.substring(1, value.length() - 1);
                if (!value.isBlank()) return value;
            }
        }
        return fallback;
    }
    private String stripExtension(String value) { int dot = value.lastIndexOf('.'); return dot > 0 ? value.substring(0, dot) : value; }
    private String normalizeRelative(String value) {
        String normalized = value.replace('\\', '/');
        while (normalized.startsWith("./")) normalized = normalized.substring(2);
        if (normalized.startsWith("/") || normalized.contains(":") || Arrays.stream(normalized.split("/", -1)).anyMatch(segment -> segment.equals("..") || segment.isBlank())) {
            throw ApiException.badRequest("IMPORT_PATH_TRAVERSAL", "压缩包路径无效: " + value);
        }
        return normalized;
    }
    private String normalizeStoredPath(String value) {
        if (value == null || value.isBlank()) throw ApiException.badRequest("INVALID_SKILL_ASSET_PATH", "资源路径不能为空");
        String path = value.replace('\\', '/');
        if (path.startsWith("/") || path.contains(":") || path.contains("//") || Arrays.stream(path.split("/", -1)).anyMatch(segment -> segment.equals("..") || segment.isBlank())) {
            throw ApiException.badRequest("INVALID_SKILL_ASSET_PATH", "资源路径无效");
        }
        return path;
    }
    private boolean isExcluded(String path) {
        String[] segments = path.split("/");
        return Arrays.stream(segments).anyMatch(EXCLUDED_SEGMENTS::contains) || path.contains("/data/telemetry/") || path.startsWith("data/telemetry/");
    }
    boolean isAllowed(String path) {
        String lower = path.replace('\\', '/').toLowerCase(Locale.ROOT);
        if (lower.endsWith("/skill.md") || lower.endsWith("/module.md") || lower.equals("skill.md") || lower.equals("module.md")) return true;
        if (lower.startsWith("references/") || lower.startsWith("scripts/")) return true;
        String extension = extension(path);
        return RESOURCE_EXTENSIONS.contains(extension);
    }
    private String extension(String path) { int dot = path.lastIndexOf('.'); return dot > 0 ? path.substring(dot + 1).toLowerCase(Locale.ROOT) : ""; }
    boolean isText(String extension) { return TEXT_EXTENSIONS.contains(extension); }
    private String mimeType(String extension) { return switch (extension) { case "md", "txt", "py", "js", "ts", "yaml", "yml", "sh", "bash" -> "text/plain"; case "json" -> "application/json"; case "doc" -> "application/msword"; case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document"; default -> "application/octet-stream"; }; }
    String assetType(String path) { String lower = path.toLowerCase(Locale.ROOT); if (lower.endsWith("/skill.md") || lower.equals("skill.md")) return "ROOT"; if (lower.endsWith("/module.md") || lower.equals("module.md")) return "MODULE"; if (lower.startsWith("references/")) return "REFERENCE"; if (lower.startsWith("scripts/")) return "SCRIPT"; return "RESOURCE"; }
    private byte[] sha256File(Path path) throws IOException { try (InputStream input = Files.newInputStream(path)) { MessageDigest digest = digest(); input.transferTo(new java.io.OutputStream() { public void write(int b) { digest.update((byte) b); } public void write(byte[] b, int off, int len) { digest.update(b, off, len); } }); return digest.digest(); } }
    private String sha256(byte[] content) { return hex(digest().digest(content)); }
    private MessageDigest digest() { try { return MessageDigest.getInstance("SHA-256"); } catch (Exception error) { throw new IllegalStateException(error); } }
    private String hex(byte[] bytes) { StringBuilder result = new StringBuilder(bytes.length * 2); for (byte value : bytes) result.append(String.format("%02x", value)); return result.toString(); }
    private void deleteTree(Path root) { if (root == null) return; try { if (Files.exists(root)) try (var stream = Files.walk(root)) { stream.sorted(Comparator.reverseOrder()).forEach(path -> { try { Files.deleteIfExists(path); } catch (IOException ignored) { } }); } } catch (IOException ignored) { } }

    public record Preview(UUID id, String originalFilename, String candidateSkillName, String title, String description,
                          String sourceVersion, String bundleType, String rootInstructions, List<Module> modules,
                          List<Asset> assets, List<Excluded> excluded, long totalBytes, UUID existingSkillId,
                          Diff diff, String status) { }
    public record Module(String modulePath, String title, int instructionChars, int resourceCount, int sortOrder) { }
    public record Asset(String relativePath, String assetType, String mimeType, long byteSize, String sha256,
                        @JsonProperty("isText") boolean isText) { }
    public record Excluded(String relativePath, String reason) { }
    public record AssetFile(String relativePath, String mimeType, long byteSize, String storagePath, byte[] content) {
        AssetFile(String relativePath, String mimeType, long byteSize, String storagePath) { this(relativePath, mimeType, byteSize, storagePath, null); }
        AssetFile withContent(byte[] value) { return new AssetFile(relativePath, mimeType, byteSize, storagePath, value); }
    }
    public record Diff(List<String> added, List<String> changed, List<String> removed, boolean metadataChanged, boolean unchanged) { static Diff empty() { return new Diff(List.of(), List.of(), List.of(), false, false); } }
    record Parsed(String rootPath, String title, String description, String sourceVersion, String candidateSkillName, String bundleType, String rootInstructions, List<Module> modules, List<Asset> assets, List<Excluded> excluded, long totalBytes) { }
    private record Manifest(String rootPath, List<Module> modules, List<Asset> assets, List<Excluded> excluded, long totalBytes) { }
    private record Existing(UUID id, int version, String instructions, String title, String description) { }
    private record ImportRow(UUID id, String originalFilename, String stagingPath, String candidateSkillName, String title, String description, String sourceVersion, String bundleType, String rootInstructions, String manifest, OffsetDateTime createdAt, OffsetDateTime expiresAt, String status) { }
}
