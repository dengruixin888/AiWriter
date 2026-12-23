package com.aiwriter.backend.billing.controller;

import com.aiwriter.backend.billing.service.*;
import com.aiwriter.backend.billing.gateway.PaymentGateway;
import com.aiwriter.backend.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.*;

@RestController
@RequestMapping("/api/v1/payment/webhook")
public class PaymentNotificationController {
    private static final int MAX_BODY_BYTES=1024*1024;
    private final PaymentProviderService providers;private final PaymentOrderService orders;
    public PaymentNotificationController(PaymentProviderService providers,PaymentOrderService orders){this.providers=providers;this.orders=orders;}
    @PostMapping("/{id}")
    public ResponseEntity<?> receiveStable(@PathVariable UUID id,HttpServletRequest request)throws IOException {
        var account=providers.account(id,false);
        if(!PaymentProviderService.usesStableWebhook(account.key()))
            throw ApiException.badRequest("INVALID_WEBHOOK_PATH","此渠道需要带版本的回调地址");
        return receive(account,null,request);
    }

    @RequestMapping(value="/{id}/{revision}",method={RequestMethod.POST,RequestMethod.GET})
    public ResponseEntity<?> receive(@PathVariable UUID id,@PathVariable Integer revision,HttpServletRequest request)throws IOException {
        return receive(providers.revision(id,revision),revision,request);
    }

    private ResponseEntity<?> receive(PaymentGateway.Account account,Integer revision,HttpServletRequest request)throws IOException {
        if(request.getMethod().equals("GET")&&!account.key().equals("easypay"))throw ApiException.badRequest("INVALID_METHOD","此渠道仅接受 POST 通知");
        String body=body(request);
        Map<String,String> headers=new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
        Collections.list(request.getHeaderNames()).forEach(name->{
            String key=name.toLowerCase(Locale.ROOT);
            var values=Collections.list(request.getHeaders(name));
            if(Set.of("stripe-signature","x-timestamp","x-signature").contains(key)&&values.size()!=1)
                throw ApiException.badRequest("INVALID_PAYMENT_NOTIFICATION","支付通知签名头重复");
            if(!values.isEmpty())headers.put(key,values.getFirst());
        });
        var gateway=providers.gateway(account.key());
        if(PaymentProviderService.usesStableWebhook(account.key())) {
            String orderNo=gateway.notificationOrderNo(body);
            if(orderNo==null) {
                // Unrelated events still require authentication before acknowledgement.
                var verified=gateway.verify(account,body,headers);
                if(verified==null)return acknowledgement(account.key());
                orderNo=verified.orderNo();
            }
            var selected=providers.notificationAccount(account.id(),orderNo);
            if(!account.key().equals(selected.account().key()))
                throw ApiException.conflict("PROVIDER_SNAPSHOT_MISMATCH","支付订单渠道快照不匹配");
            // The routing hint never settles an order. Verify with its stored snapshot first.
            var notification=providers.gateway(selected.account().key()).verify(selected.account(),body,headers);
            if(notification==null||!orderNo.equals(notification.orderNo()))
                throw ApiException.badRequest("INVALID_PAYMENT_NOTIFICATION","支付通知订单标识不匹配");
            orders.accept(selected.account().id(),selected.revision(),notification);
        } else {
            var notification=gateway.verify(account,body,headers);
            orders.accept(account.id(),revision,notification);
        }
        return acknowledgement(account.key());
    }

    private String body(HttpServletRequest request)throws IOException {
        if(request.getContentLengthLong()>MAX_BODY_BYTES)
            throw ApiException.badRequest("PAYLOAD_TOO_LARGE","支付通知超出范围");
        byte[] bytes=request.getInputStream().readNBytes(MAX_BODY_BYTES+1);
        if(bytes.length>MAX_BODY_BYTES)throw ApiException.badRequest("PAYLOAD_TOO_LARGE","支付通知超出范围");
        if(request.getMethod().equals("GET")) {
            String query=Objects.requireNonNullElse(request.getQueryString(),"");
            if(query.length()>MAX_BODY_BYTES||query.getBytes(StandardCharsets.UTF_8).length>MAX_BODY_BYTES)
                throw ApiException.badRequest("PAYLOAD_TOO_LARGE","支付通知超出范围");
            return query;
        }
        try {
            return StandardCharsets.UTF_8.newDecoder().onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT).decode(ByteBuffer.wrap(bytes)).toString();
        } catch(CharacterCodingException e) {
            throw ApiException.badRequest("INVALID_PAYMENT_NOTIFICATION","支付通知必须使用有效 UTF-8");
        }
    }

    private ResponseEntity<?> acknowledgement(String key) {
        return switch(key){
            case "easypay","alipay" -> ResponseEntity.ok("success");
            case "wxpay" -> ResponseEntity.ok(Map.of("code","SUCCESS","message","成功"));
            default -> ResponseEntity.ok(Map.of("received",true));
        };
    }
}
