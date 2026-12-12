package com.aiwriter.backend.agent.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class WorldKnowledgeServiceTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final AuditService audit = mock(AuditService.class);
    private final WorldGraphService graph = mock(WorldGraphService.class);
    private final WorldKnowledgeService service = new WorldKnowledgeService(jdbc, authorization, audit, graph);
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();

    @Test
    @SuppressWarnings("unchecked")
    void indexesRevisionedDocumentsIntoBoundedChunks() {
        when(jdbc.query(anyString(), any(RowMapper.class), any(Object[].class))).thenReturn(List.of());
        Map<String, Object> result = service.index(userId, projectId,
                new WorldKnowledgeService.IndexRequest("世界观/规则.md", 7L, "设定内容".repeat(1500)));

        assertEquals("世界观/规则.md", result.get("path"));
        assertEquals(7L, result.get("revision"));
        assertEquals(3, result.get("chunkCount"));
        verify(authorization).requireEdit(userId, projectId);
        verify(jdbc, org.mockito.Mockito.times(3)).update(eq("insert into world_chunk(document_id, chunk_index, heading, content, token_count) values (?, ?, ?, ?, ?)"), any(Object[].class));
        verify(audit).record(eq("AGENT_WORLD_INDEX"), eq(userId), eq(projectId), any(UUID.class), any(Map.class));
    }



    @Test
    void reindexReplacesDocumentWhenContentChangesWithoutRevisionIncrement() {
        Map<String, Object> source = Map.of("path", "世界观/规则.md", "revision", 4L, "content", "新规则内容");
        when(jdbc.queryForList(anyString(), eq(projectId))).thenReturn(List.of(source));
        when(jdbc.queryForObject(anyString(), eq(Boolean.class), any(Object[].class))).thenReturn(false);
        when(jdbc.query(anyString(), any(RowMapper.class), any(Object[].class)))
                .thenReturn(List.of(UUID.randomUUID()))
                .thenReturn(List.of("previous-hash"));
        Map<String, Object> result = service.reindex(userId, projectId);
        assertEquals(1, result.get("updated"));
        verify(authorization).requireEdit(userId, projectId);
        verify(jdbc).update(eq("update world_document set content_hash = ?, content = ?, indexed_at = now() where id = ?"), any(Object[].class));
        verify(jdbc).update(eq("delete from world_chunk where document_id = ?"), any(Object[].class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void worldSearchUsesFullTextRecallAlongsideTermMatching() {
        when(jdbc.queryForList(anyString(), any(Object[].class))).thenReturn(List.of(Map.of("path", "世界观/规则.md")));
        List<Map<String, Object>> result = service.search(userId, projectId, "灵脉 规则", 8);
        assertEquals(1, result.size());
        org.mockito.ArgumentCaptor<String> sql = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(jdbc).queryForList(sql.capture(), any(Object[].class));
        org.junit.jupiter.api.Assertions.assertTrue(sql.getValue().contains("to_tsvector('simple'"));
        org.junit.jupiter.api.Assertions.assertTrue(sql.getValue().contains("plainto_tsquery('simple'"));
    }

    @Test
    void rejectsTraversalPathsBeforeWriting() {
        assertThrows(ApiException.class, () -> service.index(userId, projectId,
                new WorldKnowledgeService.IndexRequest("世界观/../outside.md", 1L, "x")));
        verify(authorization).requireEdit(userId, projectId);
        org.mockito.Mockito.verifyNoInteractions(jdbc);
    }
}
