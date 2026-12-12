package com.aiwriter.backend.ai.service;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class LlmProxyServiceTest {

    private LlmProxyService service;
    private JdbcTemplate jdbc;
    private ObjectMapper mapper;

    @BeforeEach
    void setUp() {
        jdbc = Mockito.mock(JdbcTemplate.class);
        mapper = new ObjectMapper();
        service = new LlmProxyService(
                mapper,
                jdbc,
                "https://api.deepseek.com/v1",
                "", // empty key forces mock / local fallback
                "deepseek-chat",
                "https://dashscope.aliyuncs.com/compatible-mode/v1",
                "",
                "qwen-plus"
        );
    }

    @Test
    void testCompleteThrowsWhenMessagesEmpty() {
        assertThrows(ApiException.class, () -> {
            service.complete(UUID.randomUUID(), "req-1", Map.of("messages", List.of()));
        });
    }

    @Test
    void testCompleteFallbackToBuiltinMockWhenNoKeysConfigured() {
        UUID userId = UUID.randomUUID();
        Map<String, Object> req = Map.of(
                "messages", List.of(Map.of("role", "user", "content", "你好"))
        );

        Map<String, Object> result = service.complete(userId, UUID.randomUUID().toString(), req);

        assertNotNull(result);
        assertTrue(result.containsKey("content"));
        assertEquals("mock-builtin", result.get("provider"));

        Map<?, ?> usage = (Map<?, ?>) result.get("usage");
        assertNotNull(usage);
        assertTrue((int) usage.get("chargedPoints") > 0);
    }
}
