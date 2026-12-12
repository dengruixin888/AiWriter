package com.aiwriter.backend.agent.service;

import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

class TimelineConflictDetectorTest {
    @Test
    void marksDifferentValuesWhenIsoDateRangesOverlap() {
        var conflicts = TimelineConflictDetector.detect(List.of(
                fact("2024..2025", "加入巡夜队"),
                fact("2025-06", "离开巡夜队")));

        assertEquals(1, conflicts.size());
        assertEquals("POTENTIAL_TIMELINE_CONFLICT", conflicts.get(0).get("type"));
        assertEquals(2, ((List<?>) conflicts.get(0).get("factIds")).size());
    }

    @Test
    void leavesDisjointOrUnconfirmedFactsOutOfConflictResults() {
        var conflicts = TimelineConflictDetector.detect(List.of(
                fact("2020", "加入巡夜队"),
                fact("2021", "离开巡夜队"),
                fact("2020", "顾问巡夜队", "PROPOSED")));

        assertTrue(conflicts.isEmpty());
    }

    @Test
    void comparesUnknownTimelineLabelsOnlyWhenTheLabelsMatchExactly() {
        var conflicts = TimelineConflictDetector.detect(List.of(
                fact("第三年", "加入巡夜队"),
                fact("第三年", "离开巡夜队"),
                fact("第四年", "离开巡夜队")));

        assertEquals(1, conflicts.size());
    }

    private Map<String, Object> fact(String scope, String value) { return fact(scope, value, "CONFIRMED"); }
    private Map<String, Object> fact(String scope, String value, String status) {
        return Map.of("id", UUID.randomUUID(), "fact_type", "TIMELINE", "status", status,
                "subject_name", "林澈", "predicate", "归属", "object_value", value,
                "temporal_scope", scope, "source_path", "世界观/时间线.md");
    }
}
