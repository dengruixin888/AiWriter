package com.aiwriter.backend.project.controller;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.aiwriter.backend.vfs.domain.FileCommands;
import com.aiwriter.backend.vfs.service.NovelFileService;
import com.aiwriter.backend.vfs.service.ProjectPath;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}")
public class NovelStructureController {
    private final JdbcTemplate jdbc;
    private final NovelFileService files;
    private final ProjectAuthorizationService authorization;

    public NovelStructureController(JdbcTemplate jdbc, NovelFileService files, ProjectAuthorizationService authorization) {
        this.jdbc = jdbc; this.files = files; this.authorization = authorization;
    }

    @GetMapping("/chapters")
    public List<Map<String, Object>> chapters(@RequestAttribute UUID userId, @PathVariable UUID projectId) { return listFiles(userId, projectId, "正文/"); }

    public record ChapterRequest(@NotBlank String path, String content) { }

    @PostMapping("/chapters")
    @Transactional
    public Map<String, Object> createChapter(@RequestAttribute UUID userId, @PathVariable UUID projectId, @Valid @RequestBody ChapterRequest request) {
        authorization.requireEdit(userId, projectId);
        String path = ProjectPath.normalize(request.path());
        if (!path.startsWith("正文/")) throw ApiException.badRequest("INVALID_CHAPTER_PATH", "Chapter path must be under 正文/");
        var result = files.createOrOverwrite(userId, projectId, new FileCommands.WriteCommand(path, request.content() == null ? "" : request.content(), null));
        return Map.of("path", path, "fileId", result.fileId(), "revision", result.revision(), "changeId", result.changeId());
    }

    @GetMapping("/outlines")
    public List<Map<String, Object>> outlines(@RequestAttribute UUID userId, @PathVariable UUID projectId) {
        authorization.requireView(userId, projectId);
        return jdbc.queryForList("select id, path, name, summary, word_count, revision from novel_file_node where project_id = ? and node_type = 'FILE' and deleted_at is null and (path like '大纲/%' or path like '细纲/%') order by path", projectId);
    }

    @GetMapping("/characters")
    public List<Map<String, Object>> characters(@RequestAttribute UUID userId, @PathVariable UUID projectId) { return listFiles(userId, projectId, "设定/人物/"); }

    @GetMapping("/world")
    public List<Map<String, Object>> world(@RequestAttribute UUID userId, @PathVariable UUID projectId) { return listFiles(userId, projectId, "设定/"); }

    private List<Map<String, Object>> listFiles(UUID userId, UUID projectId, String prefix) {
        authorization.requireView(userId, projectId);
        return jdbc.queryForList("select id, path, name, summary, word_count, revision from novel_file_node where project_id = ? and node_type = 'FILE' and deleted_at is null and path like ? order by path", projectId, prefix + "%");
    }
}
