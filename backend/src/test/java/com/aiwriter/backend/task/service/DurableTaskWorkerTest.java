package com.aiwriter.backend.task.service;

import com.aiwriter.backend.agent.service.ConsistencyService;
import com.aiwriter.backend.agent.service.WorldKnowledgeService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentMatchers;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class DurableTaskWorkerTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final TaskEventService events = mock(TaskEventService.class);
    private final WorldKnowledgeService world = mock(WorldKnowledgeService.class);
    private final ConsistencyService consistency = mock(ConsistencyService.class);
    private final TaskRuntimeRegistry runtime = new TaskRuntimeRegistry();
    private final DurableTaskWorker worker = new DurableTaskWorker(jdbc, new ObjectMapper(), events, runtime, world,
            consistency, Runnable::run, 3, 4, 120);

    @Test
    void claimsOneAllowlistedRowUsingDatabaseSkipLockedLease() {
        DurableTaskWorker.TaskClaim claim = claim("WORLD_REINDEX", 1);
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<DurableTaskWorker.TaskClaim>>any(), any(Object[].class))).thenReturn(List.of(claim));

        DurableTaskWorker.TaskClaim actual = worker.claimNext();

        assertEquals(claim, actual);
        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc).query(sql.capture(), ArgumentMatchers.<RowMapper<DurableTaskWorker.TaskClaim>>any(), any(Object[].class));
        assertTrue(sql.getValue().contains("for update skip locked"));
        assertTrue(sql.getValue().contains("worker_lease_expires_at"));
    }

    @Test
    void persistsOnlyBoundedIndexCountsAndEmitsTerminalEvents() throws Exception {
        DurableTaskWorker.TaskClaim claim = claim("WORLD_REINDEX", 1);
        when(jdbc.queryForObject(contains("worker_lease_expires_at"), eq(Boolean.class), eq(claim.id()), anyString())).thenReturn(true);
        when(world.reindex(claim.userId(), claim.projectId())).thenReturn(Map.of("indexed", 7, "updated", 4, "content", "manuscript text"));
        when(jdbc.update(contains("set status = 'COMPLETED'"), anyString(), eq(claim.id()), anyString())).thenReturn(1);

        worker.executeClaim(claim);

        var result = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc).update(contains("set status = 'COMPLETED'"), result.capture(), eq(claim.id()), anyString());
        var storedResult = new ObjectMapper().readTree(result.getValue());
        assertEquals(7, storedResult.get("indexed").asInt());
        assertEquals(4, storedResult.get("updated").asInt());
        assertFalse(result.getValue().contains("manuscript text"));
        verify(events).append(claim.id(), "TASK_STARTED", Map.of("taskType", "WORLD_REINDEX", "attempt", 1));
        verify(events).append(claim.id(), "TASK_COMPLETED", Map.of("indexed", 7, "updated", 4));
        verifyNoInteractions(consistency);
    }

    @Test
    void retriesTransientFailuresWithBoundedBackoff() {
        DurableTaskWorker.TaskClaim claim = claim("WORLD_REINDEX", 1);
        when(jdbc.queryForObject(contains("worker_lease_expires_at"), eq(Boolean.class), eq(claim.id()), anyString())).thenReturn(true);
        when(world.reindex(claim.userId(), claim.projectId())).thenThrow(new IllegalStateException("database unavailable"));
        when(jdbc.update(contains("set status = 'QUEUED'"), eq("TASK_EXECUTION_FAILED"), eq(2), eq(claim.id()), anyString())).thenReturn(1);

        worker.executeClaim(claim);

        verify(jdbc).update(contains("set status = 'QUEUED'"), eq("TASK_EXECUTION_FAILED"), eq(2), eq(claim.id()), anyString());
        verify(events).append(claim.id(), "TASK_RETRY", Map.of("errorCode", "TASK_EXECUTION_FAILED", "attempt", 1, "delaySeconds", 2));
        verify(jdbc, never()).update(contains("set status = 'FAILED'"), any(), any(), any());
    }

    @Test
    void doesNotCommitCompletionWhenCancellationArrivesDuringReindex() {
        DurableTaskWorker.TaskClaim claim = claim("WORLD_REINDEX", 1);
        when(jdbc.queryForObject(contains("worker_lease_expires_at"), eq(Boolean.class), eq(claim.id()), anyString())).thenReturn(true);
        when(world.reindex(eq(claim.userId()), eq(claim.projectId()))).thenAnswer(invocation -> {
            runtime.cancel(claim.id());
            return Map.of("indexed", 7, "updated", 4);
        });

        worker.executeClaim(claim);

        verify(jdbc, never()).update(contains("set status = 'COMPLETED'"), any(), any(), any());
        verify(events, never()).append(eq(claim.id()), eq("TASK_COMPLETED"), any());
        verify(events).append(claim.id(), "TASK_STARTED", Map.of("taskType", "WORLD_REINDEX", "attempt", 1));
    }

    @Test
    void marksExpiredLeaseFailedAfterTheAttemptLimit() {
        UUID taskId = UUID.randomUUID();
        when(jdbc.query(contains("worker_lease_expires_at <= now()"), any(RowMapper.class), eq(3))).thenReturn(List.of(taskId));
        when(jdbc.update(contains("set status = 'FAILED'"), eq(taskId), eq(3))).thenReturn(1);

        worker.poll();

        verify(events).append(taskId, "TASK_FAILED", Map.of("errorCode", "TASK_ATTEMPTS_EXHAUSTED"));
    }

    private DurableTaskWorker.TaskClaim claim(String type, int attempt) {
        return new DurableTaskWorker.TaskClaim(UUID.randomUUID(), UUID.randomUUID(), null, UUID.randomUUID(), type, attempt);
    }
}
