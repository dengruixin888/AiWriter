package com.aiwriter.backend.task.controller;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.aiwriter.backend.task.service.TaskEventService;
import com.aiwriter.backend.task.service.TaskRuntimeRegistry;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.atomic.AtomicBoolean;

@RestController
@RequestMapping("/api/v1/tasks")
public class TaskController {
    private final JdbcTemplate jdbc; private final TaskEventService tasks; private final ProjectAuthorizationService authorization;
    private final TaskRuntimeRegistry runtime;
    public TaskController(JdbcTemplate jdbc, TaskEventService tasks, ProjectAuthorizationService authorization, TaskRuntimeRegistry runtime) {
        this.jdbc = jdbc; this.tasks = tasks; this.authorization = authorization; this.runtime = runtime;
    }
    @GetMapping("/{taskId}")
    public Map<String, Object> get(@RequestAttribute UUID userId, @PathVariable UUID taskId) {
        return jdbc.query("select t.id, t.project_id, t.session_id, t.task_type, t.status, t.result, t.error_code, t.created_at, t.updated_at from ai_task t join novel_project_member m on m.project_id = t.project_id and m.user_id = ? where t.id = ?", (rs, row) -> Map.of("id", rs.getObject(1), "projectId", rs.getObject(2), "sessionId", rs.getObject(3) == null ? "" : rs.getObject(3), "taskType", rs.getString(4), "status", rs.getString(5), "result", rs.getString(6) == null ? "" : rs.getString(6), "errorCode", rs.getString(7) == null ? "" : rs.getString(7), "createdAt", rs.getObject(8), "updatedAt", rs.getObject(9)), userId, taskId).stream().findFirst().orElseThrow(() -> new com.aiwriter.backend.common.ApiException("NOT_FOUND", "Task not found", org.springframework.http.HttpStatus.NOT_FOUND));
    }
    @GetMapping(value = "/{taskId}/events", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter events(@RequestAttribute UUID userId, @PathVariable UUID taskId, @RequestHeader(value = "Last-Event-ID", required = false) String lastEventId) {
        UUID projectId = jdbc.query("select project_id from ai_task t join novel_project_member m on m.project_id = t.project_id and m.user_id = ? where t.id = ?", (rs, row) -> rs.getObject(1, UUID.class), userId, taskId).stream().findFirst().orElseThrow(() -> new com.aiwriter.backend.common.ApiException("NOT_FOUND", "Task not found", org.springframework.http.HttpStatus.NOT_FOUND));
        authorization.requireView(userId, projectId);
        SseEmitter emitter = new SseEmitter(120_000L);
        long after = 0;
        try { if (lastEventId != null) after = Long.parseLong(lastEventId); } catch (NumberFormatException ignored) { }
        final long initialCursor = Math.max(0, after);
        AtomicBoolean open = new AtomicBoolean(true);
        emitter.onCompletion(() -> open.set(false));
        emitter.onTimeout(() -> open.set(false));
        emitter.onError(error -> open.set(false));
        CompletableFuture.runAsync(() -> streamEvents(taskId, initialCursor, emitter, open));
        return emitter;
    }

    private void streamEvents(UUID taskId, long initialCursor, SseEmitter emitter, AtomicBoolean open) {
        long cursor = initialCursor;
        long lastHeartbeat = System.nanoTime();
        try {
            while (open.get()) {
                for (TaskEventService.TaskEvent event : tasks.after(taskId, cursor)) {
                    emitter.send(SseEmitter.event().id(String.valueOf(event.sequence())).name(event.type()).data(event.data()));
                    cursor = Math.max(cursor, event.sequence());
                }
                if (tasks.isTerminal(taskId)) {
                    emitter.complete();
                    return;
                }
                long now = System.nanoTime();
                if (now - lastHeartbeat >= 10_000_000_000L) {
                    emitter.send(SseEmitter.event().comment("keepalive"));
                    lastHeartbeat = now;
                }
                Thread.sleep(500L);
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            if (open.get()) emitter.completeWithError(interrupted);
        } catch (Exception error) {
            if (open.get()) emitter.completeWithError(error);
        }
    }

    @PostMapping("/{taskId}/cancel")
    public void cancel(@RequestAttribute UUID userId, @PathVariable UUID taskId) {
        UUID projectId = jdbc.query("select project_id from ai_task t join novel_project_member m on m.project_id = t.project_id and m.user_id = ? where t.id = ?", (rs, row) -> rs.getObject(1, UUID.class), userId, taskId).stream().findFirst().orElseThrow(() -> new com.aiwriter.backend.common.ApiException("NOT_FOUND", "Task not found", org.springframework.http.HttpStatus.NOT_FOUND));
        authorization.requireEdit(userId, projectId);
        runtime.cancel(taskId);
        int cancelled = jdbc.update("update ai_task set status = 'CANCELLED', error_code = 'CANCELLED_BY_USER', worker_owner = null, worker_lease_expires_at = null, updated_at = now() where id = ? and status in ('QUEUED', 'RUNNING')", taskId);
        if (cancelled > 0) tasks.append(taskId, "TASK_CANCELLED", Map.of("errorCode", "CANCELLED_BY_USER"));
        jdbc.update("update agent_run set status = 'CANCELLED', lease_owner = null, lease_user_id = null, lease_expires_at = null, updated_at = now() where task_id = ? and status in ('RUNNING', 'PAUSED')", taskId);
    }

}
