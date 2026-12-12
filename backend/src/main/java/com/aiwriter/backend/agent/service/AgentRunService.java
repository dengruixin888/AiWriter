package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.aiwriter.backend.task.service.TaskEventService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

@Service
public class AgentRunService {
    private static final List<String> STATUSES = List.of("RUNNING", "PAUSED", "COMPLETED", "FAILED", "CANCELLED", "INTERRUPTED");
    private static final int CHECKPOINT_LEASE_SECONDS = 900;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectAuthorizationService authorization;
    private final AuditService audit;
    private final TaskEventService taskEvents;
    private final int maxActiveRunsPerUserProject;

    public AgentRunService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectAuthorizationService authorization, AuditService audit) {
        this(jdbc, mapper, authorization, audit, null, 10);
    }
    public AgentRunService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectAuthorizationService authorization, AuditService audit, TaskEventService taskEvents) {
        this(jdbc, mapper, authorization, audit, taskEvents, 10);
    }
    @org.springframework.beans.factory.annotation.Autowired
    public AgentRunService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectAuthorizationService authorization, AuditService audit, TaskEventService taskEvents, @Value("${aiwriter.agent.max-active-runs-per-user-project:10}") int maxActiveRunsPerUserProject) {
        this.jdbc = jdbc; this.mapper = mapper; this.authorization = authorization; this.audit = audit; this.taskEvents = taskEvents;
        this.maxActiveRunsPerUserProject = Math.max(1, Math.min(20, maxActiveRunsPerUserProject));
    }

    @Transactional
    public Map<String, Object> checkpoint(UUID userId, UUID projectId, UUID runId, UUID sessionId, UUID planId, String status, String currentStep, Map<String, Object> checkpoint) {
        return checkpoint(userId, projectId, runId, sessionId, planId, null, null, status, currentStep, checkpoint);
    }

    @Transactional
    public Map<String, Object> checkpoint(UUID userId, UUID projectId, UUID runId, UUID sessionId, UUID planId, UUID taskId, String status, String currentStep, Map<String, Object> checkpoint) {
        return checkpoint(userId, projectId, runId, sessionId, planId, taskId, null, status, currentStep, checkpoint);
    }

    @Transactional
    public Map<String, Object> checkpoint(UUID userId, UUID projectId, UUID runId, UUID sessionId, UUID planId, UUID taskId, String deviceId, String status, String currentStep, Map<String, Object> checkpoint) {
        authorization.requireEdit(userId, projectId);
        if (runId == null) throw ApiException.badRequest("AGENT_RUN_ID_REQUIRED", "runId is required");
        String normalized = status == null ? "RUNNING" : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!STATUSES.contains(normalized)) throw ApiException.badRequest("INVALID_AGENT_RUN_STATUS", "Agent run status is invalid");
        String owner = trim(deviceId, 160);
        if (owner == null || owner.isBlank()) owner = "desktop:" + runId;
        if (sessionId != null && !Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from conversation_session where id = ? and project_id = ?)", Boolean.class, sessionId, projectId))) throw ApiException.badRequest("SESSION_PROJECT_MISMATCH", "Session does not belong to project");
        if (planId != null && !Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from agent_plan where id = ? and project_id = ?)", Boolean.class, planId, projectId))) throw ApiException.badRequest("PLAN_PROJECT_MISMATCH", "Plan does not belong to project");
        if (normalized.equals("RUNNING")) reserveRunSlot(userId, projectId, runId, owner);
        UUID resolvedTaskId = taskId;
        if (resolvedTaskId == null) resolvedTaskId = jdbc.query("select task_id from agent_run where id = ? and project_id = ?", (rs, row) -> rs.getObject(1, UUID.class), runId, projectId).stream().findFirst().orElse(null);
        if (resolvedTaskId == null && taskEvents != null) resolvedTaskId = taskEvents.createTask(runId, userId, projectId, sessionId, "AGENT", Map.of("runId", runId, "planId", planId == null ? "" : planId, "status", normalized));
        jdbc.update("insert into agent_run(id, project_id, session_id, plan_id, task_id, status, current_step, checkpoint, updated_by, lease_user_id, lease_owner, lease_expires_at) values (?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, case when ? = 'RUNNING' then ? else null end, case when ? = 'RUNNING' then ? else null end, case when ? = 'RUNNING' then now() + (? * interval '1 second') else null end) on conflict (id) do update set session_id = excluded.session_id, plan_id = excluded.plan_id, task_id = coalesce(excluded.task_id, agent_run.task_id), status = excluded.status, current_step = excluded.current_step, checkpoint = excluded.checkpoint, updated_by = excluded.updated_by, lease_user_id = case when excluded.status in ('COMPLETED','FAILED','CANCELLED','PAUSED','INTERRUPTED') then null when excluded.status = 'RUNNING' then coalesce(agent_run.lease_user_id, excluded.lease_user_id) else agent_run.lease_user_id end, lease_owner = case when excluded.status in ('COMPLETED','FAILED','CANCELLED','PAUSED','INTERRUPTED') then null when excluded.status = 'RUNNING' then coalesce(agent_run.lease_owner, excluded.lease_owner) else agent_run.lease_owner end, lease_expires_at = case when excluded.status in ('COMPLETED','FAILED','CANCELLED','PAUSED','INTERRUPTED') then null when excluded.status = 'RUNNING' then now() + (? * interval '1 second') else agent_run.lease_expires_at end, updated_at = now() where agent_run.project_id = excluded.project_id", runId, projectId, sessionId, planId, resolvedTaskId, normalized, trim(currentStep, 64), json(sanitizeCheckpoint(checkpoint)), userId, normalized, userId, normalized, owner, normalized, CHECKPOINT_LEASE_SECONDS, CHECKPOINT_LEASE_SECONDS);
        if (resolvedTaskId != null && taskEvents != null) { taskEvents.append(resolvedTaskId, "AGENT_CHECKPOINT", Map.of("status", normalized, "currentStep", currentStep == null ? "" : currentStep)); taskEvents.status(resolvedTaskId, normalized.equals("COMPLETED") ? "COMPLETED" : normalized.equals("FAILED") ? "FAILED" : normalized.equals("CANCELLED") ? "CANCELLED" : "RUNNING", null, null); }
        audit.record("AGENT_RUN_CHECKPOINT", userId, projectId, runId, Map.of("status", normalized, "currentStep", trim(currentStep, 64) == null ? "" : trim(currentStep, 64)));
        reconcileParent(userId, projectId, runId);
        return get(userId, projectId, runId);
    }

    public Map<String, Object> get(UUID userId, UUID projectId, UUID runId) {
        authorization.requireView(userId, projectId);
        return jdbc.query("select id, project_id, parent_run_id, orchestration_key, role, session_id, plan_id, task_id, status, current_step, checkpoint, updated_by, created_at, updated_at from agent_run where id = ? and project_id = ?", (rs, row) -> {
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("id", rs.getObject("id")); result.put("projectId", rs.getObject("project_id")); result.put("parentRunId", rs.getObject("parent_run_id")); result.put("orchestrationKey", rs.getString("orchestration_key")); result.put("role", rs.getString("role")); result.put("sessionId", rs.getObject("session_id")); result.put("planId", rs.getObject("plan_id")); result.put("taskId", rs.getObject("task_id")); result.put("status", rs.getString("status")); result.put("currentStep", rs.getString("current_step")); result.put("checkpoint", rs.getString("checkpoint")); result.put("updatedBy", rs.getObject("updated_by")); result.put("createdAt", rs.getObject("created_at")); result.put("updatedAt", rs.getObject("updated_at")); return result;
        }, runId, projectId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Agent run not found"));
    }

    @Transactional
    public Map<String, Object> claim(UUID userId, UUID projectId, UUID runId, String deviceId, int leaseSeconds) {
        authorization.requireEdit(userId, projectId);
        String owner = trim(deviceId, 160);
        if (owner == null || owner.isBlank()) throw ApiException.badRequest("DEVICE_ID_REQUIRED", "deviceId is required");
        reserveRunSlot(userId, projectId, runId, owner);
        int lease = Math.max(30, Math.min(900, leaseSeconds));
        int updated = jdbc.update("update agent_run set lease_owner = ?, lease_user_id = ?, lease_expires_at = now() + (? * interval '1 second'), status = 'RUNNING', updated_at = now() where id = ? and project_id = ? and status in ('PAUSED','INTERRUPTED','RUNNING') and (lease_expires_at is null or lease_expires_at < now() or (lease_owner = ? and lease_user_id = ?))", owner, userId, lease, runId, projectId, owner, userId);
        if (updated == 0) throw new ApiException("AGENT_RUN_CLAIMED", "Agent run is already claimed or not resumable", org.springframework.http.HttpStatus.CONFLICT);
        audit.record("AGENT_RUN_CLAIM", userId, projectId, runId, Map.of("deviceId", owner, "leaseSeconds", lease));
        return get(userId, projectId, runId);
    }

    @Transactional
    public Map<String, Object> release(UUID userId, UUID projectId, UUID runId, String deviceId, String status) {
        authorization.requireEdit(userId, projectId);
        String normalized = status == null ? "PAUSED" : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("PAUSED","COMPLETED","FAILED","CANCELLED").contains(normalized)) throw ApiException.badRequest("INVALID_AGENT_RUN_STATUS", "Release status is invalid");
        String owner = trim(deviceId, 160);
        int updated = jdbc.update("update agent_run set status = ?, lease_owner = null, lease_user_id = null, lease_expires_at = null, updated_at = now() where id = ? and project_id = ? and lease_owner = ? and lease_user_id = ?", normalized, runId, projectId, owner, userId);
        if (updated == 0) throw new ApiException("AGENT_RUN_LEASE_MISMATCH", "Agent run lease does not belong to this device", org.springframework.http.HttpStatus.CONFLICT);
        audit.record("AGENT_RUN_RELEASE", userId, projectId, runId, Map.of("status", normalized));
        return get(userId, projectId, runId);
    }

    @Transactional
    public List<Map<String, Object>> spawnChildren(UUID userId, UUID projectId, UUID parentRunId, List<ChildSpec> children) {
        authorization.requireEdit(userId, projectId);
        if (parentRunId == null || children == null || children.isEmpty() || children.size() > 8) throw ApiException.badRequest("INVALID_CHILD_RUNS", "Up to 8 child runs are required");
        List<ChildSpec> normalized = new java.util.ArrayList<>(children.size());
        java.util.Set<String> keys = new java.util.HashSet<>();
        for (ChildSpec child : children) {
            if (child == null) throw ApiException.badRequest("INVALID_CHILD_RUN", "Child run is required");
            String role = trim(child.role(), 64);
            if (role == null || role.isBlank()) throw ApiException.badRequest("CHILD_ROLE_REQUIRED", "Child role is required");
            String key = normalizeOrchestrationKey(child.orchestrationKey());
            if (key == null || key.isBlank()) throw ApiException.badRequest("CHILD_ORCHESTRATION_KEY_REQUIRED", "Child orchestrationKey is required");
            if (!keys.add(key)) throw ApiException.badRequest("DUPLICATE_CHILD_ORCHESTRATION_KEY", "Child orchestrationKey must be unique within a request");
            normalized.add(new ChildSpec(role, key, sanitizeCheckpoint(child.checkpoint())));
        }
        // Serializes child creation for one parent. The unique index below remains the
        // final guard for retries from other application instances.
        List<UUID> parents = jdbc.query("select id from agent_run where id = ? and project_id = ? for update", (rs, row) -> rs.getObject(1, UUID.class), parentRunId, projectId);
        if (parents.isEmpty()) throw ApiException.notFound("Parent Agent run not found");
        List<Map<String, Object>> result = new java.util.ArrayList<>();
        for (ChildSpec child : normalized) {
            String requestHash = childRequestHash(child);
            List<Map<String, Object>> existing = jdbc.queryForList("select id, role, orchestration_request_hash, checkpoint, status from agent_run where project_id = ? and parent_run_id = ? and orchestration_key = ?", projectId, parentRunId, child.orchestrationKey());
            if (!existing.isEmpty()) {
                Map<String, Object> row = existing.get(0);
                if (!matchesChildRequest(row, child, requestHash)) {
                    throw new ApiException("CHILD_ORCHESTRATION_KEY_CONFLICT", "Child orchestrationKey was already used for a different child specification", org.springframework.http.HttpStatus.CONFLICT);
                }
                result.add(childResult(row, parentRunId, child.orchestrationKey()));
                continue;
            }
            UUID id = UUID.randomUUID();
            List<UUID> inserted = jdbc.query("insert into agent_run(id, project_id, session_id, plan_id, parent_run_id, orchestration_key, orchestration_request_hash, role, status, current_step, checkpoint, updated_by) select ?, project_id, session_id, plan_id, ?, ?, ?, ?, 'PAUSED', 'QUEUED', ?::jsonb, ? from agent_run where id = ? and project_id = ? on conflict (parent_run_id, orchestration_key) where parent_run_id is not null and orchestration_key is not null do nothing returning id", (rs, row) -> rs.getObject(1, UUID.class), id, parentRunId, child.orchestrationKey(), requestHash, child.role(), json(child.checkpoint()), userId, parentRunId, projectId);
            if (inserted.isEmpty()) {
                existing = jdbc.queryForList("select id, role, orchestration_request_hash, checkpoint, status from agent_run where project_id = ? and parent_run_id = ? and orchestration_key = ?", projectId, parentRunId, child.orchestrationKey());
                if (existing.isEmpty()) throw new IllegalStateException("Child idempotency conflict did not produce an existing row");
                Map<String, Object> row = existing.get(0);
                if (!matchesChildRequest(row, child, requestHash)) {
                    throw new ApiException("CHILD_ORCHESTRATION_KEY_CONFLICT", "Child orchestrationKey was already used for a different child specification", org.springframework.http.HttpStatus.CONFLICT);
                }
                result.add(childResult(row, parentRunId, child.orchestrationKey()));
            } else {
                result.add(Map.of("id", id, "parentRunId", parentRunId, "orchestrationKey", child.orchestrationKey(), "role", child.role(), "status", "PAUSED"));
            }
        }
        return result;
    }

    public Map<String, Object> aggregateChildren(UUID userId, UUID projectId, UUID parentRunId) {
        authorization.requireView(userId, projectId);
        List<Map<String, Object>> children = jdbc.queryForList("select id, orchestration_key, role, status, current_step, updated_at from agent_run where project_id = ? and parent_run_id = ? order by updated_at", projectId, parentRunId);
        long failed = children.stream().filter(row -> List.of("FAILED", "CANCELLED").contains(String.valueOf(row.get("status")))).count();
        long active = children.stream().filter(row -> List.of("RUNNING", "PAUSED", "INTERRUPTED").contains(String.valueOf(row.get("status")))).count();
        String aggregate = failed > 0 ? "FAILED" : active > 0 ? "RUNNING" : children.isEmpty() ? "EMPTY" : "COMPLETED";
        return Map.of("parentRunId", parentRunId, "status", aggregate, "children", children);
    }

    public record ChildSpec(String role, String orchestrationKey, Map<String, Object> checkpoint) { }

    private Map<String, Object> childResult(Map<String, Object> row, UUID parentRunId, String orchestrationKey) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("id", row.get("id")); result.put("parentRunId", parentRunId); result.put("orchestrationKey", orchestrationKey);
        result.put("role", row.get("role")); result.put("status", row.get("status"));
        return result;
    }

    private String childRequestHash(ChildSpec child) {
        try {
            byte[] encoded = mapper.writer().with(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS).writeValueAsBytes(Map.of("role", child.role(), "checkpoint", child.checkpoint()));
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(encoded);
            return java.util.HexFormat.of().formatHex(digest);
        } catch (JsonProcessingException | NoSuchAlgorithmException error) { throw new IllegalStateException("Unable to fingerprint child request", error); }
    }

    private boolean matchesChildRequest(Map<String, Object> row, ChildSpec child, String expectedHash) {
        if (!child.role().equals(row.get("role"))) return false;
        Object storedHash = row.get("orchestration_request_hash");
        if (storedHash != null && expectedHash.equals(String.valueOf(storedHash))) return true;
        // Rows created immediately before V36 may have a key but no stored hash.
        // Compare against their bounded checkpoint once, without treating a null
        // hash as an unconditional replay match.
        try {
            Object checkpoint = row.get("checkpoint");
            if (checkpoint != null && "org.postgresql.util.PGobject".equals(checkpoint.getClass().getName())) checkpoint = checkpoint.getClass().getMethod("getValue").invoke(checkpoint);
            Map<String, Object> storedCheckpoint = checkpoint instanceof String text
                    ? mapper.readValue(text, mapper.getTypeFactory().constructMapType(LinkedHashMap.class, String.class, Object.class))
                    : mapper.convertValue(checkpoint, mapper.getTypeFactory().constructMapType(LinkedHashMap.class, String.class, Object.class));
            return expectedHash.equals(childRequestHash(new ChildSpec(child.role(), child.orchestrationKey(), storedCheckpoint)));
        } catch (Exception ignored) { return false; }
    }

    private String normalizeOrchestrationKey(String value) {
        if (value == null) return null;
        String normalized = value.trim().replaceAll("[\\p{Cntrl}]", "");
        if (normalized.length() > 120) throw ApiException.badRequest("CHILD_ORCHESTRATION_KEY_TOO_LONG", "Child orchestrationKey must be at most 120 characters");
        return normalized;
    }

    private void reconcileParent(UUID userId, UUID projectId, UUID childRunId) {
        UUID parent = jdbc.query("select parent_run_id from agent_run where id = ? and project_id = ?", (rs, row) -> rs.getObject(1, UUID.class), childRunId, projectId).stream().findFirst().orElse(null);
        if (parent == null) return;
        List<Map<String, Object>> children = jdbc.queryForList("select status from agent_run where project_id = ? and parent_run_id = ?", projectId, parent);
        long failed = children.stream().filter(row -> List.of("FAILED", "CANCELLED").contains(String.valueOf(row.get("status")))).count();
        long active = children.stream().filter(row -> List.of("RUNNING", "PAUSED", "INTERRUPTED").contains(String.valueOf(row.get("status")))).count();
        String aggregate = failed > 0 ? "FAILED" : active > 0 ? "RUNNING" : children.isEmpty() ? "PAUSED" : "COMPLETED";
        jdbc.update("update agent_run set status = ?, current_step = 'CHILDREN', updated_at = now() where id = ? and project_id = ? and status not in ('CANCELLED', 'FAILED')", aggregate, parent, projectId);
        UUID parentTask = jdbc.query("select task_id from agent_run where id = ? and project_id = ?", (rs, row) -> rs.getObject(1, UUID.class), parent, projectId).stream().findFirst().orElse(null);
        if (parentTask != null && taskEvents != null) {
            taskEvents.append(parentTask, "AGENT_CHILDREN_UPDATED", Map.of("parentRunId", parent, "status", aggregate, "childCount", children.size(), "failed", failed, "active", active));
            taskEvents.status(parentTask, aggregate.equals("COMPLETED") ? "COMPLETED" : aggregate.equals("FAILED") ? "FAILED" : "RUNNING", null, null);
        }
    }
    public List<Map<String, Object>> list(UUID userId, UUID projectId, UUID sessionId, int limit) {
        authorization.requireView(userId, projectId);
        expireLeases(projectId);
        int bounded = Math.max(1, Math.min(50, limit));
        if (sessionId == null) return jdbc.queryForList("select id, parent_run_id, orchestration_key, role, session_id, plan_id, status, current_step, checkpoint, lease_owner, lease_expires_at, updated_by, created_at, updated_at from agent_run where project_id = ? order by updated_at desc limit ?", projectId, bounded);
        return jdbc.queryForList("select id, parent_run_id, orchestration_key, role, session_id, plan_id, status, current_step, checkpoint, lease_owner, lease_expires_at, updated_by, created_at, updated_at from agent_run where project_id = ? and session_id = ? order by updated_at desc limit ?", projectId, sessionId, bounded);
    }

    private void reserveRunSlot(UUID userId, UUID projectId, UUID runId, String deviceId) {
        Integer membership = jdbc.queryForObject("select 1 from novel_project_member where project_id = ? and user_id = ? for update", Integer.class, projectId, userId);
        if (membership == null) throw ApiException.notFound("Project membership not found");
        expireLeases(projectId);
        Integer ownedByOther = jdbc.queryForObject("select count(*) from agent_run where id = ? and project_id = ? and status = 'RUNNING' and lease_expires_at > now() and lease_user_id is not null and lease_user_id <> ?", Integer.class, runId, projectId, userId);
        if (ownedByOther != null && ownedByOther > 0) throw new ApiException("AGENT_RUN_CLAIMED", "Agent run is already claimed by another project member", org.springframework.http.HttpStatus.CONFLICT);
        Integer ownedByOtherDevice = jdbc.queryForObject("select count(*) from agent_run where id = ? and project_id = ? and status = 'RUNNING' and lease_expires_at > now() and lease_user_id = ? and lease_owner <> ?", Integer.class, runId, projectId, userId, deviceId);
        if (ownedByOtherDevice != null && ownedByOtherDevice > 0) throw new ApiException("AGENT_RUN_CLAIMED", "Agent run is already claimed by another device", org.springframework.http.HttpStatus.CONFLICT);
        Integer activeOthers = jdbc.queryForObject("select count(*) from agent_run where project_id = ? and lease_user_id = ? and status = 'RUNNING' and lease_expires_at > now() and id <> ?", Integer.class, projectId, userId, runId);
        if (activeOthers != null && activeOthers >= maxActiveRunsPerUserProject) throw new ApiException("AGENT_RUN_LIMIT", "Active Agent run limit reached for this project", org.springframework.http.HttpStatus.TOO_MANY_REQUESTS);
    }

    private void expireLeases(UUID projectId) {
        jdbc.update("update agent_run set status = 'INTERRUPTED', lease_owner = null, lease_user_id = null, lease_expires_at = null, updated_at = now() where project_id = ? and status = 'RUNNING' and lease_expires_at <= now()", projectId);
    }

    private Map<String, Object> sanitizeCheckpoint(Map<String, Object> input) {
        Map<String, Object> safe = new LinkedHashMap<>();
        if (input == null) return safe;
        for (String key : List.of("rounds", "tokensUsed", "tokenBudget", "outputChars")) {
            Object value = input.get(key);
            if (value instanceof Number number) safe.put(key, Math.max(0, Math.min(10_000_000, number.longValue())));
        }
        if (input.get("intent") instanceof String intent && List.of("CHAT", "PLAN", "CONSISTENCY_CHECK", "WORLD_QUERY", "REWRITE", "FILE_EDIT", "DRAFT", "EXPAND").contains(intent)) safe.put("intent", intent);
        if (input.get("errorCode") instanceof String errorCode && errorCode.matches("[A-Z0-9_]{1,64}")) safe.put("errorCode", errorCode);
        return safe;
    }
    private String trim(String value, int max) { if (value == null) return null; String text = value.trim().replaceAll("[\\p{Cntrl}]", ""); return text.substring(0, Math.min(max, text.length())); }
    private String json(Map<String, Object> value) {
        try { String encoded = mapper.writeValueAsString(value == null ? Map.of() : new LinkedHashMap<>(value)); if (encoded.length() > 262_144) throw ApiException.badRequest("AGENT_CHECKPOINT_TOO_LARGE", "Agent checkpoint is too large"); return encoded; }
        catch (JsonProcessingException e) { throw ApiException.badRequest("INVALID_AGENT_CHECKPOINT", "Agent checkpoint is invalid"); }
    }
}
