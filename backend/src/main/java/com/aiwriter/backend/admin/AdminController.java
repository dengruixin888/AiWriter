package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.transaction.annotation.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin")
public class AdminController {
    private final JdbcTemplate jdbc; private final AuditService audit; private final PasswordEncoder passwords;
    private final AdminAuthorizationService authorization;
    public AdminController(JdbcTemplate jdbc, AuditService audit, PasswordEncoder passwords, AdminAuthorizationService authorization) {
        this.jdbc = jdbc; this.audit = audit; this.passwords = passwords; this.authorization = authorization;
    }

    public record CreateUserRequest(
            @Email @NotBlank String email,
            @NotBlank @Size(min = 8, max = 128) String password,
            String username,
            String notes,
            String role,
            BigDecimal balance,
            Integer concurrency,
            Integer rpm_limit
    ) { }

    @GetMapping("/overview")
    public Map<String, Object> overview(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "overview.view", "team");
        return Map.of("users", count("app_user"), "tasks", count("ai_task"));
    }

    @GetMapping("/users")
    public List<Map<String, Object>> users(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "users.view", "membership");
        return jdbc.queryForList(userListSql() + " order by u.created_at desc");
    }

    @PostMapping("/users")
    @Transactional
    public Map<String, Object> createUser(@RequestAttribute UUID userId, @Valid @RequestBody CreateUserRequest request) {
        authorization.requirePermission(userId, "users.create", "membership");

        String email = request.email().trim().toLowerCase(java.util.Locale.ROOT);
        String role = request.role() == null || request.role().isBlank()
                ? "USER"
                : request.role().trim().toUpperCase(java.util.Locale.ROOT);
        if (!"USER".equals(role)) {
            throw ApiException.badRequest("INVALID_ROLE", "New accounts start as regular users. Staff access requires an approved role assignment.");
        }

        BigDecimal balance = request.balance() == null ? BigDecimal.ZERO : request.balance();
        int concurrency = request.concurrency() == null ? 1 : request.concurrency();
        int rpmLimit = request.rpm_limit() == null ? 0 : request.rpm_limit();
        if (balance.signum() < 0 || concurrency < 0 || rpmLimit < 0) {
            throw ApiException.badRequest("INVALID_USER_LIMIT", "Balance and limits must be non-negative");
        }
        if (!jdbc.query("select id from app_user where email = ?", (rs, row) -> rs.getObject(1), email).isEmpty()) {
            throw ApiException.conflict("EMAIL_EXISTS", "Email already registered");
        }

        UUID createdId = UUID.randomUUID();
        String displayName = request.username() == null || request.username().isBlank()
                ? email
                : request.username().trim();
        String notes = request.notes() == null ? "" : request.notes().trim();
        jdbc.update("insert into app_user(id, email, password_hash, display_name, role, balance, concurrency, rpm_limit, notes, email_verified_at) values (?, ?, ?, ?, ?, ?, ?, ?, ?, now())",
                createdId, email, passwords.encode(request.password()), displayName, role, balance, concurrency, rpmLimit, notes);
        jdbc.update("insert into user_subscription(user_id, plan_id, status) select ?, id, 'ACTIVE' from subscription_plan where plan_key = 'free'", createdId);
        audit.record("ADMIN_USER_CREATE", userId, null, createdId, Map.of("email", email, "role", role));

        return jdbc.queryForMap(userListSql() + " where u.id = ?", createdId);
    }

    @GetMapping("/audit")
    public List<Map<String, Object>> audit(@RequestAttribute UUID userId, @RequestParam(defaultValue = "100") int limit) {
        authorization.requirePermission(userId, "audit.view", "team");
        return jdbc.queryForList("select id, actor_id, action, created_at from audit_log where workspace_id is null and project_id is null and action like 'ADMIN_%' order by created_at desc limit ?", Math.max(1, Math.min(500, limit)));
    }

    @GetMapping("/plans")
    public List<Map<String, Object>> plans(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "membership.view", "membership");
        return jdbc.queryForList("select id, plan_key, name, custom_model_enabled, max_devices, enabled from subscription_plan where plan_key in ('free', 'svip') order by case plan_key when 'free' then 0 else 1 end");
    }

    @GetMapping("/projects")
    public List<Map<String, Object>> projects(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "diagnostics.view", "team");
        // Personal manuscripts are private to authors and are never listed in the admin console.
        return List.of();
    }

    @GetMapping("/tasks")
    public List<Map<String, Object>> tasks(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "tasks.view", "ai_service");
        boolean canAssign = authorization.hasPermission(userId, "tasks.assign", "ai_service");
        String sql = """
                select t.id, t.task_type, t.status, t.error_code, t.created_at, t.updated_at,
                       a.assignee_user_id, u.display_name as assignee_name, a.assigned_at
                  from ai_task t
                  left join admin_task_assignment a on a.task_id = t.id
                  left join app_user u on u.id = a.assignee_user_id
                """ + (canAssign ? "" : " where a.assignee_user_id = ?") + " order by t.created_at desc limit 200";
        if (canAssign) return jdbc.queryForList(sql);
        return jdbc.queryForList(sql, userId);
    }

    @GetMapping("/backups")
    public List<Map<String, Object>> backups(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "diagnostics.view", "team");
        // Backup manifests describe private writing libraries and are excluded from admin views.
        return List.of();
    }

    @GetMapping("/settings")
    public Map<String, Object> settings(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "diagnostics.view", "team");
        return Map.of("product", "AiWriter", "version", "2.2.0", "storage", "postgresql", "features", Map.of("customService", true, "skills", true, "billing", false));
    }

    @PatchMapping("/users/{targetUserId}/plan")
    @Transactional
    public void changePlan(@RequestAttribute UUID userId, @PathVariable UUID targetUserId, @RequestBody Map<String, String> request) {
        authorization.requirePermission(userId, "membership.change", "membership"); String planKey = request.get("planKey"); String status = request.getOrDefault("status", "ACTIVE");
        String normalizedPlanKey = planKey == null ? "" : planKey.trim().toLowerCase(java.util.Locale.ROOT);
        if (!List.of("free", "svip").contains(normalizedPlanKey) || !"ACTIVE".equalsIgnoreCase(status)) throw ApiException.badRequest("INVALID_SUBSCRIPTION", "Only active free or SVIP membership is available");
        if (jdbc.query("select id from app_user where id = ?", (rs, row) -> rs.getObject(1), targetUserId).isEmpty()) throw ApiException.notFound("User not found");
        jdbc.update("insert into user_subscription(user_id, plan_id, status) select ?, id, 'ACTIVE' from subscription_plan where plan_key = ? on conflict(user_id) do update set plan_id = excluded.plan_id, status = 'ACTIVE', expires_at = null, updated_at = now()", targetUserId, normalizedPlanKey);
        audit.record("ADMIN_PLAN_CHANGE", userId, null, targetUserId, Map.of("planKey", normalizedPlanKey, "status", "ACTIVE"));
    }

    @DeleteMapping("/users/{targetUserId}")
    @Transactional
    public Map<String, Object> deleteUser(@RequestAttribute UUID userId, @PathVariable UUID targetUserId) {
        authorization.requirePermission(userId, "users.delete", "membership");
        if (authorization.isAdmin(targetUserId)) throw ApiException.forbidden();
        if (userId.equals(targetUserId)) {
            throw ApiException.badRequest("CANNOT_DELETE_SELF", "不能删除当前登录的管理员账号");
        }
        if (jdbc.query("select id from app_user where id = ?", (rs, row) -> rs.getObject(1), targetUserId).isEmpty()) {
            throw ApiException.notFound("用户不存在");
        }

        jdbc.update("delete from auth_action_token where user_id = ?", targetUserId);
        jdbc.update("delete from refresh_token where user_id = ?", targetUserId);
        jdbc.update("delete from device_session where user_id = ?", targetUserId);
        jdbc.update("delete from entitlement_lease where user_id = ?", targetUserId);
        jdbc.update("delete from user_subscription where user_id = ?", targetUserId);
        jdbc.update("delete from user_skill_install where user_id = ?", targetUserId);
        jdbc.update("delete from skill_import_session where created_by = ?", targetUserId);
        jdbc.update("delete from backup_manifest where user_id = ?", targetUserId);
        jdbc.update("delete from conversation_session where created_by = ?", targetUserId);
        jdbc.update("delete from ai_eval_event where user_id = ?", targetUserId);
        jdbc.update("delete from ai_usage_event where user_id = ?", targetUserId);
        jdbc.update("delete from ai_trace_event where user_id = ?", targetUserId);
        jdbc.update("delete from project_memory_item where created_by = ?", targetUserId);
        jdbc.update("delete from agent_run_snapshot where owner_user_id = ?", targetUserId);
        jdbc.update("delete from agent_run where lease_user_id = ? or updated_by = ?", targetUserId, targetUserId);
        jdbc.update("delete from agent_plan where created_by = ?", targetUserId);
        jdbc.update("delete from ai_task where created_by = ?", targetUserId);
        jdbc.update("delete from project_sync_change where created_by = ?", targetUserId);
        jdbc.update("delete from novel_file_history where actor_id = ?", targetUserId);
        jdbc.update("delete from novel_file_node where created_by = ? or updated_by = ?", targetUserId, targetUserId);
        jdbc.update("delete from project_change_log where actor_id = ?", targetUserId);
        jdbc.update("delete from novel_project_member where user_id = ?", targetUserId);
        jdbc.update("delete from novel_project where created_by = ?", targetUserId);
        jdbc.update("delete from workspace_member where user_id = ?", targetUserId);
        jdbc.update("delete from workspace where created_by = ?", targetUserId);
        jdbc.update("delete from audit_log where actor_id = ?", targetUserId);
        jdbc.update("delete from app_user where id = ?", targetUserId);

        audit.record("ADMIN_USER_DELETE", userId, null, targetUserId, Map.of("deletedUserId", targetUserId));
        return Map.of("message", "User deleted successfully");
    }

    private String userListSql() {
        return """
                select u.id, u.email, u.display_name, u.role, u.balance, u.concurrency, u.rpm_limit, u.notes,
                       'active' account_status,
                       coalesce(active_sub.plan_key, 'free') plan_key,
                       coalesce(active_sub.status, 'ACTIVE') plan_status,
                       coalesce(active_sub.custom_model_enabled, false) custom_model_enabled,
                       u.created_at, u.updated_at
                  from app_user u
                  left join lateral (
                      select p.plan_key, s.status, p.custom_model_enabled
                        from user_subscription s
                        join subscription_plan p on p.id = s.plan_id
                       where s.user_id = u.id
                         and s.status in ('TRIAL', 'ACTIVE')
                         and (s.expires_at is null or s.expires_at > now())
                       order by s.updated_at desc
                       limit 1
                  ) active_sub on true
                """;
    }
    private long count(String table) { Long count = jdbc.queryForObject("select count(*) from " + table, Long.class); return count == null ? 0 : count; }
}
