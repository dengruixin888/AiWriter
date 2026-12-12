package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/diagnostics")
public class DiagnosticsController {
    private final JdbcTemplate jdbc;
    private final String appVersion;

    public DiagnosticsController(JdbcTemplate jdbc, @Value("${spring.application.name:aiwriter-backend}") String appVersion) { this.jdbc = jdbc; this.appVersion = appVersion; }

    @GetMapping
    public Map<String, Object> diagnostics(@RequestAttribute UUID userId) {
        String role = jdbc.query("select role from app_user where id = ?", (rs, row) -> rs.getString(1), userId).stream().findFirst().orElse("USER");
        if (!"ADMIN".equals(role)) throw ApiException.forbidden();
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("application", appVersion); result.put("java", System.getProperty("java.version"));
        result.put("schemaVersion", jdbc.query("select version from flyway_schema_history order by installed_rank desc limit 1", (rs, row) -> rs.getString(1)).stream().findFirst().orElse("unknown"));
        result.put("users", count("app_user")); result.put("projects", count("novel_project")); result.put("files", count("novel_file_node")); result.put("tasks", count("ai_task"));
        result.put("features", Map.of("encryptedProviderKeys", true, "encryptedBackups", true, "sseReplay", true, "billingWebhook", true));
        return result;
    }

    private long count(String table) { Long count = jdbc.queryForObject("select count(*) from " + table, Long.class); return count == null ? 0 : count; }
}
