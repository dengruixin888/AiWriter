package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

@Service
public class PlanningService {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final ProjectAuthorizationService authorization;

    public PlanningService(JdbcTemplate jdbc, ObjectMapper mapper, ProjectAuthorizationService authorization) { this.jdbc = jdbc; this.mapper = mapper; this.authorization = authorization; }

    @Transactional
    public Map<String, Object> create(UUID userId, UUID projectId, UUID sessionId, String requestedIntent, String requestedGoal, Integer maxSteps) {
        authorization.requireEdit(userId, projectId);
        if (sessionId != null && !Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from conversation_session where id = ? and project_id = ?)", Boolean.class, sessionId, projectId))) {
            throw ApiException.badRequest("SESSION_PROJECT_MISMATCH", "Session does not belong to project");
        }
        String intent = requestedIntent == null ? "" : requestedIntent.trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("CHAT", "PLAN", "CONSISTENCY_CHECK", "WORLD_QUERY", "REWRITE", "FILE_EDIT", "DRAFT", "EXPAND").contains(intent)) throw ApiException.badRequest("INVALID_PLAN_INTENT", "Plan intent is not supported");
        String planLabel = planLabel(intent);
        String goal = requestedGoal == null ? "" : requestedGoal.trim();
        if (goal.length() > 100_000) throw ApiException.badRequest("PLAN_GOAL_TOO_LARGE", "Plan goal is too large");
        if (goal.isBlank()) goal = planLabel;
        int boundedSteps = Math.max(1, Math.min(32, maxSteps == null ? 8 : maxSteps));
        List<PlanStep> steps = defaultSteps(intent, boundedSteps);
        UUID planId = UUID.randomUUID();
        Map<String, Object> plan = new LinkedHashMap<>();
        plan.put("intent", intent); plan.put("steps", steps);
        jdbc.update("insert into agent_plan(id, project_id, session_id, intent, goal, status, plan, max_steps, requires_confirmation, created_by) values (?, ?, ?, ?, ?, 'READY', ?::jsonb, ?, ?, ?)", planId, projectId, sessionId, intent, goal, json(plan), boundedSteps, steps.stream().anyMatch(PlanStep::requiresConfirmation), userId);
        for (int index = 0; index < steps.size(); index++) {
            PlanStep step = steps.get(index);
            jdbc.update("insert into agent_plan_step(plan_id, step_index, title, action, requires_confirmation) values (?, ?, ?, ?, ?)", planId, index, step.title(), step.action(), step.requiresConfirmation());
        }
        return get(userId, projectId, planId);
    }

    public List<Map<String, Object>> list(UUID userId, UUID projectId, UUID sessionId, int limit) {
        authorization.requireView(userId, projectId);
        int bounded = Math.max(1, Math.min(50, limit));
        if (sessionId == null) {
            return jdbc.queryForList("select id, project_id, session_id, intent, goal, status, current_step, max_steps, requires_confirmation, created_at, updated_at from agent_plan where project_id = ? order by updated_at desc limit ?", projectId, bounded);
        }
        return jdbc.queryForList("select id, project_id, session_id, intent, goal, status, current_step, max_steps, requires_confirmation, created_at, updated_at from agent_plan where project_id = ? and session_id = ? order by updated_at desc limit ?", projectId, sessionId, bounded);
    }

    public Map<String, Object> get(UUID userId, UUID projectId, UUID planId) {
        authorization.requireView(userId, projectId);
        Map<String, Object> plan = jdbc.query("select id, project_id, session_id, intent, goal, status, plan, current_step, max_steps, token_budget, cost_budget, requires_confirmation, created_by, created_at, updated_at from agent_plan where id = ? and project_id = ?", (rs, row) -> {
            Map<String, Object> result = new LinkedHashMap<>();
            result.put("id", rs.getObject("id")); result.put("projectId", rs.getObject("project_id")); result.put("sessionId", rs.getObject("session_id")); result.put("intent", rs.getString("intent")); result.put("goal", rs.getString("goal")); result.put("status", rs.getString("status")); result.put("plan", rs.getString("plan")); result.put("currentStep", rs.getInt("current_step")); result.put("maxSteps", rs.getInt("max_steps")); result.put("tokenBudget", rs.getInt("token_budget")); result.put("costBudget", rs.getBigDecimal("cost_budget")); result.put("requiresConfirmation", rs.getBoolean("requires_confirmation")); result.put("createdBy", rs.getObject("created_by")); result.put("createdAt", rs.getObject("created_at")); result.put("updatedAt", rs.getObject("updated_at")); return result;
        }, planId, projectId).stream().findFirst().orElseThrow(() -> ApiException.notFound("Plan not found"));
        plan.put("steps", jdbc.queryForList("select id, step_index, title, action, status, input, output, requires_confirmation, started_at, completed_at from agent_plan_step where plan_id = ? order by step_index", planId));
        return plan;
    }

    @Transactional
    public Map<String, Object> updateStep(UUID userId, UUID projectId, UUID planId, int index, String status, Map<String, Object> output) {
        authorization.requireEdit(userId, projectId);
        String normalized = status == null ? "PENDING" : status.trim().toUpperCase(java.util.Locale.ROOT);
        if (!List.of("PENDING", "RUNNING", "WAITING_CONFIRMATION", "COMPLETED", "FAILED", "SKIPPED").contains(normalized)) throw ApiException.badRequest("INVALID_PLAN_STEP_STATUS", "Invalid plan step status");
        int updated = jdbc.update("update agent_plan_step set status = ?, output = ?::jsonb, started_at = case when ? = 'RUNNING' and started_at is null then now() else started_at end, completed_at = case when ? in ('COMPLETED','FAILED','SKIPPED') then now() else completed_at end where plan_id = ? and step_index = ? and exists (select 1 from agent_plan p where p.id = ? and p.project_id = ?)", normalized, json(output), normalized, normalized, planId, index, planId, projectId);
        if (updated == 0) throw ApiException.notFound("Plan step not found");
        jdbc.update("update agent_plan set current_step = greatest(current_step, ?), status = case when ? = 'FAILED' then 'FAILED' when ? = 'RUNNING' then 'RUNNING' when ? = 'WAITING_CONFIRMATION' then 'PAUSED' when ? in ('COMPLETED','SKIPPED') and not exists(select 1 from agent_plan_step where plan_id = ? and status not in ('COMPLETED','SKIPPED')) then 'COMPLETED' when status in ('DRAFT','READY','PAUSED') then 'RUNNING' else status end, updated_at = now() where id = ? and project_id = ?", index, normalized, normalized, normalized, normalized, planId, planId, projectId);
        return get(userId, projectId, planId);
    }

    private List<PlanStep> defaultSteps(String intent, int max) {
        List<PlanStep> steps = new ArrayList<>();
        steps.add(new PlanStep("识别目标和约束", "INTENT", false));
        if (intent.equals("WORLD_QUERY") || intent.equals("CONSISTENCY_CHECK")) steps.add(new PlanStep("检索世界观资料", "RETRIEVE_WORLD", false));
        if (!intent.equals("CHAT")) steps.add(new PlanStep("读取必要的项目上下文", "READ_CONTEXT", false));
        steps.add(new PlanStep("生成候选结果", "GENERATE", false));
        if (List.of("FILE_EDIT", "REWRITE", "EXPAND").contains(intent)) steps.add(new PlanStep("预览并确认文件修改", "WRITE_FILE", true));
        steps.add(new PlanStep("执行一致性和质量检查", "VALIDATE", false));
        return steps.subList(0, Math.min(max, steps.size()));
    }
    private String planLabel(String intent) {
        return switch (intent) {
            case "WORLD_QUERY" -> "世界观检索";
            case "CONSISTENCY_CHECK" -> "一致性检查";
            case "FILE_EDIT", "REWRITE", "EXPAND", "DRAFT" -> "写作任务";
            case "PLAN" -> "规划任务";
            default -> "Agent 任务";
        };
    }
    private String json(Object value) {
        try {
            String encoded = mapper.writeValueAsString(value == null ? Map.of() : value);
            if (encoded.length() > 65_536) throw ApiException.badRequest("PLAN_DATA_TOO_LARGE", "Plan data is too large");
            return encoded;
        } catch (JsonProcessingException e) { throw new IllegalArgumentException("Plan data cannot be serialized", e); }
    }
    public record PlanStep(String title, String action, boolean requiresConfirmation) { }
}
