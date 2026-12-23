package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/access")
public class AdminAccessController {
    private static final Set<String> SCOPES = Set.of("*", "support", "ai_service", "community", "membership", "skills", "prompts", "team");
    private static final Set<String> METRICS = Set.of("members", "points", "cost", "revenue", "requests");
    private static final List<Map<String, String>> PERMISSIONS = List.of(
            permission("overview.view", "查看账号和任务总数", "team"),
            permission("support.view","查看负责的工单","support"),
            permission("support.assign","分派工单","support"),
            permission("support.reply","回复工单","support"),
            permission("support.compensate","申请工单补偿","support"),
            permission("billing.products","申请调整套餐和充值包","membership"),
            permission("community.assign","分派社区举报","community"),
            permission("tasks.view", "查看任务", "ai_service"),
            permission("tasks.assign", "分派任务", "ai_service"),
            permission("users.view", "查看用户", "membership"),
            permission("users.create", "创建用户", "membership"),
            permission("users.delete", "删除用户", "membership"),
            permission("membership.view", "查看会员与订单", "membership"),
            permission("membership.change", "调整会员", "membership"),
            permission("billing.view", "查看积分与计费", "membership"),
            permission("billing.refund.request", "申请退款", "membership"),
            permission("billing.points.adjust", "申请积分调整", "membership"),
            permission("models.view", "查看平台模型价格", "ai_service"),
            permission("models.price.request", "申请模型调价", "ai_service"),
            permission("models.routing.change", "切换服务线路", "ai_service"),
            permission("skills.view", "查看技能", "skills"),
            permission("skills.edit", "编辑技能", "skills"),
            permission("skills.publish", "发布技能", "skills"),
            permission("prompts.view", "查看提示词", "prompts"),
            permission("prompts.edit", "编辑提示词", "prompts"),
            permission("prompts.publish", "发布提示词", "prompts"),
            permission("community.moderate", "处理社区举报", "community"),
            permission("community.recommend", "管理社区推荐", "community"),
            permission("roles.manage", "管理角色与人员权限", "team"),
            permission("approvals.review", "复核权限与业务申请", "team"),
            permission("audit.view", "查看管理审计", "team"),
            permission("diagnostics.view", "查看系统诊断", "team")
    );

    private final StudioActions actions;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final AuditService audit;
    private final AdminAuthorizationService authorization;

    public AdminAccessController(JdbcTemplate jdbc, ObjectMapper mapper, AuditService audit,
                                 AdminAuthorizationService authorization, StudioActions actions) {
        this.actions=actions;
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.audit = audit;
        this.authorization = authorization;
    }

    public record ScopedPermission(
            @NotBlank @Size(max = 100) String permissionKey,
            @NotBlank @Size(max = 64) String scopeKey) { }
    public record ScopedMetric(
            @NotBlank @Size(max = 64) String metricKey,
            @NotBlank @Size(max = 64) String scopeKey) { }
    public record RoleSaveRequest(
            UUID roleId,
            @NotBlank @Pattern(regexp = "^[a-z][a-z0-9_]{1,63}$") String roleKey,
            @NotBlank @Size(max = 120) String name,
            @Size(max = 100) List<@Valid ScopedPermission> permissions,
            @Size(max = 100) List<@Valid ScopedMetric> metrics,
            @NotBlank @Size(max = 500) String reason) { }
    public record RoleAssignmentRequest(
            @NotNull UUID userId,
            UUID roleId,
            @NotBlank @Size(max = 500) String reason) { }
    public record DecisionRequest(
            @NotBlank @Pattern(regexp = "APPROVE|REJECT") String decision,
            @Size(max = 500) String note) { }

    @PostMapping("/changes")
    @Transactional
    public Map<String,Object> change(@RequestAttribute UUID userId,@RequestBody StudioActions.Change change) {
        authorization.requireAdmin(userId);
        var proposal=actions.prepare(userId,change);
        UUID id=createRequest(change.action(),proposal.target(),userId,proposal.data(),change.reason());
        audit.record("ADMIN_"+change.action()+"_REQUEST",userId,null,id,Map.of("target",proposal.target()));
        return requestSummary(id);
    }

    @GetMapping("/permissions")
    public List<Map<String, String>> permissions(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "roles.manage", "team");
        return PERMISSIONS;
    }

    @GetMapping("/me")
    public Map<String, Object> currentAccess(@RequestAttribute UUID userId) {
        authorization.requireAdmin(userId);
        List<Map<String, String>> metrics = jdbc.query("""
                select distinct metric_key, scope_key from admin_role_metric
                 where role_id in (select m.role_id from admin_role_member m join admin_role r on m.role_id=r.id and r.active where m.user_id = ?)
                 order by metric_key, scope_key
                """, (rs, row) -> Map.of("metricKey", rs.getString(1), "scopeKey", rs.getString(2)), userId);
        return Map.of(
                "userId",userId, "catalog",PERMISSIONS,
                "rootAdmin", authorization.isRootAdmin(userId),
                "permissions", authorization.permissionKeys(userId),
                "metrics", authorization.isRootAdmin(userId)
                        ? METRICS.stream().map(key -> Map.of("metricKey", key, "scopeKey", "*")).toList()
                        : metrics);
    }

    @GetMapping("/roles")
    public List<Map<String, Object>> roles(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "roles.manage", "team");
        List<Map<String,Object>> roles=jdbc.queryForList("""
                select id,role_key as "roleKey",name,active,created_at as "createdAt",updated_at as "updatedAt" from admin_role order by name
                """);
        for(var query : Map.of(
                "permissions","select role_id,permission_key as \"permissionKey\",scope_key as \"scopeKey\" from admin_role_permission",
                "metrics","select role_id,metric_key as \"metricKey\",scope_key as \"scopeKey\" from admin_role_metric",
                "members","select m.role_id,u.id,u.display_name as \"displayName\",u.email from admin_role_member m join app_user u on u.id=m.user_id").entrySet()) {
            var rows=jdbc.queryForList(query.getValue()).stream().collect(java.util.stream.Collectors.groupingBy(row->row.get("role_id")));
            for(var role:roles) role.put(query.getKey(),rows.getOrDefault(role.get("id"),List.of()));
        }
        return roles;
    }

    @GetMapping("/members")
    public List<Map<String, Object>> members(@RequestAttribute UUID userId,
                                             @RequestParam(defaultValue = "") String q,
                                             @RequestParam(defaultValue = "200") int limit) {
        authorization.requirePermission(userId, "roles.manage", "team");
        int safeLimit = Math.max(1, Math.min(500, limit));
        String term = "%" + q.trim().toLowerCase(java.util.Locale.ROOT) + "%";
        return jdbc.query("""
                select u.id, u.email, u.display_name, u.role as account_role,
                       m.role_id, r.name as admin_role_name
                  from app_user u
                  left join admin_role_member m on m.user_id = u.id
                  left join admin_role r on r.id = m.role_id
                 where lower(u.email) like ? or lower(u.display_name) like ?
                 order by u.created_at desc, u.id
                 limit ?
                """, (rs, row) -> {
            Map<String, Object> member = new LinkedHashMap<>();
            member.put("id", rs.getObject("id", UUID.class));
            member.put("email", rs.getString("email"));
            member.put("displayName", rs.getString("display_name"));
            member.put("accountRole", rs.getString("account_role"));
            member.put("roleId", rs.getObject("role_id", UUID.class));
            member.put("adminRoleName", rs.getString("admin_role_name"));
            return member;
        }, term, term, safeLimit);
    }

    @PostMapping("/role-requests")
    @Transactional
    public Map<String, Object> requestRoleChange(@RequestAttribute UUID userId,
                                                 @Valid @RequestBody RoleSaveRequest request) {
        authorization.requirePermission(userId, "roles.manage", "team");
        validateRoleRequest(request);
        UUID roleId = request.roleId() == null ? UUID.randomUUID() : request.roleId();
        boolean exists = !jdbc.query("select 1 from admin_role where id = ?", (rs, row) -> rs.getInt(1), roleId).isEmpty();
        if ((request.roleId() != null) != exists) throw ApiException.notFound("Role not found");
        if (!jdbc.query("select 1 from admin_role where role_key = ? and id <> ?", (rs, row) -> rs.getInt(1), request.roleKey(), roleId).isEmpty()) {
            throw ApiException.conflict("ROLE_KEY_EXISTS", "Role key is already in use");
        }
        if (hasPending("ROLE_SAVE", roleId)) throw ApiException.conflict("APPROVAL_PENDING", "A role change is already awaiting review");

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("roleId", roleId);
        payload.put("roleKey", request.roleKey().trim());
        payload.put("name", request.name().trim());
        payload.put("permissions", request.permissions() == null ? List.of() : request.permissions());
        payload.put("metrics", request.metrics() == null ? List.of() : request.metrics());
        UUID requestId = createRequest("ROLE_SAVE", roleId, userId, payload, request.reason());
        audit.record("ADMIN_ROLE_CHANGE_REQUEST", userId, null, requestId,
                Map.of("roleId", roleId.toString(), "roleKey", request.roleKey().trim()));
        return requestSummary(requestId);
    }

    @PostMapping("/assignment-requests")
    @Transactional
    public Map<String, Object> requestRoleAssignment(@RequestAttribute UUID userId,
                                                     @Valid @RequestBody RoleAssignmentRequest request) {
        authorization.requirePermission(userId, "roles.manage", "team");
        if (jdbc.query("select 1 from app_user where id = ?", (rs, row) -> rs.getInt(1), request.userId()).isEmpty()) {
            throw ApiException.notFound("User not found");
        }
        if (request.roleId() != null && jdbc.query("select 1 from admin_role where id = ? and active", (rs, row) -> rs.getInt(1), request.roleId()).isEmpty()) {
            throw ApiException.notFound("Role not found");
        }
        if (hasPending("ROLE_ASSIGN", request.userId())) throw ApiException.conflict("APPROVAL_PENDING", "A role assignment is already awaiting review");
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("account",jdbc.queryForObject("select email from app_user where id=?",String.class,request.userId()));
        if (request.roleId()!=null) payload.put("name",jdbc.queryForObject("select name from admin_role where id=?",String.class,request.roleId()));
        payload.put("userId", request.userId());
        payload.put("roleId", request.roleId());
        UUID requestId = createRequest("ROLE_ASSIGN", request.userId(), userId, payload, request.reason());
        audit.record("ADMIN_ROLE_ASSIGNMENT_REQUEST", userId, null, requestId,
                Map.of("targetUserId", request.userId().toString(), "roleId", request.roleId() == null ? "" : request.roleId().toString()));
        return requestSummary(requestId);
    }

    @GetMapping("/approvals")
    public List<Map<String, Object>> approvals(@RequestAttribute UUID userId,
                                              @RequestParam(defaultValue = "PENDING") String status,
                                              @RequestParam(defaultValue = "100") int limit,
                                              @RequestParam(defaultValue = "false") boolean mine) {
        authorization.requireAdmin(userId);
        List<String> reviewScopes = List.of("team", "support", "ai_service", "community", "membership", "skills", "prompts")
                .stream().filter(scope -> authorization.hasPermission(userId, "approvals.review", scope)).toList();
        if (!mine && reviewScopes.isEmpty()) throw ApiException.forbidden();
        String normalized = status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!Set.of("PENDING", "APPROVED", "REJECTED", "ALL").contains(normalized)) {
            throw ApiException.badRequest("INVALID_APPROVAL_STATUS", "Approval status is invalid");
        }
        int safeLimit = Math.max(1, Math.min(300, limit));
        String statusFilter = normalized.equals("ALL") ? "" : "and a.status = ?";
        List<String> actionFilters = new java.util.ArrayList<>();
        if (reviewScopes.contains("team")) actionFilters.add("a.action_type in ('ROLE_SAVE', 'ROLE_ASSIGN')");
        if (reviewScopes.contains("support")) actionFilters.add("a.action_type like 'SUPPORT_%'");
        if (reviewScopes.contains("ai_service")) actionFilters.add("a.action_type like 'MODEL_%'");
        if (reviewScopes.contains("community")) actionFilters.add("a.action_type like 'COMMUNITY_%'");
        if (reviewScopes.contains("membership")) actionFilters.add("a.action_type in ('REFUND_REQUEST', 'POINT_ADJUST','PLAN_PRICE','TOPUP_PRICE')");
        if (reviewScopes.contains("skills")) actionFilters.add("a.action_type like 'SKILL_%'");
        if (reviewScopes.contains("prompts")) actionFilters.add("a.action_type like 'PROMPT_%'");
        String actionFilter = "and (" + String.join(" or ", actionFilters) + ")";
        String sql = """
                select a.id, a.action_type, a.target_id, a.requested_by, requester.display_name as requester_name,
                       requester.email as requester_email, a.payload::text as payload, a.reason, a.status,
                       a.reviewed_by, reviewer.display_name as reviewer_name, a.review_note, a.reviewed_at, a.created_at
                  from admin_approval_request a
                  join app_user requester on requester.id = a.requested_by
                  left join app_user reviewer on reviewer.id = a.reviewed_by
                 where true
                """ + actionFilter + " " + statusFilter + " order by case when a.status = 'PENDING' then 0 else 1 end, a.created_at desc limit ?";
        if (mine) {
            sql=sql.replace(actionFilter,"and a.requested_by = ?");
            return normalized.equals("ALL") ? jdbc.query(sql,(rs,row)->mapApproval(rs),userId,safeLimit)
                    : jdbc.query(sql,(rs,row)->mapApproval(rs),userId,normalized,safeLimit);
        }
        return normalized.equals("ALL")
                ? jdbc.query(sql, (rs, row) -> mapApproval(rs), safeLimit)
                : jdbc.query(sql, (rs, row) -> mapApproval(rs), normalized, safeLimit);
    }

    @PostMapping("/approvals/{requestId}/decision")
    @Transactional
    public Map<String, Object> decide(@RequestAttribute UUID userId, @PathVariable UUID requestId,
                                      @Valid @RequestBody DecisionRequest request) {
        authorization.requireAdmin(userId);
        Map<String, Object> current = jdbc.query("""
                select id, action_type, target_id, requested_by, payload::text as payload, status
                  from admin_approval_request where id = ? for update
                """, (rs, row) -> {
            Map<String, Object> rowMap = new LinkedHashMap<>();
            rowMap.put("id", rs.getObject("id", UUID.class));
            rowMap.put("actionType", rs.getString("action_type"));
            rowMap.put("targetId", rs.getObject("target_id", UUID.class));
            rowMap.put("requestedBy", rs.getObject("requested_by", UUID.class));
            rowMap.put("payload", rs.getString("payload"));
            rowMap.put("status", rs.getString("status"));
            return rowMap;
        }, requestId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Approval request not found"));
        if (!"PENDING".equals(current.get("status"))) throw ApiException.conflict("APPROVAL_ALREADY_DECIDED", "Approval request is no longer pending");
        if (userId.equals(current.get("requestedBy"))) throw ApiException.forbidden();
        String decision = request.decision().toUpperCase(java.util.Locale.ROOT);
        String note = request.note() == null ? "" : request.note().trim();
        if (decision.equals("REJECT") && note.isBlank()) throw ApiException.badRequest("REJECTION_REASON_REQUIRED", "A rejection reason is required");

        String actionType = (String) current.get("actionType");
        String approvalScope = approvalScope(actionType);
        if (approvalScope == null) throw ApiException.conflict("UNSUPPORTED_APPROVAL", "This request type cannot be approved here");
        authorization.requirePermission(userId, "approvals.review", approvalScope);

        if (decision.equals("APPROVE")) {
            JsonNode payload = readPayload((String) current.get("payload"));
            if (actionType.startsWith("ROLE_")) {
                jdbc.execute("select pg_advisory_xact_lock(hashtext('admin-role-changes'))");
                authorization.requirePermission(userId,"approvals.review","team");
                authorization.requirePermission((UUID)current.get("requestedBy"),"roles.manage","team");
            }
            switch (actionType) {
                case "ROLE_SAVE" -> {
                    if (!jdbc.query("select 1 from admin_role_member where user_id = ? and role_id = ?",
                            (rs, row) -> rs.getInt(1), userId, current.get("targetId")).isEmpty()) {
                        throw ApiException.forbidden();
                    }
                    applyRoleSave((UUID) current.get("requestedBy"), payload, (UUID) current.get("targetId"));
                }
                case "ROLE_ASSIGN" -> {
                    if (userId.equals(UUID.fromString(payload.path("userId").asText()))) throw ApiException.forbidden();
                    applyRoleAssignment(userId, payload, (UUID) current.get("targetId"));
                }
                default -> actions.apply(requestId,(UUID)current.get("targetId"),(UUID)current.get("requestedBy"),actionType,payload);
            }
        }

        jdbc.update("update admin_approval_request set status = ?, reviewed_by = ?, review_note = ?, reviewed_at = now() where id = ?",
                decision.equals("APPROVE") ? "APPROVED" : "REJECTED", userId, note, requestId);
        audit.record(decision.equals("APPROVE") ? "ADMIN_APPROVAL_APPROVED" : "ADMIN_APPROVAL_REJECTED",
                userId, null, requestId, Map.of("actionType", current.get("actionType"), "note", note));
        return requestSummary(requestId);
    }

    private void validateRoleRequest(RoleSaveRequest request) {
        List<ScopedPermission> permissions = request.permissions() == null ? List.of() : request.permissions();
        List<ScopedMetric> metrics = request.metrics() == null ? List.of() : request.metrics();
        Set<String> allowedPermissionKeys = PERMISSIONS.stream().map(p -> p.get("key")).collect(java.util.stream.Collectors.toSet());
        for (ScopedPermission grant : permissions) {
            if (grant==null || !allowedPermissionKeys.contains(grant.permissionKey()) || !SCOPES.contains(grant.scopeKey())
                    || !(grant.scopeKey().equals("*") || grant.permissionKey().equals("approvals.review") ||
                    PERMISSIONS.stream().anyMatch(p -> p.get("key").equals(grant.permissionKey()) && p.get("scope").equals(grant.scopeKey())))) {
                throw ApiException.badRequest("INVALID_ROLE_PERMISSION", "Role permission or scope is invalid");
            }
        }
        for (ScopedMetric metric : metrics) {
            if (metric==null || !METRICS.contains(metric.metricKey()) || !Set.of("*",Set.of("members","revenue").contains(metric.metricKey())?"membership":"ai_service").contains(metric.scopeKey())) {
                throw ApiException.badRequest("INVALID_ROLE_METRIC", "Role metric or scope is invalid");
            }
        }
        if (permissions.isEmpty() && metrics.isEmpty()) throw ApiException.badRequest("EMPTY_ROLE", "Choose at least one permission or metric");
    }

    private UUID createRequest(String actionType, UUID targetId, UUID requestedBy,
                               Map<String, Object> payload, String reason) {
        try {
            UUID id = UUID.randomUUID();
            jdbc.update("insert into admin_approval_request(id, action_type, target_id, requested_by, payload, reason) values (?, ?, ?, ?, ?::jsonb, ?)",
                    id, actionType, targetId, requestedBy, mapper.writeValueAsString(payload), reason.trim());
            return id;
        } catch (DataIntegrityViolationException exception) {
            throw ApiException.conflict("APPROVAL_PENDING", "A matching request is already awaiting review");
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException("Approval payload cannot be serialized", exception);
        }
    }

    private boolean hasPending(String actionType, UUID targetId) {
        return !jdbc.query("select 1 from admin_approval_request where action_type = ? and target_id = ? and status = 'PENDING'",
                (rs, row) -> rs.getInt(1), actionType, targetId).isEmpty();
    }

    private String approvalScope(String actionType) {
        if (Set.of("ROLE_SAVE", "ROLE_ASSIGN").contains(actionType)) return "team";
        if (actionType.startsWith("MODEL_")) return "ai_service";
        if (actionType.startsWith("SUPPORT_")) return "support";
        if (actionType.startsWith("COMMUNITY_")) return "community";
        if (Set.of("REFUND_REQUEST", "POINT_ADJUST","PLAN_PRICE","TOPUP_PRICE").contains(actionType)) return "membership";
        if (actionType.startsWith("SKILL_")) return "skills";
        if (actionType.startsWith("PROMPT_")) return "prompts";
        return null;
    }

    private void applyRoleSave(UUID requestedBy, JsonNode payload, UUID targetId) {
        UUID roleId = UUID.fromString(payload.path("roleId").asText());
        if (!roleId.equals(targetId)) throw ApiException.badRequest("INVALID_ROLE_REQUEST", "Role request target does not match");
        String roleKey = payload.path("roleKey").asText().trim();
        String name = payload.path("name").asText().trim();
        if (!roleKey.matches("^[a-z][a-z0-9_]{1,63}$") || name.isBlank() || name.length() > 120) {
            throw ApiException.badRequest("INVALID_ROLE_REQUEST", "Role details are invalid");
        }
        if (!jdbc.query("select 1 from admin_role where role_key = ? and id <> ?", (rs, row) -> rs.getInt(1), roleKey, roleId).isEmpty()) {
            throw ApiException.conflict("ROLE_KEY_EXISTS", "Role key is already in use");
        }
        int updated = jdbc.update("update admin_role set role_key = ?, name = ?, active = true, updated_at = now() where id = ?",
                roleKey, name, roleId);
        if (updated == 0) jdbc.update("insert into admin_role(id, role_key, name, created_by) values (?, ?, ?, ?)", roleId, roleKey, name, requestedBy);
        jdbc.update("delete from admin_role_permission where role_id = ?", roleId);
        jdbc.update("delete from admin_role_metric where role_id = ?", roleId);
        JsonNode permissionNodes = payload.path("permissions");
        if (permissionNodes.isArray()) {
            for (JsonNode grant : permissionNodes) {
                String key = grant.path("permissionKey").asText();
                String scope = grant.path("scopeKey").asText();
                if (!PERMISSIONS.stream().anyMatch(p -> p.get("key").equals(key)) || !SCOPES.contains(scope)) {
                    throw ApiException.badRequest("INVALID_ROLE_PERMISSION", "Role permission or scope is invalid");
                }
                jdbc.update("insert into admin_role_permission(role_id, permission_key, scope_key) values (?, ?, ?) on conflict do nothing", roleId, key, scope);
            }
        }
        JsonNode metricNodes = payload.path("metrics");
        if (metricNodes.isArray()) {
            for (JsonNode metric : metricNodes) {
                String key = metric.path("metricKey").asText();
                String scope = metric.path("scopeKey").asText();
                if (!METRICS.contains(key) || !SCOPES.contains(scope)) throw ApiException.badRequest("INVALID_ROLE_METRIC", "Role metric or scope is invalid");
                jdbc.update("insert into admin_role_metric(role_id, metric_key, scope_key) values (?, ?, ?) on conflict do nothing", roleId, key, scope);
            }
        }
    }

    private void applyRoleAssignment(UUID reviewerId, JsonNode payload, UUID targetId) {
        UUID targetUserId = UUID.fromString(payload.path("userId").asText());
        if (!targetUserId.equals(targetId)) throw ApiException.badRequest("INVALID_ASSIGNMENT_REQUEST", "Assignment target does not match");
        if (jdbc.query("select 1 from app_user where id = ?", (rs, row) -> rs.getInt(1), targetUserId).isEmpty()) {
            throw ApiException.notFound("User not found");
        }
        if (!jdbc.query("select 1 from app_user where id=? and email_verified_at is not null for update",(rs,n)->1,targetUserId).isEmpty() || payload.path("roleId").isNull()) {
            jdbc.update("delete from admin_task_assignment where assignee_user_id=?",targetUserId);
            jdbc.update("update support_ticket set assignee=null where assignee=?",targetUserId);
            jdbc.update("update community_report set assignee=null where assignee=? and decision is null",targetUserId);
        } else throw ApiException.badRequest("UNVERIFIED_ACCOUNT","请先验证成员邮箱");
        JsonNode roleNode = payload.path("roleId");
        if (roleNode.isNull() || roleNode.isMissingNode() || roleNode.asText().isBlank()) {
            if (authorization.isRootAdmin(targetUserId) && countRootAdmins() <= 1) {
                throw ApiException.conflict("LAST_ROOT_ADMIN", "The last root administrator cannot be removed");
            }
            jdbc.update("delete from admin_role_member where user_id = ?", targetUserId);
            jdbc.update("update app_user set role = 'USER', updated_at = now() where id = ?", targetUserId);
            return;
        }
        UUID roleId = UUID.fromString(roleNode.asText());
        if (jdbc.query("select 1 from admin_role where id = ? and active", (rs, row) -> rs.getInt(1), roleId).isEmpty()) {
            throw ApiException.notFound("Role not found");
        }
        if (authorization.isRootAdmin(targetUserId) && countRootAdmins() <= 1) {
            throw ApiException.conflict("LAST_ROOT_ADMIN", "Assign another root administrator before changing this account");
        }
        jdbc.update("update app_user set role = 'ADMIN', updated_at = now() where id = ?", targetUserId);
        jdbc.update("""
                insert into admin_role_member(user_id, role_id, assigned_by)
                values (?, ?, ?)
                on conflict(user_id) do update set role_id = excluded.role_id, assigned_by = excluded.assigned_by, assigned_at = now()
                """, targetUserId, roleId, reviewerId);
    }

    private int countRootAdmins() {
        Integer count = jdbc.queryForObject("select count(*) from app_user u where u.role = 'ADMIN' and not exists (select 1 from admin_role_member m where m.user_id = u.id)", Integer.class);
        return count == null ? 0 : count;
    }

    private Map<String, Object> mapApproval(java.sql.ResultSet rs) throws java.sql.SQLException {
        Map<String, Object> request = new LinkedHashMap<>();
        UUID id = rs.getObject("id", UUID.class);
        request.put("id", id);
        request.put("actionType", rs.getString("action_type"));
        request.put("targetId", rs.getObject("target_id", UUID.class));
        request.put("requestedBy", rs.getObject("requested_by", UUID.class));
        request.put("requesterName", rs.getString("requester_name"));
        request.put("requesterEmail", rs.getString("requester_email"));
        request.put("payload", readPayloadMap(rs.getString("payload")));
        request.put("reason", rs.getString("reason"));
        request.put("status", rs.getString("status"));
        request.put("reviewedBy", rs.getObject("reviewed_by", UUID.class));
        request.put("reviewerName", rs.getString("reviewer_name"));
        request.put("reviewNote", rs.getString("review_note"));
        request.put("reviewedAt", rs.getObject("reviewed_at"));
        request.put("createdAt", rs.getObject("created_at"));
        return request;
    }

    private Map<String, Object> requestSummary(UUID requestId) {
        return jdbc.query("""
                select a.id, a.action_type, a.target_id, a.requested_by, u.display_name as requester_name,
                       u.email as requester_email, a.payload::text as payload, a.reason, a.status,
                       a.reviewed_by, reviewer.display_name as reviewer_name, a.review_note, a.reviewed_at, a.created_at
                  from admin_approval_request a
                  join app_user u on u.id = a.requested_by
                  left join app_user reviewer on reviewer.id = a.reviewed_by
                 where a.id = ?
                """, (rs, row) -> mapApproval(rs), requestId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Approval request not found"));
    }

    private JsonNode readPayload(String payload) {
        try { return mapper.readTree(payload); }
        catch (JsonProcessingException exception) { throw new IllegalStateException("Stored approval payload is invalid", exception); }
    }

    private Map<String, Object> readPayloadMap(String payload) {
        try { return mapper.readValue(payload, new TypeReference<>() { }); }
        catch (JsonProcessingException exception) { throw new IllegalStateException("Stored approval payload is invalid", exception); }
    }

    private static Map<String, String> permission(String key, String label, String scope) {
        return Map.of("key", key, "label", label, "scope", scope);
    }
}
