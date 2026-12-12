package com.aiwriter.backend.billing.controller;

import com.aiwriter.backend.billing.service.BillingService;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/billing/webhooks")
public class BillingWebhookController {
    private final BillingService billingService;
    private final ObjectMapper mapper;

    public BillingWebhookController(BillingService billingService, ObjectMapper mapper) {
        this.billingService = billingService;
        this.mapper = mapper;
    }

    @PostMapping("/afdian")
    public ResponseEntity<Map<String, Object>> handleAfdianWebhook(
            @RequestParam(value = "token", required = false) String tokenParam,
            @RequestHeader(value = "X-Afdian-Token", required = false) String tokenHeader,
            @RequestBody String rawBody) throws Exception {
        String token = (tokenParam != null && !tokenParam.isBlank()) ? tokenParam : tokenHeader;
        Map<String, Object> payload = mapper.readValue(rawBody, new TypeReference<Map<String, Object>>() {});
        Map<String, Object> result = billingService.processAfdianWebhook(payload, token);
        return ResponseEntity.ok(result);
    }

    @PostMapping("/{provider}")
    public ResponseEntity<Map<String, Object>> handleWebhook(
            @PathVariable String provider,
            @RequestHeader(value = "X-Provider-Signature", required = false) String signatureHeader,
            @RequestBody String rawBody) throws Exception {
        Map<String, Object> payload = mapper.readValue(rawBody, new TypeReference<Map<String, Object>>() {});
        Map<String, Object> result = billingService.processWebhook(provider, rawBody, signatureHeader, payload);
        return ResponseEntity.ok(result);
    }
}
