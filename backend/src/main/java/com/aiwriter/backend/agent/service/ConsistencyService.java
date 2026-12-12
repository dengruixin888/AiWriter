package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class ConsistencyService {
    private final JdbcTemplate jdbc;
    private final ProjectAuthorizationService authorization;

    public ConsistencyService(JdbcTemplate jdbc, ProjectAuthorizationService authorization) {
        this.jdbc = jdbc;
        this.authorization = authorization;
    }

    public Map<String, Object> checkMemoryConflicts(UUID userId, UUID projectId, int limit) {
        authorization.requireView(userId, projectId);
        int bounded = Math.max(1, Math.min(100, limit));
        List<Map<String, Object>> rows = jdbc.queryForList("select id, kind, subject, predicate, object_value, content, confidence, source_path, source_revision, updated_at from project_memory_item where project_id = ? and status = 'CONFIRMED' and subject is not null and predicate is not null and object_value is not null order by subject, predicate, confidence desc, updated_at desc", projectId);
        Map<String, List<Map<String, Object>>> grouped = new LinkedHashMap<>();
        for (Map<String, Object> row : rows) {
            String key = String.valueOf(row.get("subject")).trim().toLowerCase(java.util.Locale.ROOT) + "\u001f" + String.valueOf(row.get("predicate")).trim().toLowerCase(java.util.Locale.ROOT);
            grouped.computeIfAbsent(key, ignored -> new ArrayList<>()).add(row);
        }
        List<Map<String, Object>> conflicts = new ArrayList<>();
        grouped.forEach((key, values) -> {
            java.util.LinkedHashSet<String> objects = new java.util.LinkedHashSet<>();
            values.forEach(value -> objects.add(String.valueOf(value.get("object_value")).trim()));
            if (objects.size() > 1) {
                Map<String, Object> conflict = new LinkedHashMap<>();
                conflict.put("subject", values.get(0).get("subject"));
                conflict.put("predicate", values.get(0).get("predicate"));
                conflict.put("values", objects);
                conflict.put("items", values.subList(0, Math.min(values.size(), bounded)));
                conflicts.add(conflict);
            }
        });
        if (conflicts.size() > bounded) return Map.of("conflicts", conflicts.subList(0, bounded), "checkedItems", rows.size());
        return Map.of("conflicts", conflicts, "checkedItems", rows.size());
    }
}
