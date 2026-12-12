package com.aiwriter.backend.project.controller;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/projects/{projectId}/search")
public class ProjectSearchController {
    private final JdbcTemplate jdbc;
    private final ProjectAuthorizationService authorization;

    public ProjectSearchController(JdbcTemplate jdbc, ProjectAuthorizationService authorization) {
        this.jdbc = jdbc;
        this.authorization = authorization;
    }

    @GetMapping("/files")
    public List<Map<String, Object>> files(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                           @RequestParam String q, @RequestParam(defaultValue = "100") int limit) {
        authorization.requireView(userId, projectId);
        String query = normalize(q);
        return jdbc.queryForList("select id, path, name, summary, word_count, left(content, 240) snippet, revision from novel_file_node where project_id = ? and deleted_at is null and node_type = 'FILE' and (name ilike ? or content ilike ?) order by path limit ?",
                projectId, "%" + query + "%", "%" + query + "%", boundedLimit(limit));
    }

    @GetMapping("/messages")
    public List<Map<String, Object>> messages(@RequestAttribute UUID userId, @PathVariable UUID projectId,
                                              @RequestParam String q, @RequestParam(defaultValue = "100") int limit) {
        authorization.requireView(userId, projectId);
        String query = normalize(q);
        return jdbc.queryForList("select m.id, m.session_id, s.title, m.role, left(m.content, 400) snippet, m.created_at from conversation_message m join conversation_session s on s.id = m.session_id where s.project_id = ? and m.content ilike ? order by m.created_at desc limit ?",
                projectId, "%" + query + "%", boundedLimit(limit));
    }

    private String normalize(String value) {
        if (value == null || value.isBlank() || value.length() > 200) throw ApiException.badRequest("INVALID_QUERY", "Search query must contain 1-200 characters");
        return value.trim();
    }

    private int boundedLimit(int limit) { return Math.max(1, Math.min(200, limit)); }
}
