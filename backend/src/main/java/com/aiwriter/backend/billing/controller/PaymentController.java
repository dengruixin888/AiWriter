package com.aiwriter.backend.billing.controller;

import com.aiwriter.backend.billing.service.PaymentOrderService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/payment")
public class PaymentController {
    private final PaymentOrderService orders;
    public PaymentController(PaymentOrderService orders){this.orders=orders;}
    @GetMapping("/config") public Map<String,Object> config(){return orders.config(false);}
    @PostMapping("/orders") public Map<String,Object> create(@RequestAttribute UUID userId,
            @RequestHeader("Idempotency-Key") String retry,@RequestBody PaymentOrderService.CreateOrder input,HttpServletRequest request){
        return orders.create(userId,input,retry,request.getRemoteAddr());
    }
    @GetMapping("/orders/my") public Map<String,Object> list(@RequestAttribute UUID userId,@RequestParam(defaultValue="1") int page,
            @RequestParam(name="page_size",defaultValue="20") int pageSize,@RequestParam(required=false) String status){return orders.list(userId,page,pageSize,status);}
    @GetMapping("/orders/{id}") public Map<String,Object> get(@RequestAttribute UUID userId,@PathVariable UUID id){return orders.get(id,userId);}
    @PostMapping("/orders/{id}/verify") public Map<String,Object> verify(@RequestAttribute UUID userId,@PathVariable UUID id){return orders.verify(id,userId);}
    @PostMapping("/orders/{id}/cancel") public Map<String,Object> cancel(@RequestAttribute UUID userId,@PathVariable UUID id){return orders.cancel(id,userId);}
}
