package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;

class UsageTraceServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final UsageTraceService service = new UsageTraceService(jdbc, new ObjectMapper(), authorization, mock(MeterRegistry.class));

    @Test
    void toolCompletionTraceStoresOnlyAllowlistedMetadata() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID projectId = UUID.randomUUID();
        UUID requestId = UUID.randomUUID();
        UUID runId = UUID.randomUUID();
        ArgumentCaptor<String> encodedData = ArgumentCaptor.forClass(String.class);

        service.trace(userId, projectId, new UsageTraceService.TraceRequest(
                requestId, runId, null, "TOOL_COMPLETED", 45L,
                Map.of("round", 2, "tool", "delete_file", "status", "blocked", "path", "private/chapter.md", "content", "private text")));

        verify(authorization).requireEdit(userId, projectId);
        verify(jdbc).update(anyString(), eq(requestId), eq(runId), isNull(), eq(projectId), eq(userId), eq("TOOL_COMPLETED"), eq(45L), encodedData.capture());
        var data = new ObjectMapper().readTree(encodedData.getValue());
        assertEquals(2, data.get("round").asInt());
        assertEquals("delete_file", data.get("tool").asText());
        assertEquals("BLOCKED", data.get("status").asText());
        assertFalse(data.has("path"));
        assertFalse(data.has("content"));
    }
}
