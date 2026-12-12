package com.aiwriter.backend.vfs.controller;

import com.aiwriter.backend.vfs.domain.FileCommands;
import com.aiwriter.backend.vfs.domain.FileContentResponse;
import com.aiwriter.backend.vfs.domain.FileMutationResult;
import com.aiwriter.backend.vfs.domain.FileTreeNode;
import com.aiwriter.backend.vfs.service.NovelFileService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import jakarta.validation.Valid;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/files")
public class NovelFileController {
    private final NovelFileService files; private final ProjectAuthorizationService authorization;
    private final JdbcTemplate jdbc;

    public NovelFileController(NovelFileService files, JdbcTemplate jdbc, ProjectAuthorizationService authorization) { this.files = files; this.jdbc = jdbc; this.authorization = authorization; }

    @GetMapping("/tree")
    public List<FileTreeNode> tree(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                   @RequestParam(required = false) String directory) {
        return files.getTree(userId, projectId, directory);
    }

    @PostMapping("/read")
    public List<FileContentResponse> read(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                          @Valid @RequestBody FileCommands.ReadFilesCommand command) {
        return files.readFiles(userId, projectId, command.paths());
    }

    @PutMapping
    public FileMutationResult write(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                    @Valid @RequestBody FileCommands.WriteCommand command) {
        return files.createOrOverwrite(userId, projectId, command);
    }

    @PostMapping("/patch")
    public FileMutationResult patch(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                    @Valid @RequestBody FileCommands.PatchCommand command) {
        return files.patch(userId, projectId, command);
    }

    @DeleteMapping
    public FileMutationResult delete(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                     @Valid @RequestBody FileCommands.DeleteCommand command) {
        return files.softDelete(userId, projectId, command);
    }

    @PostMapping("/rollback")
    public FileMutationResult rollback(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                       @Valid @RequestBody FileCommands.RollbackCommand command) {
        return files.rollback(userId, projectId, command);
    }

    @GetMapping("/{fileId}/history")
    public List<Map<String, Object>> history(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                             @PathVariable UUID fileId) {
        authorization.requireView(userId, projectId);
        jdbc.query("select id from novel_file_node where id = ? and project_id = ?", (rs, row) -> rs.getObject(1), fileId).stream().findFirst().orElseThrow(() -> new com.aiwriter.backend.common.ApiException("NOT_FOUND", "File not found", org.springframework.http.HttpStatus.NOT_FOUND));
        return jdbc.queryForList("select id, operation, revision_before, revision_after, diff_summary, actor_id, created_at from novel_file_history where project_id = ? and file_id = ? order by created_at desc", projectId, fileId);
    }
}
