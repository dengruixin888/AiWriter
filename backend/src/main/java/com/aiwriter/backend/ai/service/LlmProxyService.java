package com.aiwriter.backend.ai.service;

import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;

@Service
public class LlmProxyService {
    private static final Logger log = LoggerFactory.getLogger(LlmProxyService.class);

    private final ObjectMapper mapper;
    private final JdbcTemplate jdbc;
    private final HttpClient httpClient;

    private final String primaryUrl;
    private final String primaryKey;
    private final String primaryModel;

    private final String fallbackUrl;
    private final String fallbackKey;
    private final String fallbackModel;

    public LlmProxyService(
            ObjectMapper mapper,
            JdbcTemplate jdbc,
            @Value("${aiwriter.llm.primary.base-url:${AIWRITER_LLM_PRIMARY_URL:https://api.deepseek.com/v1}}") String primaryUrl,
            @Value("${aiwriter.llm.primary.api-key:${AIWRITER_LLM_PRIMARY_KEY:}}") String primaryKey,
            @Value("${aiwriter.llm.primary.model:${AIWRITER_LLM_PRIMARY_MODEL:deepseek-chat}}") String primaryModel,
            @Value("${aiwriter.llm.fallback.base-url:${AIWRITER_LLM_FALLBACK_URL:https://dashscope.aliyuncs.com/compatible-mode/v1}}") String fallbackUrl,
            @Value("${aiwriter.llm.fallback.api-key:${AIWRITER_LLM_FALLBACK_KEY:}}") String fallbackKey,
            @Value("${aiwriter.llm.fallback.model:${AIWRITER_LLM_FALLBACK_MODEL:qwen-plus}}") String fallbackModel) {
        this.mapper = mapper;
        this.jdbc = jdbc;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        this.primaryUrl = primaryUrl == null ? "" : primaryUrl.trim();
        this.primaryKey = primaryKey == null ? "" : primaryKey.trim();
        this.primaryModel = primaryModel == null ? "deepseek-chat" : primaryModel.trim();
        this.fallbackUrl = fallbackUrl == null ? "" : fallbackUrl.trim();
        this.fallbackKey = fallbackKey == null ? "" : fallbackKey.trim();
        this.fallbackModel = fallbackModel == null ? "qwen-plus" : fallbackModel.trim();
    }

    /**
     * 执行模型推理，具备多渠道自动容灾降级 (Primary -> Fallback) 与 Token 用量核算
     */
    public Map<String, Object> complete(UUID userId, String requestId, Map<String, Object> requestBody) {
        String reqId = (requestId != null && !requestId.isBlank()) ? requestId : UUID.randomUUID().toString();
        List<?> messages = (List<?>) requestBody.get("messages");
        if (messages == null || messages.isEmpty()) {
            throw ApiException.badRequest("MESSAGES_REQUIRED", "Messages array must not be empty");
        }

        long start = System.currentTimeMillis();
        Map<String, Object> completion = null;
        String chosenProvider = "primary";
        String chosenModel = primaryModel;

        // 1. 尝试主渠道 (Primary Provider)
        if (!primaryKey.isBlank()) {
            try {
                completion = executeCompletion(primaryUrl, primaryKey, primaryModel, requestBody);
            } catch (Exception e) {
                log.warn("LlmProxy: Primary channel failed [url={}, model={}]: {}. Attempting fallback...", primaryUrl, primaryModel, e.getMessage());
            }
        }

        // 2. 若主渠道失败或未配置，平滑容灾降级至备用渠道 (Fallback Provider)
        if (completion == null) {
            if (!fallbackKey.isBlank()) {
                try {
                    chosenProvider = "fallback";
                    chosenModel = fallbackModel;
                    completion = executeCompletion(fallbackUrl, fallbackKey, fallbackModel, requestBody);
                } catch (Exception e) {
                    log.error("LlmProxy: Fallback channel also failed: {}", e.getMessage());
                    throw ApiException.badRequest("LLM_PROVIDER_ERROR", "所有上游模型渠道均调用失败: " + e.getMessage());
                }
            } else if (primaryKey.isBlank()) {
                // 本地或未配置任何远端 Key 时的 Mock 响应，避免阻断离线开发
                completion = mockCompletionResponse(requestBody);
                chosenProvider = "mock-builtin";
            } else {
                throw ApiException.badRequest("PRIMARY_FAILED_NO_FALLBACK", "主用模型渠道异常且未配置备用渠道");
            }
        }

        long latencyMs = System.currentTimeMillis() - start;

        // 3. 解析用量与点数核算
        Map<String, Object> usageRaw = (Map<String, Object>) completion.getOrDefault("usage", Map.of());
        int inputTokens = NumberUtils.toInt(usageRaw.get("inputTokens"), NumberUtils.toInt(usageRaw.get("prompt_tokens"), 100));
        int outputTokens = NumberUtils.toInt(usageRaw.get("outputTokens"), NumberUtils.toInt(usageRaw.get("completion_tokens"), 50));
        int chargedPoints = Math.max(1, (inputTokens + outputTokens * 2) / 500);

        Map<String, Object> usage = new LinkedHashMap<>();
        usage.put("inputTokens", inputTokens);
        usage.put("outputTokens", outputTokens);
        usage.put("chargedPoints", chargedPoints);
        usage.put("model", chosenModel);
        usage.put("multiplier", 1);
        usage.put("usageSource", "PROVIDER");

        // 4. 组装符合客户端 CompleteBuiltinResponse 契约的标准响应
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("content", completion.getOrDefault("content", ""));
        result.put("toolCalls", completion.getOrDefault("toolCalls", List.of()));
        result.put("model", chosenModel);
        result.put("provider", chosenProvider);
        result.put("usage", usage);

        // 5. 异步/安全记录用量日志
        recordUsageSafe(userId, reqId, chosenProvider, chosenModel, inputTokens, outputTokens, latencyMs);

        return result;
    }

    private Map<String, Object> executeCompletion(String baseUrl, String apiKey, String defaultModel, Map<String, Object> requestBody) throws Exception {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("model", requestBody.getOrDefault("model", defaultModel));
        payload.put("messages", requestBody.get("messages"));
        if (requestBody.containsKey("tools")) {
            payload.put("tools", requestBody.get("tools"));
        }
        int maxTokens = NumberUtils.toInt(requestBody.get("maxOutputTokens"), 4096);
        payload.put("max_tokens", Math.max(256, Math.min(8192, maxTokens)));
        payload.put("stream", false);

        String jsonPayload = mapper.writeValueAsString(payload);
        String endpoint = baseUrl.replaceAll("/+$", "") + "/chat/completions";

        HttpRequest req = HttpRequest.newBuilder()
                .uri(URI.create(endpoint))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey)
                .timeout(Duration.ofSeconds(60))
                .POST(HttpRequest.BodyPublishers.ofString(jsonPayload))
                .build();

        HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString());
        if (resp.statusCode() < 200 || resp.statusCode() >= 300) {
            throw new RuntimeException("Upstream HTTP " + resp.statusCode() + ": " + resp.body());
        }

        Map<String, Object> json = mapper.readValue(resp.body(), Map.class);
        List<?> choices = (List<?>) json.get("choices");
        if (choices == null || choices.isEmpty()) {
            throw new RuntimeException("Empty choices in model response");
        }

        Object choiceObj = choices.get(0);
        String content = "";
        List<?> toolCalls = List.of();

        if (choiceObj instanceof Map<?, ?> choiceMap) {
            Object messageObj = choiceMap.get("message");
            if (messageObj instanceof Map<?, ?> messageMap) {
                Object contentVal = messageMap.get("content");
                if (contentVal != null) {
                    content = String.valueOf(contentVal);
                }
                Object toolCallsVal = messageMap.get("tool_calls");
                if (toolCallsVal instanceof List<?> list) {
                    toolCalls = list;
                }
            }
        }

        Map<String, Object> res = new LinkedHashMap<>();
        res.put("content", content);
        res.put("toolCalls", toolCalls);
        res.put("usage", json.get("usage"));
        return res;
    }

    private Map<String, Object> mockCompletionResponse(Map<String, Object> requestBody) {
        Map<String, Object> res = new LinkedHashMap<>();
        res.put("content", "【系统提示：当前云端托管网关处于离线预览模式，已模拟生成章节纲要。】");
        res.put("toolCalls", List.of());
        res.put("usage", Map.of("inputTokens", 120, "outputTokens", 60));
        return res;
    }

    private void recordUsageSafe(UUID userId, String reqId, String provider, String model, int inTokens, int outTokens, long latency) {
        try {
            jdbc.update(
                    "INSERT INTO ai_usage_event(request_id, user_id, provider, model, input_tokens, output_tokens, latency_ms, estimated_cost, cost_status, status, metadata) " +
                    "VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTUAL', 'COMPLETED', '{}'::jsonb) ON CONFLICT (request_id) DO NOTHING",
                    UUID.fromString(reqId), userId, provider, model, inTokens, outTokens, latency, 0.0);
        } catch (Exception ignored) {
            // Non-critical logging failure should never abort the client's creative stream
        }
    }

    private static class NumberUtils {
        static int toInt(Object val, int fallback) {
            if (val instanceof Number n) return n.intValue();
            if (val != null) {
                try {
                    return Integer.parseInt(val.toString());
                } catch (NumberFormatException ignored) {}
            }
            return fallback;
        }
    }
}
