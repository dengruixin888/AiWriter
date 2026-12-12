package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.mockito.ArgumentCaptor;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EvaluationServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final EvaluationService service = new EvaluationService(jdbc, authorization, new ObjectMapper());
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();
    private final UUID requestId = UUID.randomUUID();

    @Test
    void replayAggregatesTraceUsageAndEvaluationRowsWithBoundedLimit() {
        when(jdbc.queryForList(anyString(), eq(projectId), eq(requestId), eq(requestId), eq(200))).thenReturn(List.of(Map.of("event_type", "MODEL_ROUND_COMPLETED")));
        Map<String, Object> replay = service.replay(userId, projectId, requestId, 500);
        assertEquals(requestId, replay.get("requestId"));
        assertEquals(1, ((List<?>) replay.get("trace")).size());
        verify(authorization).requireView(userId, projectId);
        verify(jdbc, org.mockito.Mockito.times(3)).queryForList(anyString(), eq(projectId), eq(requestId), eq(requestId), eq(200));
    }

    @Test
    void storesOnlyAllowlistedContentFreeEvaluationMetadata() throws Exception {
        ArgumentCaptor<String> encodedMetadata = ArgumentCaptor.forClass(String.class);
        service.record(userId, projectId, new EvaluationService.EvaluationRequest(
                requestId, UUID.randomUUID(), "USER_ACCEPTED", 1d,
                Map.of("source", "agent_panel", "intent", "world_query", "prompt", "private chapter text", "note", "private note")));

        verify(authorization).requireEdit(userId, projectId);
        verify(jdbc).update(anyString(), eq(requestId), any(), eq(projectId), eq(userId), eq("USER_ACCEPTED"), eq(1d), encodedMetadata.capture());
        var metadata = new ObjectMapper().readTree(encodedMetadata.getValue());
        assertEquals("AGENT_PANEL", metadata.get("source").asText());
        assertEquals("WORLD_QUERY", metadata.get("intent").asText());
        org.junit.jupiter.api.Assertions.assertFalse(metadata.has("prompt"));
        org.junit.jupiter.api.Assertions.assertFalse(metadata.has("note"));
    }
}
