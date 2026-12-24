package com.aiwriter.backend.task.service;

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
    private final TaskRuntimeRegistry runtime = new TaskRuntimeRegistry();
    private final DurableTaskWorker worker = new DurableTaskWorker(jdbc, new ObjectMapper(), events, runtime,
            Runnable::run, 3, 4, 120);

    @Test
    void claimsOneAllowlistedRowUsingDatabaseSkipLockedLease() {
        DurableTaskWorker.TaskClaim claim = claim("UNSUPPORTED_TASK", 1);
        when(jdbc.query(anyString(), ArgumentMatchers.<RowMapper<DurableTaskWorker.TaskClaim>>any(), any(Object[].class))).thenReturn(List.of(claim));

        DurableTaskWorker.TaskClaim actual = worker.claimNext();

        assertEquals(claim, actual);
        var sql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc).query(sql.capture(), ArgumentMatchers.<RowMapper<DurableTaskWorker.TaskClaim>>any(), any(Object[].class));
        assertTrue(sql.getValue().contains("for update skip locked"));
        assertTrue(sql.getValue().contains("worker_lease_expires_at"));
    }

    @Test
    void failsUnsupportedTaskTypesCleanly() {
        DurableTaskWorker.TaskClaim claim = claim("WORLD_REINDEX", 1);
        when(jdbc.queryForObject(contains("worker_lease_expires_at"), eq(Boolean.class), eq(claim.id()), anyString())).thenReturn(true);
        when(jdbc.update(contains("set status = 'FAILED'"), eq("INVALID_TASK_TYPE"), eq(claim.id()), anyString())).thenReturn(1);

        worker.executeClaim(claim);

        verify(jdbc).update(contains("set status = 'FAILED'"), eq("INVALID_TASK_TYPE"), eq(claim.id()), anyString());
        verify(events).append(claim.id(), "TASK_FAILED", Map.of("errorCode", "INVALID_TASK_TYPE", "attempt", 1));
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
