package com.aiwriter.backend.ai.service;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.billing.service.BillingService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.jdbc.core.RowMapper;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class LlmProxyServiceTest {

    private LlmProxyService service;
    private JdbcTemplate jdbc;
    private final BillingService billing = Mockito.mock(BillingService.class);
    private ObjectMapper mapper;

    @BeforeEach
    void setUp() {
        jdbc = Mockito.mock(JdbcTemplate.class);
        Mockito.when(jdbc.queryForObject("select preferred from platform_route where id", String.class)).thenReturn("primary");
        mapper = new ObjectMapper();
        service = new LlmProxyService(
                mapper,
                jdbc,
                Mockito.mock(TransactionTemplate.class),
                billing,
                true,
                "https://api.deepseek.com/v1",
                "",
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
    void noConfiguredChannelsFailsWithoutCharging() {
        UUID userId = UUID.randomUUID();
        Map<String, Object> req = Map.of(
                "messages", List.of(Map.of("role", "user", "content", "你好"))
        );

        var error = assertThrows(ApiException.class,
                () -> service.complete(userId, UUID.randomUUID().toString(), req));
        assertEquals("LLM_PROVIDER_ERROR", error.code());
        Mockito.verifyNoInteractions(billing);
    }

    @Test
    void localHttpProviderUsageIsReturnedAndChargedFromTheProviderSnapshot() throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/chat/completions", exchange -> {
            exchange.getRequestBody().readAllBytes();
            byte[] response = ("{" +
                    "\"choices\":[{\"message\":{\"content\":\"hello\"},\"finish_reason\":\"stop\"}]," +
                    "\"usage\":{\"prompt_tokens\":1000,\"completion_tokens\":250}}" )
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        server.start();
        try {
            TransactionTemplate tx = Mockito.mock(TransactionTemplate.class);
            Mockito.doNothing().when(tx).executeWithoutResult(Mockito.any());
            Mockito.when(tx.execute(Mockito.any())).thenReturn(Boolean.TRUE);
            Mockito.when(jdbc.queryForObject("select preferred from platform_route where id", String.class)).thenReturn("primary");
            java.sql.ResultSet rateRow = Mockito.mock(java.sql.ResultSet.class);
            Mockito.when(rateRow.getInt(1)).thenReturn(1);
            Mockito.when(rateRow.getBigDecimal(2)).thenReturn(new java.math.BigDecimal("1"));
            Mockito.when(rateRow.getBigDecimal(3)).thenReturn(new java.math.BigDecimal("2"));
            Mockito.when(rateRow.getBigDecimal(4)).thenReturn(new java.math.BigDecimal("1000"));
            Mockito.when(rateRow.getBigDecimal(5)).thenReturn(new java.math.BigDecimal("2000"));
            Mockito.when(jdbc.query(Mockito.anyString(), Mockito.any(RowMapper.class), Mockito.eq("local-model")))
                    .thenAnswer(invocation -> List.of(((RowMapper<?>) invocation.getArgument(1)).mapRow(rateRow, 1)));
            Mockito.when(jdbc.queryForObject(Mockito.contains("select coalesce(sum(delta)"), Mockito.eq(Long.class), Mockito.any()))
                    .thenReturn(100L);
            Mockito.when(jdbc.queryForObject(Mockito.contains("select id from app_user"), Mockito.eq(UUID.class), Mockito.any()))
                    .thenReturn(UUID.randomUUID());
            Mockito.when(jdbc.update(Mockito.anyString(), (Object[]) Mockito.any(Object[].class))).thenReturn(1);
            LlmProxyService local = new LlmProxyService(mapper, jdbc, tx, billing, true,
                    "http://127.0.0.1:" + server.getAddress().getPort(), "test-key", "local-model",
                    "http://127.0.0.1:1", "", "fallback");

            Map<String, Object> result = local.complete(UUID.randomUUID(), UUID.randomUUID().toString(),
                    Map.of("messages", List.of(Map.of("role", "user", "content", "hi"))));
            assertEquals("hello", result.get("content"));
            Map<?, ?> usage = (Map<?, ?>) result.get("usage");
            assertEquals(2L, usage.get("chargedPoints"));
            assertEquals("PROVIDER", usage.get("usageSource"));
        } finally {
            server.stop(0);
        }
    }
}
