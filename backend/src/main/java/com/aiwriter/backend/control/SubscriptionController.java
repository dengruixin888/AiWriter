package com.aiwriter.backend.control;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {
    private final JdbcTemplate jdbc;

    public SubscriptionController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping
    public List<Map<String, Object>> list(@RequestAttribute UUID userId) {
        return rows(userId, false);
    }

    @GetMapping("/active")
    public List<Map<String, Object>> active(@RequestAttribute UUID userId) {
        return rows(userId, true);
    }

    @GetMapping("/summary")
    public Map<String, Object> summary(@RequestAttribute UUID userId) {
        List<Map<String, Object>> items = rows(userId, true);
        List<Map<String, Object>> subscriptions = items.stream().map(row -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", row.get("id"));
            item.put("group_name", row.get("group_name"));
            item.put("status", row.get("status"));
            item.put("daily_progress", null);
            item.put("weekly_progress", null);
            item.put("custom_service_enabled", row.get("custom_service_enabled"));
            item.put("expires_at", row.get("expires_at"));
            item.put("days_remaining", daysRemaining(row.get("expires_at")));
            return item;
        }).toList();
        return Map.of("active_count", subscriptions.size(), "subscriptions", subscriptions);
    }

    private List<Map<String, Object>> rows(UUID userId, boolean activeOnly) {
        String statusClause = activeOnly ? " and s.status in ('TRIAL', 'ACTIVE') and (s.expires_at is null or s.expires_at > now())" : "";
        return jdbc.query("select s.user_id, s.plan_id, p.plan_key, p.name, p.custom_model_enabled, s.status, s.started_at, s.expires_at, s.updated_at from user_subscription s join subscription_plan p on p.id = s.plan_id where s.user_id = ?" + statusClause + " order by s.updated_at desc", (rs, row) -> {
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("id", rs.getObject("plan_id"));
            item.put("user_id", rs.getObject("user_id"));
            item.put("group_id", rs.getString("plan_key"));
            item.put("plan_key", rs.getString("plan_key"));
            item.put("group_name", rs.getString("name"));
            item.put("custom_service_enabled", rs.getBoolean("custom_model_enabled"));
            item.put("status", frontendStatus(rs.getString("status")));
            item.put("starts_at", rs.getObject("started_at"));
            item.put("created_at", rs.getObject("started_at"));
            item.put("updated_at", rs.getObject("updated_at"));
            item.put("expires_at", rs.getObject("expires_at"));
            item.put("group", Map.of("name", rs.getString("name"), "description", "AiWriter " + rs.getString("plan_key") + " membership", "platform", "aiwriter"));
            return item;
        }, userId);
    }

    private static String frontendStatus(String status) {
        return switch (status) {
            case "TRIAL", "ACTIVE" -> "active";
            case "EXPIRED" -> "expired";
            case "CANCELLED" -> "revoked";
            default -> "suspended";
        };
    }

    private static Long daysRemaining(Object expiresAt) {
        if (!(expiresAt instanceof java.time.OffsetDateTime expires)) return null;
        return Math.max(0, java.time.Duration.between(java.time.OffsetDateTime.now(), expires).toDays());
    }
}
