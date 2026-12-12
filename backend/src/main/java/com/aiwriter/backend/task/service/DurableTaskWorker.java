package com.aiwriter.backend.task.service;

import com.aiwriter.backend.agent.service.ConsistencyService;
import com.aiwriter.backend.agent.service.WorldKnowledgeService;
import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Executor;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

@Component
public class DurableTaskWorker {
    private static final int MAX_RESULT_CHARS = 8_000;
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    private final TaskEventService events;
    private final TaskRuntimeRegistry runtime;
    private final WorldKnowledgeService world;
    private final ConsistencyService consistency;
    private final Executor executor;
    private final int maxAttempts;
    private final int maxWorkers;
    private final int leaseSeconds;
    private final String workerId = UUID.randomUUID().toString();
    private final AtomicInteger activeWorkers = new AtomicInteger();
    private final Set<UUID> activeTasks = java.util.concurrent.ConcurrentHashMap.newKeySet();

    public DurableTaskWorker(JdbcTemplate jdbc, ObjectMapper mapper, TaskEventService events, TaskRuntimeRegistry runtime,
                             WorldKnowledgeService world, ConsistencyService consistency,
                             @Qualifier("durableTaskExecutor") Executor executor,
                             @Value("${aiwriter.tasks.max-attempts:3}") int maxAttempts,
                             @Value("${aiwriter.tasks.max-workers:4}") int maxWorkers,
                             @Value("${aiwriter.tasks.lease-seconds:120}") int leaseSeconds) {
        this.jdbc = jdbc;
        this.mapper = mapper;
        this.events = events;
        this.runtime = runtime;
        this.world = world;
        this.consistency = consistency;
        this.executor = executor;
        this.maxAttempts = Math.max(1, Math.min(8, maxAttempts));
        this.maxWorkers = Math.max(1, Math.min(4, maxWorkers));
        this.leaseSeconds = Math.max(30, Math.min(900, leaseSeconds));
    }

    @Scheduled(fixedDelayString = "${aiwriter.tasks.poll-ms:1000}")
    public void poll() {
        try { failExpiredExhaustedTasks(); }
        catch (RuntimeException error) { return; }
        while (activeWorkers.get() < maxWorkers) {
            activeWorkers.incrementAndGet();
            TaskClaim claim;
            try { claim = claimNext(); }
            catch (RuntimeException error) { activeWorkers.decrementAndGet(); return; }
            if (claim == null) { activeWorkers.decrementAndGet(); return; }
            try { executor.execute(() -> executeClaim(claim)); }
            catch (RejectedExecutionException error) {
                activeWorkers.decrementAndGet();
                releaseForRetry(claim, "WORKER_BUSY", 1);
                return;
            }
        }
    }

    @Scheduled(fixedDelayString = "${aiwriter.tasks.heartbeat-ms:30000}")
    public void renewLeases() {
        for (UUID taskId : activeTasks) {
            int renewed = jdbc.update("update ai_task set worker_lease_expires_at = now() + (? * interval '1 second') where id = ? and status = 'RUNNING' and worker_owner = ?", leaseSeconds, taskId, workerId);
            if (renewed == 0) runtime.cancel(taskId);
        }
    }

    public TaskClaim claimNext() {
        return jdbc.query("""
                with candidate as (
                    select id from ai_task
                    where task_type in ('WORLD_REINDEX','MEMORY_CONSISTENCY')
                      and attempt_count < ?
                      and ((status = 'QUEUED' and available_at <= now())
                           or (status = 'RUNNING' and worker_lease_expires_at <= now()))
                    order by available_at, created_at, id
                    for update skip locked
                    limit 1
                )
                update ai_task task
                   set status = 'RUNNING', worker_owner = ?,
                       worker_lease_expires_at = now() + (? * interval '1 second'),
                       attempt_count = task.attempt_count + 1, updated_at = now()
                  from candidate
                 where task.id = candidate.id
                returning task.id, task.project_id, task.session_id, task.created_by,
                          task.task_type, task.attempt_count
                """, (rs, row) -> new TaskClaim(rs.getObject("id", UUID.class), rs.getObject("project_id", UUID.class),
                rs.getObject("session_id", UUID.class), rs.getObject("created_by", UUID.class),
                rs.getString("task_type"), rs.getInt("attempt_count")), maxAttempts, workerId, leaseSeconds)
                .stream().findFirst().orElse(null);
    }

    public void executeClaim(TaskClaim claim) {
        AtomicBoolean cancelled = runtime.registerIfAbsent(claim.id());
        activeTasks.add(claim.id());
        try {
            if (cancelled.get() || !ownsLease(claim.id())) return;
            events.append(claim.id(), "TASK_STARTED", Map.of("taskType", claim.type(), "attempt", claim.attempt()));
            Map<String, Object> result = executeOperation(claim, cancelled);
            if (cancelled.get()) return;
            String encoded = json(result);
            int completed = jdbc.update("update ai_task set status = 'COMPLETED', result = ?, error_code = null, worker_owner = null, worker_lease_expires_at = null, updated_at = now() where id = ? and status = 'RUNNING' and worker_owner = ?", encoded, claim.id(), workerId);
            if (completed > 0) events.append(claim.id(), "TASK_COMPLETED", result);
        } catch (ApiException error) {
            boolean retryable = error.status().is5xxServerError();
            failOrRetry(claim, error.code(), retryable);
        } catch (RuntimeException error) {
            failOrRetry(claim, "TASK_EXECUTION_FAILED", true);
        } finally {
            activeTasks.remove(claim.id());
            runtime.clear(claim.id());
            activeWorkers.updateAndGet(value -> Math.max(0, value - 1));
        }
    }

    private Map<String, Object> executeOperation(TaskClaim claim, AtomicBoolean cancelled) {
        if (cancelled.get()) return Map.of();
        return switch (claim.type()) {
            case "WORLD_REINDEX" -> {
                Map<String, Object> indexed = world.reindex(claim.userId(), claim.projectId());
                yield Map.of("indexed", boundedCount(indexed.get("indexed")), "updated", boundedCount(indexed.get("updated")));
            }
            case "MEMORY_CONSISTENCY" -> {
                Map<String, Object> scan = consistency.checkMemoryConflicts(claim.userId(), claim.projectId(), 100);
                Object conflicts = scan.get("conflicts");
                int count = conflicts instanceof java.util.Collection<?> items ? Math.min(100, items.size()) : 0;
                yield Map.of("checkedItems", boundedCount(scan.get("checkedItems")), "conflictCount", count);
            }
            default -> throw ApiException.badRequest("INVALID_TASK_TYPE", "Task type is not supported");
        };
    }

    private void failOrRetry(TaskClaim claim, String errorCode, boolean retryable) {
        if (claim.attempt() < maxAttempts && retryable) {
            int delay = Math.min(300, 1 << Math.min(8, claim.attempt()));
            releaseForRetry(claim, safeCode(errorCode), delay);
            return;
        }
        int failed = jdbc.update("update ai_task set status = 'FAILED', error_code = ?, worker_owner = null, worker_lease_expires_at = null, updated_at = now() where id = ? and status = 'RUNNING' and worker_owner = ?", safeCode(errorCode), claim.id(), workerId);
        if (failed > 0) events.append(claim.id(), "TASK_FAILED", Map.of("errorCode", safeCode(errorCode), "attempt", claim.attempt()));
    }

    private void releaseForRetry(TaskClaim claim, String errorCode, int delaySeconds) {
        int released = jdbc.update("update ai_task set status = 'QUEUED', error_code = ?, worker_owner = null, worker_lease_expires_at = null, available_at = now() + (? * interval '1 second'), updated_at = now() where id = ? and status = 'RUNNING' and worker_owner = ?", safeCode(errorCode), delaySeconds, claim.id(), workerId);
        if (released > 0) events.append(claim.id(), "TASK_RETRY", Map.of("errorCode", safeCode(errorCode), "attempt", claim.attempt(), "delaySeconds", delaySeconds));
    }

    private boolean ownsLease(UUID taskId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists(select 1 from ai_task where id = ? and status = 'RUNNING' and worker_owner = ? and worker_lease_expires_at > now())", Boolean.class, taskId, workerId));
    }

    private void failExpiredExhaustedTasks() {
        var exhausted = jdbc.query("select id from ai_task where task_type in ('WORLD_REINDEX','MEMORY_CONSISTENCY') and status = 'RUNNING' and worker_lease_expires_at <= now() and attempt_count >= ? order by updated_at limit 100", (rs, row) -> rs.getObject(1, UUID.class), maxAttempts);
        for (UUID taskId : exhausted) {
            int failed = jdbc.update("update ai_task set status = 'FAILED', error_code = 'TASK_ATTEMPTS_EXHAUSTED', worker_owner = null, worker_lease_expires_at = null, updated_at = now() where id = ? and status = 'RUNNING' and worker_lease_expires_at <= now() and attempt_count >= ?", taskId, maxAttempts);
            if (failed > 0) events.append(taskId, "TASK_FAILED", Map.of("errorCode", "TASK_ATTEMPTS_EXHAUSTED"));
        }
    }

    private int boundedCount(Object value) {
        return value instanceof Number number ? Math.max(0, Math.min(1_000_000, number.intValue())) : 0;
    }

    private String safeCode(String value) {
        String code = value == null ? "TASK_EXECUTION_FAILED" : value.toUpperCase(java.util.Locale.ROOT);
        return code.matches("[A-Z0-9_]{1,64}") ? code : "TASK_EXECUTION_FAILED";
    }

    private String json(Map<String, Object> result) {
        try {
            String value = mapper.writeValueAsString(new LinkedHashMap<>(result));
            if (value.length() > MAX_RESULT_CHARS) throw new IllegalStateException("Task result exceeds limit");
            return value;
        } catch (JsonProcessingException error) { throw new IllegalStateException("Task result serialization failed", error); }
    }

    public record TaskClaim(UUID id, UUID projectId, UUID sessionId, UUID userId, String type, int attempt) { }
}
