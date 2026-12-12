package com.aiwriter.backend.chat.controller;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.project.service.ProjectAuthorizationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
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
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class SessionControllerTest {
    private final JdbcTemplate jdbc = mock(JdbcTemplate.class);
    private final ProjectAuthorizationService authorization = mock(ProjectAuthorizationService.class);
    private final SessionController controller = new SessionController(jdbc, authorization, new ObjectMapper());
    private final UUID userId = UUID.randomUUID();
    private final UUID projectId = UUID.randomUUID();
    private final UUID sessionId = UUID.randomUUID();

    @BeforeEach
    @SuppressWarnings("unchecked")
    void authorizeSessionLookup() {
        when(jdbc.query(anyString(), any(RowMapper.class), eq(userId), eq(sessionId))).thenReturn(List.of(projectId));
    }

    @Test
    void upsertsMessagesWithStableClientIdsAndRefreshesSessionOrder() throws Exception {
        String clientMessageId = "ui-message-1";
        Map<String, Object> saved = Map.of("id", clientMessageId, "role", "USER", "content", "hello");
        when(jdbc.queryForMap(anyString(), any(Object[].class))).thenReturn(saved);

        Map<String, Object> result = controller.upsertMessage(userId, sessionId,
                new SessionController.MessageRequest(clientMessageId, "hello", "user", Map.of("mode", "chat")));

        assertEquals(saved, result);
        verify(authorization).requireEdit(userId, projectId);
        verify(jdbc).queryForMap(org.mockito.ArgumentMatchers.contains("on conflict (session_id, client_message_id)"), any(Object[].class));
        verify(jdbc).update("update conversation_session set updated_at = now() where id = ?", sessionId);
    }

    @Test
    void rejectsUnsupportedMessageRolesBeforeWriting() {
        assertThrows(ApiException.class, () -> controller.upsertMessage(userId, sessionId,
                new SessionController.MessageRequest("ui-message-1", "hello", "system", Map.of())));

        verify(jdbc, never()).queryForMap(anyString(), any(Object[].class));
        verify(authorization).requireEdit(userId, projectId);
    }

    @Test
    void deletesMessagesByClientIdAsWellAsDatabaseId() {
        controller.deleteMessages(userId, sessionId, new SessionController.DeleteMessagesRequest(List.of("ui-message-1")));

        verify(jdbc).update(org.mockito.ArgumentMatchers.contains("client_message_id in"), any(Object[].class));
        verify(jdbc).update("update conversation_session set updated_at = now() where id = ?", sessionId);
    }
}
