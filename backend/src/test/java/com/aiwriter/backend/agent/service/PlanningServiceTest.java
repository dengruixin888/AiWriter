package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.mockito.ArgumentCaptor;

import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doAnswer;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.spy;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class PlanningServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();

    @Test
    void listsRecentProjectPlansForRecoveryWithBoundedLimit() {
        PlanningService service = new PlanningService(jdbc, new ObjectMapper(), authorization);
        when(jdbc.queryForList(anyString(), eq(projectId), eq(50))).thenReturn(java.util.List.of(Map.of("status", "PAUSED")));

        var plans = service.list(userId, projectId, null, 500);

        assertEquals(1, plans.size());
        assertEquals("PAUSED", plans.get(0).get("status"));
        verify(authorization).requireView(userId, projectId);
        verify(jdbc).queryForList(anyString(), eq(projectId), eq(50));
    }

    @Test
    void preservesRequestedGoalAndAddsWriteConfirmationForRewrite() {
        PlanningService service = spy(new PlanningService(jdbc, new ObjectMapper(), authorization));
        doAnswer(invocation -> Map.of("id", invocation.getArgument(2)))
                .when(service).get(eq(userId), eq(projectId), any(UUID.class));
        ArgumentCaptor<Object[]> planArgs = ArgumentCaptor.forClass(Object[].class);
        ArgumentCaptor<Object[]> stepArgs = ArgumentCaptor.forClass(Object[].class);
        String insertPlan = "insert into agent_plan(id, project_id, session_id, intent, goal, status, plan, max_steps, requires_confirmation, created_by) values (?, ?, ?, ?, ?, 'READY', ?::jsonb, ?, ?, ?)";
        String insertStep = "insert into agent_plan_step(plan_id, step_index, title, action, requires_confirmation) values (?, ?, ?, ?, ?)";

        service.create(userId, projectId, null, "REWRITE", "把这一段改成更克制的叙述", 8);

        verify(jdbc).update(eq(insertPlan), planArgs.capture());
        assertEquals("把这一段改成更克制的叙述", planArgs.getValue()[4]);
        verify(jdbc, times(5)).update(eq(insertStep), stepArgs.capture());
        assertTrue(stepArgs.getAllValues().stream().anyMatch(args -> "WRITE_FILE".equals(args[3]) && Boolean.TRUE.equals(args[4])));
    }
}
