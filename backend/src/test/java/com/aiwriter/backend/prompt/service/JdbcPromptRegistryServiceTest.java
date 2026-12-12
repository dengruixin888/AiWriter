package com.aiwriter.backend.prompt.service;

import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class JdbcPromptRegistryServiceTest {
    @Test
    void globalDirectoryReturnsOnlyEnabledNonArchivedPrompts() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        when(jdbc.query(anyString(), any(RowMapper.class))).thenAnswer(invocation -> {
            String sql = invocation.getArgument(0, String.class);
            assertTrue(sql.contains("where enabled = true and archived_at is null"));
            assertTrue(sql.contains("order by updated_at desc"));
            return List.of(new PromptRegistryService.PromptSummary("scene_review", "场景复盘", "检查场景目标与冲突。"));
        });

        List<PromptRegistryService.PromptSummary> result = new JdbcPromptRegistryService(jdbc).listPublishedPrompts();

        assertEquals(1, result.size());
        assertEquals("scene_review", result.getFirst().promptKey());
    }
}
