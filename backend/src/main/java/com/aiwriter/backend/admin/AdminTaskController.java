package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import jakarta.validation.Valid;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/admin/tasks")
public class AdminTaskController {
    private final JdbcTemplate jdbc;
    private final AdminAuthorizationService authorization;
    private final AuditService audit;

    public AdminTaskController(JdbcTemplate jdbc, AdminAuthorizationService authorization, AuditService audit) {
        this.jdbc = jdbc;
        this.authorization = authorization;
        this.audit = audit;
    }

    public record AssignmentRequest(UUID assigneeUserId) { }

    @GetMapping("/mine")
    public List<Map<String, Object>> mine(@RequestAttribute UUID userId) {
        authorization.requirePermission(userId, "tasks.view", "ai_service");
        return jdbc.queryForList("""
                select t.id, t.task_type, t.status, t.error_code, t.created_at, t.updated_at,
                       a.assigned_by, a.assigned_at
                  from admin_task_assignment a
                  join ai_task t on t.id = a.task_id
                 where a.assignee_user_id = ?
                 order by a.assigned_at desc
                 limit 200
                """, userId);
    }

    @PutMapping("/{taskId}/assignment")
    @Transactional
    public void assign(@RequestAttribute UUID userId, @PathVariable UUID taskId,
                       @Valid @RequestBody AssignmentRequest request) {
        authorization.requirePermission(userId, "tasks.assign", "ai_service");
        if (jdbc.query("select 1 from ai_task where id = ?", (rs, row) -> rs.getInt(1), taskId).isEmpty()) {
            throw ApiException.notFound("Task not found");
        }
        UUID assigneeId = request.assigneeUserId();
        if (assigneeId == null) {
            jdbc.update("delete from admin_task_assignment where task_id = ?", taskId);
            audit.record("ADMIN_TASK_UNASSIGN", userId, null, taskId, Map.of());
            return;
        }
        if (!authorization.isAdmin(assigneeId) || !authorization.hasPermission(assigneeId, "tasks.view", "ai_service")) {
            throw ApiException.badRequest("INVALID_TASK_ASSIGNEE", "Task assignee must have access to AI service tasks");
        }
        jdbc.update("""
                insert into admin_task_assignment(task_id, assignee_user_id, assigned_by, scope_key)
                values (?, ?, ?, 'ai_service')
                on conflict(task_id) do update set assignee_user_id = excluded.assignee_user_id,
                    assigned_by = excluded.assigned_by, scope_key = excluded.scope_key, assigned_at = now()
                """, taskId, assigneeId, userId);
        audit.record("ADMIN_TASK_ASSIGN", userId, null, taskId, Map.of("assigneeUserId", assigneeId.toString()));
    }
}
