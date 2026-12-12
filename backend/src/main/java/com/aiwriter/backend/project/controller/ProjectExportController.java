package com.aiwriter.backend.project.controller;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.aiwriter.backend.vfs.domain.FileCommands;
import com.aiwriter.backend.vfs.service.NovelFileService;
import com.aiwriter.backend.vfs.service.ProjectPath;
import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.bind.annotation.*;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
public class ProjectExportController {
    private final JdbcTemplate jdbc; private final ProjectAuthorizationService authorization; private final NovelFileService files;
    public ProjectExportController(JdbcTemplate jdbc, ProjectAuthorizationService authorization, NovelFileService files) { this.jdbc = jdbc; this.authorization = authorization; this.files = files; }

    @GetMapping(value = "/export", produces = "application/zip")
    public ResponseEntity<byte[]> export(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        try (ByteArrayOutputStream output = new ByteArrayOutputStream(); ZipOutputStream zip = new ZipOutputStream(output, java.nio.charset.StandardCharsets.UTF_8)) {
            for (Map.Entry<String, String> entry : currentFiles(projectId).entrySet()) {
                zip.putNextEntry(new ZipEntry(ProjectPath.normalize(entry.getKey())));
                if (entry.getValue() != null) zip.write(entry.getValue().getBytes(StandardCharsets.UTF_8));
                zip.closeEntry();
            }
            zip.finish();
            return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=aiwriter-project-" + projectId + ".zip").contentType(MediaType.parseMediaType("application/zip")).body(output.toByteArray());
        } catch (ApiException error) { throw error; } catch (Exception error) { throw new IllegalStateException("Project export failed", error); }
    }

    @GetMapping(value = "/export/text", produces = MediaType.TEXT_PLAIN_VALUE)
    public ResponseEntity<String> exportText(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        StringBuilder output = new StringBuilder();
        currentFiles(projectId).forEach((path, content) -> output.append("\n\n===== ").append(path).append(" =====\n\n").append(content == null ? "" : content));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=aiwriter-project-" + projectId + ".txt").body(output.toString());
    }

    @PostMapping(value = "/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> importFile(@RequestAttribute UUID userId, @PathVariable UUID projectId, @RequestPart("file") MultipartFile upload) {
        authorization.requireEdit(userId, projectId);
        if (upload == null || upload.isEmpty()) throw ApiException.badRequest("IMPORT_EMPTY", "Import file is empty");
        if (upload.getSize() > 100_000_000L) throw ApiException.badRequest("IMPORT_TOO_LARGE", "Import is limited to 100 MB");
        String filename = upload.getOriginalFilename() == null ? "import.md" : upload.getOriginalFilename();
        int imported = 0;
        try {
            if (filename.toLowerCase(java.util.Locale.ROOT).endsWith(".zip")) {
                try (ZipInputStream zip = new ZipInputStream(upload.getInputStream(), StandardCharsets.UTF_8)) {
                    ZipEntry entry;
                    while ((entry = zip.getNextEntry()) != null) {
                        if (entry.isDirectory()) continue;
                        String path = ProjectPath.normalize(entry.getName());
                        byte[] content = zip.readNBytes(2_000_001);
                        if (content.length > 2_000_000) throw ApiException.badRequest("CONTENT_TOO_LARGE", "Imported file exceeds 2 MB");
                        files.createOrOverwrite(userId, projectId, new FileCommands.WriteCommand(path, new String(content, StandardCharsets.UTF_8), null));
                        imported++;
                    }
                }
            } else {
                String path = ProjectPath.normalize(filename.replace('\\', '/'));
                files.createOrOverwrite(userId, projectId, new FileCommands.WriteCommand(path, new String(upload.getBytes(), StandardCharsets.UTF_8), null));
                imported = 1;
            }
        } catch (IOException error) {
            throw new ApiException("IMPORT_FAILED", "Could not read import file", org.springframework.http.HttpStatus.BAD_REQUEST);
        }
        return Map.of("imported", imported, "filename", filename);
    }

    private Map<String, String> currentFiles(UUID projectId) {
        Map<String, String> files = new TreeMap<>();
        jdbc.query("select path, content from novel_file_node where project_id = ? and node_type = 'FILE' and deleted_at is null order by path", (rs, row) -> { files.put(rs.getString(1), rs.getString(2)); return null; }, projectId);
        jdbc.query("select file_path, operation, content from project_sync_change c where project_id = ? and server_revision = (select max(server_revision) from project_sync_change x where x.project_id = c.project_id and x.file_path = c.file_path)", (rs, row) -> {
            String path = rs.getString(1);
            if ("DELETE".equals(rs.getString(2))) files.remove(path); else files.put(path, rs.getString(3));
            return null;
        }, projectId);
        return files;
    }
}
