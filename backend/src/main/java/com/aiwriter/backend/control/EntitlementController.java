package com.aiwriter.backend.control;

import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/entitlements")
public class EntitlementController {
    private final JdbcTemplate jdbc;
    public EntitlementController(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @PostMapping("/custom-model/access")
    public Map<String, Object> customModelAccess(@RequestAttribute UUID userId) {
        Boolean allowed = jdbc.queryForObject("""
                select exists (
                    select 1
                      from user_subscription s
                      join subscription_plan p on p.id = s.plan_id
                     where s.user_id = ?
                       and p.enabled = true
                       and p.custom_model_enabled = true
                       and s.status in ('TRIAL', 'ACTIVE')
                       and (s.expires_at is null or s.expires_at > now())
                )
                """, Boolean.class, userId);
        if (!Boolean.TRUE.equals(allowed)) throw new ApiException("CUSTOM_MODEL_NOT_INCLUDED", "Current subscription does not include custom models", org.springframework.http.HttpStatus.FORBIDDEN);
        return Map.of("allowed", true, "capability", "custom_model");
    }

    @GetMapping
    public Map<String, Object> current(@RequestAttribute UUID userId) {
        return jdbc.query("select p.plan_key, p.name, p.custom_model_enabled, case when s.expires_at is not null and s.expires_at <= now() then 'EXPIRED' else s.status end, s.expires_at from user_subscription s join subscription_plan p on p.id = s.plan_id where s.user_id = ? order by s.updated_at desc limit 1", (rs, row) -> Map.<String, Object>of("planKey", rs.getString(1), "name", rs.getString(2), "customModelEnabled", rs.getBoolean(3), "status", rs.getString(4), "expiresAt", rs.getObject(5) == null ? "" : rs.getObject(5)), userId).stream().findFirst().orElse(Map.of("planKey", "free", "name", "免费会员", "customModelEnabled", false, "status", "ACTIVE", "expiresAt", ""));
    }
}
