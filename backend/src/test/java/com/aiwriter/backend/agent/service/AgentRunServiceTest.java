package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import org.mockito.ArgumentCaptor;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AgentRunServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final AuditService audit = mock(AuditService.class);
    private final AgentRunService service = new AgentRunService(jdbc, new ObjectMapper(), authorization, audit);
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();
    private final UUID runId = UUID.randomUUID();

    @Test
    void spawnsRoleBoundChildRunsAndAggregatesFailures() {
        org.mockito.Mockito.doAnswer(invocation -> List.of(UUID.randomUUID()))
                .when(jdbc).query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
        org.mockito.Mockito.doAnswer(invocation -> List.of(UUID.randomUUID()))
                .when(jdbc).query(org.mockito.ArgumentMatchers.startsWith("insert into agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
        when(jdbc.queryForList(org.mockito.ArgumentMatchers.startsWith("select id, orchestration_key"), eq(projectId), eq(runId))).thenReturn(List.of(Map.of("id", UUID.randomUUID(), "role", "research", "status", "FAILED", "current_step", "GENERATE")));
        var children = service.spawnChildren(userId, projectId, runId, List.of(new AgentRunService.ChildSpec("research", "research-1", Map.of()), new AgentRunService.ChildSpec("draft", "draft-1", Map.of())));
        assertEquals(2, children.size());
        var aggregate = service.aggregateChildren(userId, projectId, runId);
        assertEquals("FAILED", aggregate.get("status"));
    }

    @Test
    void claimUsesDeviceLeaseAndReturnsConflictWhenAlreadyOwned() {
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select 1 from novel_project_member"), eq(Integer.class), eq(projectId), eq(userId))).thenReturn(1);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select count(*) from agent_run where id"), eq(Integer.class), eq(runId), eq(projectId), eq(userId))).thenReturn(0);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select count(*) from agent_run where project_id"), eq(Integer.class), eq(projectId), eq(userId), eq(runId))).thenReturn(0);
        when(jdbc.update(org.mockito.ArgumentMatchers.startsWith("update agent_run set lease_owner"), eq("device-a"), eq(userId), eq(300), eq(runId), eq(projectId), eq("device-a"), eq(userId))).thenReturn(0);
        org.junit.jupiter.api.Assertions.assertThrows(com.aiwriter.backend.common.ApiException.class, () -> service.claim(userId, projectId, runId, "device-a", 300));
        verify(authorization).requireEdit(userId, projectId);
    }

    @Test
    void enforcesConfiguredActiveRunLimitPerProjectAndUser() {
        AgentRunService limited = new AgentRunService(jdbc, new ObjectMapper(), authorization, audit, null, 1);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select 1 from novel_project_member"), eq(Integer.class), eq(projectId), eq(userId))).thenReturn(1);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select count(*) from agent_run where id"), eq(Integer.class), eq(runId), eq(projectId), eq(userId))).thenReturn(0);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select count(*) from agent_run where project_id"), eq(Integer.class), eq(projectId), eq(userId), eq(runId))).thenReturn(1);

        var error = org.junit.jupiter.api.Assertions.assertThrows(com.aiwriter.backend.common.ApiException.class,
                () -> limited.claim(userId, projectId, runId, "device-a", 300));

        assertEquals("AGENT_RUN_LIMIT", error.code());
        verify(jdbc, org.mockito.Mockito.never()).update(org.mockito.ArgumentMatchers.startsWith("update agent_run set lease_owner"), org.mockito.ArgumentMatchers.<Object[]>any());
    }

    @Test
    void transitionsExpiredLeasesBeforeReturningRunHistory() {
        when(jdbc.queryForList(org.mockito.ArgumentMatchers.startsWith("select id, parent_run_id"), eq(projectId), eq(10))).thenReturn(List.of());

        service.list(userId, projectId, null, 10);

        verify(jdbc).update(org.mockito.ArgumentMatchers.contains("status = 'INTERRUPTED'"), eq(projectId));
        verify(authorization).requireView(userId, projectId);
    }

    @Test
    void checkpointsRenewLeaseForTheSameDevice() {
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select 1 from novel_project_member"), eq(Integer.class), eq(projectId), eq(userId))).thenReturn(1);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select count(*) from agent_run where id"), eq(Integer.class), eq(runId), eq(projectId), eq(userId))).thenReturn(0);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.contains("lease_user_id = ? and lease_owner <> ?"), eq(Integer.class), eq(runId), eq(projectId), eq(userId), eq("device-a"))).thenReturn(0);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select count(*) from agent_run where project_id"), eq(Integer.class), eq(projectId), eq(userId), eq(runId))).thenReturn(0);
        org.mockito.Mockito.doAnswer(invocation -> { String sql = invocation.getArgument(0, String.class); if (sql.startsWith("select task_id from agent_run")) return List.of(); if (sql.startsWith("select parent_run_id from")) return List.of(); if (sql.startsWith("select id, project_id")) return List.of(Map.of("id", runId, "status", "RUNNING")); return List.of(); }).when(jdbc).query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));

        service.checkpoint(userId, projectId, runId, null, null, null, "device-a", "RUNNING", "GENERATE", Map.of("rounds", 2));

        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Object[]> params = ArgumentCaptor.forClass(Object[].class);
        verify(jdbc).update(org.mockito.ArgumentMatchers.startsWith("insert into agent_run"), params.capture());
        assertEquals("device-a", params.getValue()[12]);
        assertEquals("RUNNING", params.getValue()[13]);
    }

    @Test
    void rejectsCheckpointRenewalFromAnotherDevice() {
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select 1 from novel_project_member"), eq(Integer.class), eq(projectId), eq(userId))).thenReturn(1);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.startsWith("select count(*) from agent_run where id"), eq(Integer.class), eq(runId), eq(projectId), eq(userId))).thenReturn(0);
        when(jdbc.queryForObject(org.mockito.ArgumentMatchers.contains("lease_user_id = ? and lease_owner <> ?"), eq(Integer.class), eq(runId), eq(projectId), eq(userId), eq("device-b"))).thenReturn(1);

        var error = org.junit.jupiter.api.Assertions.assertThrows(com.aiwriter.backend.common.ApiException.class,
                () -> service.checkpoint(userId, projectId, runId, null, null, null, "device-b", "RUNNING", "GENERATE", Map.of()));

        assertEquals("AGENT_RUN_CLAIMED", error.code());
        verify(jdbc, org.mockito.Mockito.never()).update(org.mockito.ArgumentMatchers.startsWith("insert into agent_run"), org.mockito.ArgumentMatchers.<Object[]>any());
    }

    @Test
    void writesBoundedCheckpointAndReadsRunState() {
        when(jdbc.queryForObject(anyString(), eq(Boolean.class), any(Object[].class))).thenReturn(true);
        org.mockito.Mockito.doAnswer(invocation -> { String sql = invocation.getArgument(0, String.class); if (sql.startsWith("select task_id from agent_run")) return List.of(runId); if (sql.startsWith("select parent_run_id from")) return List.of(); if (sql.startsWith("select id, project_id")) return List.of(Map.of("id", runId, "status", "PAUSED")); return List.of(); }).when(jdbc).query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
        Map<String, Object> result = service.checkpoint(userId, projectId, runId, null, null, null, "device-a", "PAUSED", "GENERATE", Map.of("tokensUsed", 3000));
        assertEquals(runId, result.get("id"));
        ArgumentCaptor<String> checkpointSql = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Object[]> checkpointParams = ArgumentCaptor.forClass(Object[].class);
        verify(jdbc).update(checkpointSql.capture(), checkpointParams.capture());
        assertEquals(true, checkpointSql.getValue().contains("lease_user_id"));
        String checkpointJson = String.valueOf(checkpointParams.getValue()[7]);
        assertEquals("device-a", checkpointParams.getValue()[12]);
        org.junit.jupiter.api.Assertions.assertTrue(checkpointJson.contains("tokensUsed"));
        org.junit.jupiter.api.Assertions.assertFalse(checkpointJson.contains("messages"));
        verify(authorization).requireEdit(userId, projectId);
        verify(audit).record(eq("AGENT_RUN_CHECKPOINT"), eq(userId), eq(projectId), eq(runId), any(Map.class));
    }

    @Test
    void replaysExistingChildForSameOrchestrationKey() {
        UUID insertedId = UUID.randomUUID();
        AtomicReference<UUID> capturedId = new AtomicReference<>();
        AtomicReference<String> capturedHash = new AtomicReference<>();
        org.mockito.Mockito.doAnswer(invocation -> List.of(runId))
                .when(jdbc).query(org.mockito.ArgumentMatchers.startsWith("select id from agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
        when(jdbc.queryForList(org.mockito.ArgumentMatchers.startsWith("select id, role, orchestration_request_hash"), eq(projectId), eq(runId), eq("slot-1")))
                .thenReturn(List.of())
                .thenAnswer(invocation -> List.of(Map.of("id", insertedId, "role", "research", "orchestration_request_hash", capturedHash.get(), "status", "PAUSED")));
        org.mockito.Mockito.doAnswer(invocation -> {
            capturedId.set(invocation.getArgument(2, UUID.class));
            capturedHash.set(invocation.getArgument(5, String.class));
            return List.of(capturedId.get());
        }).when(jdbc).query(org.mockito.ArgumentMatchers.startsWith("insert into agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));

        var spec = new AgentRunService.ChildSpec("research", "slot-1", Map.of("intent", "DRAFT"));
        var first = service.spawnChildren(userId, projectId, runId, List.of(spec));
        var replay = service.spawnChildren(userId, projectId, runId, List.of(spec));

        assertEquals(capturedId.get(), first.get(0).get("id"));
        assertEquals(insertedId, replay.get(0).get("id"));
        assertEquals("slot-1", replay.get(0).get("orchestrationKey"));
        verify(jdbc, org.mockito.Mockito.times(1)).query(org.mockito.ArgumentMatchers.startsWith("insert into agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
    }

    @Test
    void rejectsDuplicateOrchestrationKeysWithinOneRequest() {
        var spec = new AgentRunService.ChildSpec("research", "slot-1", Map.of());
        var error = org.junit.jupiter.api.Assertions.assertThrows(com.aiwriter.backend.common.ApiException.class,
                () -> service.spawnChildren(userId, projectId, runId, List.of(spec, new AgentRunService.ChildSpec("draft", "slot-1", Map.of()))));
        assertEquals("DUPLICATE_CHILD_ORCHESTRATION_KEY", error.code());
    }

    @Test
    void rejectsConflictingReplayForSameOrchestrationKey() {
        org.mockito.Mockito.doAnswer(invocation -> List.of(runId))
                .when(jdbc).query(org.mockito.ArgumentMatchers.startsWith("select id from agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
        when(jdbc.queryForList(org.mockito.ArgumentMatchers.startsWith("select id, role, orchestration_request_hash"), eq(projectId), eq(runId), eq("slot-1")))
                .thenReturn(List.of(Map.of("id", UUID.randomUUID(), "role", "draft", "orchestration_request_hash", "different", "status", "PAUSED")));
        var error = org.junit.jupiter.api.Assertions.assertThrows(com.aiwriter.backend.common.ApiException.class,
                () -> service.spawnChildren(userId, projectId, runId, List.of(new AgentRunService.ChildSpec("research", "slot-1", Map.of()))));
        assertEquals("CHILD_ORCHESTRATION_KEY_CONFLICT", error.code());
    }

    @Test
    void scopesTheSameKeyToItsParentRun() {
        UUID secondParent = UUID.randomUUID();
        org.mockito.Mockito.doAnswer(invocation -> List.of(invocation.getArgument(2, UUID.class)))
                .when(jdbc).query(org.mockito.ArgumentMatchers.startsWith("select id from agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
        when(jdbc.queryForList(org.mockito.ArgumentMatchers.startsWith("select id, role, orchestration_request_hash"), eq(projectId), any(UUID.class), eq("same-slot")))
                .thenReturn(List.of());
        org.mockito.Mockito.doAnswer(invocation -> List.of(UUID.randomUUID()))
                .when(jdbc).query(org.mockito.ArgumentMatchers.startsWith("insert into agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));

        var first = service.spawnChildren(userId, projectId, runId, List.of(new AgentRunService.ChildSpec("research", "same-slot", Map.of())));
        var second = service.spawnChildren(userId, projectId, secondParent, List.of(new AgentRunService.ChildSpec("research", "same-slot", Map.of())));

        assertEquals(runId, first.get(0).get("parentRunId"));
        assertEquals(secondParent, second.get(0).get("parentRunId"));
        org.mockito.Mockito.verify(jdbc, org.mockito.Mockito.times(2)).query(org.mockito.ArgumentMatchers.startsWith("insert into agent_run"), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class));
    }
}
