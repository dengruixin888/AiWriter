package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.Map;
import java.util.UUID;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WorldGraphServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final WorldGraphService service = new WorldGraphService(jdbc, authorization);
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();

    @Test
    void extractsRevisionedEntityRelationshipFactAndTimelineProposals() {
        Map<String, Integer> result = service.indexDocument(projectId, "世界观/人物.md", 7L, String.join("\n",
                "## 人物：林澈",
                "实体：LOCATION|雾港|沿海贸易城镇",
                "事实：林澈|持有|黑刃",
                "关系：林澈|信任|顾遥",
                "时间线：第3年|林澈|加入|巡夜队",
                "时间线：缺少字段"));

        assertEquals(2, result.get("entities"));
        assertEquals(3, result.get("facts"));
        verify(jdbc, org.mockito.Mockito.times(2)).update(org.mockito.ArgumentMatchers.contains("insert into world_entity"), any(Object[].class));
        verify(jdbc, org.mockito.Mockito.times(3)).update(org.mockito.ArgumentMatchers.contains("insert into world_fact"), any(Object[].class));
    }

    @Test
    void onlyAllowsReviewStatusesAndRequiresProjectEdit() {
        when(jdbc.update(anyString(), any(Object[].class))).thenReturn(1);
        UUID factId = UUID.randomUUID();
        Map<String, Object> updated = service.updateStatus(userId, projectId, "FACT", factId, "CONFIRMED");

        assertEquals("CONFIRMED", updated.get("status"));
        verify(authorization).requireEdit(userId, projectId);
        verify(jdbc).update(org.mockito.ArgumentMatchers.startsWith("update world_fact"), any(Object[].class));
        assertThrows(ApiException.class, () -> service.updateStatus(userId, projectId, "FACT", factId, "PENDING"));
    }

    @Test
    void confirmedTimelineSearchResultsCarryConflictMarkers() {
        UUID firstId = UUID.randomUUID(), secondId = UUID.randomUUID();
        Map<String, Object> first = timelineFact(firstId, "2024..2025", "加入巡夜队");
        Map<String, Object> second = timelineFact(secondId, "2025", "离开巡夜队");
        org.mockito.Mockito.when(jdbc.queryForList(anyString(), any(Object[].class))).thenAnswer(invocation -> {
            String sql = invocation.getArgument(0, String.class);
            if (sql.contains("from world_entity e")) return List.of();
            if (sql.contains("select f.id, 'GRAPH_FACT'")) return List.of(first, second);
            if (sql.contains("select f.id, f.fact_type")) return List.of(first, second);
            if (sql.contains("from world_fact f")) return List.of(first, second);
            return List.of();
        });

        List<Map<String, Object>> results = service.searchConfirmed(projectId, "林澈", 8);

        assertEquals(2, results.size());
        assertEquals(true, results.get(0).get("timelineConflict"));
        assertEquals(true, results.get(1).get("timelineConflict"));
        assertEquals(List.of(secondId), results.get(0).get("conflictingFactIds"));
        assertEquals(List.of(firstId), results.get(1).get("conflictingFactIds"));
        verify(jdbc, org.mockito.Mockito.times(2)).queryForList(org.mockito.ArgumentMatchers.contains("d.content_hash = f.source_hash"), any(Object[].class));
    }

    private Map<String, Object> timelineFact(UUID id, String scope, String value) {
        return Map.of("id", id, "kind", "GRAPH_FACT", "fact_type", "TIMELINE", "status", "CONFIRMED",
                "subject_name", "林澈", "predicate", "归属", "object_value", value,
                "temporal_scope", scope, "source_path", "世界观/时间线.md", "source_revision", 1);
    }
}
