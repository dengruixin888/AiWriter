package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class AgentSnapshotServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final AgentSnapshotService service = new AgentSnapshotService(jdbc, authorization);
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();
    private final UUID runId = UUID.randomUUID();

    @Test
    void storesEncryptedSnapshotUnderCurrentDeviceLease() {
        when(jdbc.query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class))).thenAnswer(invocation -> {
            String sql = invocation.getArgument(0, String.class);
            return sql.contains("lease_user_id") ? List.of(runId) : List.of();
        });
        when(jdbc.update(anyString(), any(Object[].class))).thenReturn(1);

        Map<String, Object> result = service.put(userId, projectId, runId, "device-a", 0, "{\"version\":1,\"ciphertext\":\"opaque\"}");

        assertEquals(1L, result.get("revision"));
        verify(authorization).requireEdit(userId, projectId);
        verify(jdbc).update(org.mockito.ArgumentMatchers.startsWith("insert into agent_run_snapshot"), eq(runId), eq(projectId), eq(userId), eq(1L), eq("{\"version\":1,\"ciphertext\":\"opaque\"}"));
    }

    @Test
    void rejectsSavingWithoutCurrentDeviceLease() {
        when(jdbc.query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class))).thenReturn(List.of());

        var error = org.junit.jupiter.api.Assertions.assertThrows(ApiException.class,
                () -> service.put(userId, projectId, runId, "device-a", 0, "ciphertext"));

        assertEquals("AGENT_RUN_LEASE_MISMATCH", error.code());
        org.mockito.Mockito.verify(jdbc, org.mockito.Mockito.never()).update(anyString(), any(Object[].class));
    }

    @Test
    void detectsConcurrentSnapshotRevision() {
        when(jdbc.query(anyString(), any(org.springframework.jdbc.core.RowMapper.class), any(Object[].class))).thenAnswer(invocation -> {
            String sql = invocation.getArgument(0, String.class);
            if (sql.contains("lease_user_id")) return List.of(runId);
            return List.of(4L);
        });

        var error = org.junit.jupiter.api.Assertions.assertThrows(ApiException.class,
                () -> service.put(userId, projectId, runId, "device-a", 3, "ciphertext"));

        assertEquals("AGENT_SNAPSHOT_REVISION_CONFLICT", error.code());
        org.mockito.Mockito.verify(jdbc, org.mockito.Mockito.never()).update(anyString(), any(Object[].class));
    }

    @Test
    void limitsCiphertextAndScopesReadsToSnapshotOwner() {
        assertEquals("INVALID_AGENT_SNAPSHOT", org.junit.jupiter.api.Assertions.assertThrows(ApiException.class,
                () -> service.put(userId, projectId, runId, "device-a", 0, "x".repeat(2_100_001))).code());
        when(jdbc.queryForList(anyString(), eq(runId), eq(projectId), eq(userId))).thenReturn(List.of(Map.of("run_id", runId, "revision", 1L, "ciphertext", "opaque")));
        assertEquals("opaque", service.get(userId, projectId, runId).get("ciphertext"));
        verify(authorization).requireView(userId, projectId);
    }
}
