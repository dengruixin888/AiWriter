package com.aiwriter.backend.ai.controller;

import com.aiwriter.backend.ai.service.LlmProxyService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/llm/proxy")
public class LlmProxyController {

    private final LlmProxyService llmProxyService;

    public LlmProxyController(LlmProxyService llmProxyService) {
        this.llmProxyService = llmProxyService;
    }

    /**
     * 云端托管模型推理代理端点，支持内置渠道鉴权、主备多渠道自动容灾与 Token 扣点核算
     */
    @PostMapping("/complete")
    public ResponseEntity<Map<String, Object>> complete(
            @RequestAttribute(value = "userId", required = false) UUID userId,
            @RequestHeader(value = "X-Request-ID", required = false) String requestId,
            @RequestBody Map<String, Object> body) {
        Map<String, Object> response = llmProxyService.complete(userId, requestId, body);
        return ResponseEntity.ok(response);
    }
}
