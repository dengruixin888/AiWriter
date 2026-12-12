package com.aiwriter.backend.control;

import com.aiwriter.backend.common.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EntitlementControllerTest {
    @Test
    void customModelAccessChecksOnlyTheUserEntitlement() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        UUID userId = UUID.randomUUID();
        when(jdbc.queryForObject(anyString(), eq(Boolean.class), eq(userId))).thenReturn(true);

        var result = new EntitlementController(jdbc).customModelAccess(userId);

        assertEquals(true, result.get("allowed"));
        assertEquals("custom_model", result.get("capability"));
        verify(jdbc).queryForObject(anyString(), eq(Boolean.class), eq(userId));
    }

    @Test
    void customModelAccessRejectsExpiredOrDisabledEntitlements() {
        JdbcTemplate jdbc = mock(JdbcTemplate.class);
        UUID userId = UUID.randomUUID();
        when(jdbc.queryForObject(anyString(), eq(Boolean.class), eq(userId))).thenReturn(false);

        ApiException error = assertThrows(ApiException.class, () -> new EntitlementController(jdbc).customModelAccess(userId));

        assertEquals("CUSTOM_MODEL_NOT_INCLUDED", error.code());
    }
}
