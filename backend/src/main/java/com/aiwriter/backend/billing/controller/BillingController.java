package com.aiwriter.backend.billing.controller;

import com.aiwriter.backend.billing.service.BillingService;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/billing")
public class BillingController {
    private final BillingService billingService;

    public BillingController(BillingService billingService) {
        this.billingService = billingService;
    }

    @PostMapping("/orders")
    public Map<String, Object> createOrder(
            @RequestAttribute UUID userId,
            @RequestHeader(value = "Idempotency-Key", required = true) String idempotencyKey,
            @RequestBody Map<String, String> request) {
        String planKey = request.getOrDefault("planKey", "svip");
        String provider = request.getOrDefault("provider", "wechat");
        return billingService.createOrder(userId, planKey, provider, idempotencyKey);
    }

    @GetMapping("/orders/{orderId}")
    public Map<String, Object> getOrder(
            @RequestAttribute UUID userId,
            @PathVariable UUID orderId) {
        return billingService.getOrder(userId, orderId);
    }
}
