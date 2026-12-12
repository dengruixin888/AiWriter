package com.aiwriter.backend.task.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class TaskSubmissionServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final TaskEventService events = mock(TaskEventService.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final TaskSubmissionService service = new TaskSubmissionService(jdbc, events, authorization, 3);

    @Test
    void submitsOnlyAllowlistedMetadataTaskAndCreatesQueuedEvent() {
        UUID userId = UUID.randomUUID();
        UUID projectId = UUID.randomUUID();
        UUID taskId = UUID.randomUUID();
        when(jdbc.queryForObject(contains("select count(*)"), eq(Integer.class), eq(projectId), eq(userId))).thenReturn(0);
        when(jdbc.query(contains("for update"), any(org.springframework.jdbc.core.RowMapper.class), eq(projectId), eq(userId))).thenReturn(java.util.List.of(projectId));
        when(events.createTask(eq(userId), eq(projectId), isNull(), eq("WORLD_REINDEX"), anyMap())).thenReturn(taskId);

        Map<String, Object> result = service.submit(userId, projectId, "world_reindex", null);

        assertEquals(taskId, result.get("id"));
        assertEquals("QUEUED", result.get("status"));
        verify(authorization).requireEdit(userId, projectId);
        verify(events).append(taskId, "TASK_QUEUED", Map.of("taskType", "WORLD_REINDEX"));
        verify(events).createTask(eq(userId), eq(projectId), isNull(), eq("WORLD_REINDEX"), eq(Map.of("kind", "WORLD_REINDEX")));
    }

    @Test
    void rejectsArbitraryTaskTypesBeforeAuthorizationOrPersistence() {
        assertThrows(ApiException.class, () -> service.submit(UUID.randomUUID(), UUID.randomUUID(), "CUSTOM", null));
        verifyNoInteractions(jdbc, events, authorization);
    }

    @Test
    void rejectsSessionsFromAnotherProjectAndEnforcesActiveTaskQuota() {
        UUID userId = UUID.randomUUID();
        UUID projectId = UUID.randomUUID();
        UUID sessionId = UUID.randomUUID();
        when(jdbc.queryForObject(contains("select exists"), eq(Boolean.class), eq(sessionId), eq(projectId))).thenReturn(false);
        assertThrows(ApiException.class, () -> service.submit(userId, projectId, "MEMORY_CONSISTENCY", sessionId));
        verifyNoInteractions(events);

        when(jdbc.queryForObject(contains("select exists"), eq(Boolean.class), eq(sessionId), eq(projectId))).thenReturn(true);
        when(jdbc.queryForObject(contains("select count(*)"), eq(Integer.class), eq(projectId), eq(userId))).thenReturn(3);
        when(jdbc.query(contains("for update"), any(org.springframework.jdbc.core.RowMapper.class), eq(projectId), eq(userId))).thenReturn(java.util.List.of(projectId));
        assertThrows(ApiException.class, () -> service.submit(userId, projectId, "MEMORY_CONSISTENCY", sessionId));
        verify(authorization, times(2)).requireView(userId, projectId);
        verifyNoInteractions(events);
    }
}
