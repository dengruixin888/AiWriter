package com.aiwriter.backend.agent.service;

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

class ConsistencyServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final ConsistencyService service = new ConsistencyService(jdbc, authorization);
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();

    @Test
    void reportsConflictingConfirmedFactsBySubjectAndPredicate() {
        when(jdbc.queryForList(anyString(), eq(projectId))).thenReturn(List.of(
                Map.of("subject", "沈霜", "predicate", "能力", "object_value", "冰", "content", "冰", "confidence", 0.9),
                Map.of("subject", "沈霜", "predicate", "能力", "object_value", "火", "content", "火", "confidence", 0.8)
        ));
        Map<String, Object> result = service.checkMemoryConflicts(userId, projectId, 20);
        assertEquals(1, ((List<?>) result.get("conflicts")).size());
        verify(authorization).requireView(userId, projectId);
    }
}
