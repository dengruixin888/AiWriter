package com.aiwriter.backend.billing.controller;

import com.aiwriter.backend.admin.AdminAuthorizationService;
import com.aiwriter.backend.billing.service.*;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/admin/payment")
public class PaymentAdminController {
    private final PaymentProviderService providers;private final PaymentOrderService orders;
    private final PaymentRefundService refunds;private final AdminAuthorizationService auth;private final AuditService audit;
    public PaymentAdminController(PaymentProviderService providers,PaymentOrderService orders,PaymentRefundService refunds,AdminAuthorizationService auth,AuditService audit){
        this.providers=providers;this.orders=orders;this.refunds=refunds;this.auth=auth;this.audit=audit;
    }
    private void root(UUID user){if(!auth.isRootAdmin(user))throw ApiException.forbidden();}
    private void read(UUID user){auth.requirePermission(user,"billing.view","membership");}
    @GetMapping("/config") public Map<String,Object> config(@RequestAttribute UUID userId){read(userId);var result=orders.config(true);result.put("adminsCanConfigure",auth.isRootAdmin(userId));return result;}
    @PutMapping("/config") public Map<String,Object> configure(@RequestAttribute UUID userId,@RequestBody Map<String,Boolean> body){
        root(userId);if(!body.containsKey("enabled"))throw ApiException.badRequest("INVALID_CONFIG","缺少开关值");providers.configure(Boolean.TRUE.equals(body.get("enabled")));
        audit.record("PAYMENT_CONFIG_UPDATE",userId,null,null,Map.of("enabled",Boolean.TRUE.equals(body.get("enabled"))));return config(userId);
    }
    @GetMapping("/providers") public List<Map<String,Object>> providers(@RequestAttribute UUID userId){root(userId);return providers.list(true);}
    @PostMapping("/providers") public Map<String,UUID> createProvider(@RequestAttribute UUID userId,@RequestBody PaymentProviderService.ProviderInput input){
        root(userId);UUID id=providers.save(null,input);audit.record("PAYMENT_PROVIDER_CREATE",userId,null,id,Map.of("key",input.key()));return Map.of("id",id);
    }
    @PutMapping("/providers/{id}") public Map<String,UUID> updateProvider(@RequestAttribute UUID userId,@PathVariable UUID id,@RequestBody PaymentProviderService.ProviderInput input){
        root(userId);providers.save(id,input);audit.record("PAYMENT_PROVIDER_UPDATE",userId,null,id,Map.of("key",input.key()));return Map.of("id",id);
    }
    @DeleteMapping("/providers/{id}") public void disable(@RequestAttribute UUID userId,@PathVariable UUID id){root(userId);providers.disable(id);audit.record("PAYMENT_PROVIDER_DISABLE",userId,null,id,Map.of());}
    @GetMapping("/orders") public Map<String,Object> orders(@RequestAttribute UUID userId,@RequestParam(defaultValue="1") int page,
            @RequestParam(name="page_size",defaultValue="20") int pageSize,@RequestParam(required=false) String status){read(userId);return orders.list(null,page,pageSize,status);}
    @GetMapping("/orders/{id}") public Map<String,Object> get(@RequestAttribute UUID userId,@PathVariable UUID id){read(userId);return orders.get(id,null);}
    @PostMapping("/orders/{id}/verify") public Map<String,Object> verify(@RequestAttribute UUID userId,@PathVariable UUID id){read(userId);return orders.verify(id,null);}
    @PostMapping("/orders/{id}/retry") public Map<String,Object> retry(@RequestAttribute UUID userId,@PathVariable UUID id){
        auth.requirePermission(userId,"billing.products","membership");return orders.fulfill(id);
    }
    @PostMapping("/orders/{id}/refund") public Map<String,Object> refund(@RequestAttribute UUID userId,@PathVariable UUID id){
        auth.requirePermission(userId,"billing.refund.request","membership");return refunds.execute(id,userId,false);
    }
    @PostMapping("/orders/{id}/refund/query") public Map<String,Object> queryRefund(@RequestAttribute UUID userId,@PathVariable UUID id){
        auth.requirePermission(userId,"billing.refund.request","membership");return refunds.execute(id,userId,true);
    }
}
