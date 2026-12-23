package com.aiwriter.backend.billing.service;

import com.aiwriter.backend.billing.gateway.PaymentGateway.*;
import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;

@Service
public class PaymentRefundService {
    private final JdbcTemplate db;
    private final PaymentProviderService providers;
    private final PaymentOrderService orders;
    private final TransactionTemplate tx;
    public PaymentRefundService(JdbcTemplate db,PaymentProviderService providers,PaymentOrderService orders,PlatformTransactionManager manager) {
        this.db=db;this.providers=providers;this.orders=orders;this.tx=new TransactionTemplate(manager);
        // Channel results must survive a later entitlement transaction rolling back.
        this.tx.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }
    public Map<String,Object> execute(UUID order,UUID actor,boolean queryOnly) {
        // The refund must already have passed the existing independent approval workflow.
        Map<String,Object> claim=tx.execute(status->{
            var current=orders.get(order,null);
            db.queryForObject("select id from app_user where id=? for update",UUID.class,current.get("user_id"));
            var paid=db.queryForMap("select * from subscription_order where id=? for update",order);
            if("REFUNDED".equals(paid.get("status")))return Map.of("complete",true);
            if(!"PAID".equals(paid.get("status"))||paid.get("refund_requested_at")==null||
                    !Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from admin_approval_request where target_id=? and action_type='REFUND_REQUEST' and status='APPROVED')",Boolean.class,order)))
                throw ApiException.conflict("REFUND_APPROVAL_REQUIRED","请先通过复核中心批准此订单的退款申请");
            if(paid.get("gateway_snapshot_cipher")==null)throw ApiException.badRequest("LEGACY_ORDER","历史订单需在原渠道退款");
            var prior=db.queryForList("select * from payment_refund where order_id=? for update",order);
            boolean fresh=prior.isEmpty();
            if(queryOnly&&fresh)throw ApiException.badRequest("REFUND_NOT_STARTED","尚未发起渠道退款");
            UUID id=fresh?UUID.randomUUID():(UUID)prior.getFirst().get("id");
            if(fresh)db.update("insert into payment_refund(id,order_id,amount_minor,currency,reason,requested_by) values(?,?,?,?,?,?)",
                    id,order,paid.get("amount_minor"),paid.get("currency"),"已批准整单退款",actor);
            if(!fresh&&!queryOnly&&"FAILED".equals(prior.getFirst().get("status"))&&
                    !"SUCCEEDED".equals(prior.getFirst().get("gateway_status")))
                throw ApiException.conflict("REFUND_FAILED","渠道退款已失败，请先查询渠道结果后人工处理");
            UUID token=UUID.randomUUID();
            if(db.update("update payment_refund set operation_token=?,operation_until=now()+interval '90 seconds' where id=? and status in ('PENDING','FAILED') and (operation_until is null or operation_until<now())",token,id)!=1)
                throw ApiException.conflict("REFUND_BUSY","退款正在处理中，请稍后刷新记录");
            Map<String,Object> result=new HashMap<>(paid);result.put("refund",db.queryForMap("select * from payment_refund where id=?",id));
            result.put("fresh",fresh);result.put("token",token);return result;
        });
        if(Boolean.TRUE.equals(claim.get("complete")))return orders.get(order,null);
        @SuppressWarnings("unchecked") Map<String,Object> refund=(Map<String,Object>)claim.get("refund");
        UUID id=(UUID)refund.get("id");UUID token=(UUID)claim.get("token");
        try {
            if("SUCCEEDED".equals(refund.get("gateway_status"))) {
                // A confirmed success needs only the local transaction, including for channels without queries.
                validate(refund,claim,storedResult(refund));
                finalizeResult(order,id,token);
                return orders.get(order,null);
            }
            var account=providers.snapshot((String)claim.get("gateway_snapshot_cipher"));
            String refundNo=(String)refund.get("gateway_refund_no");
            var request=new RefundRequest((String)claim.get("merchant_order_no"),(String)claim.get("provider_order_id"),
                    refundNo==null?"rf"+id.toString().replace("-",""):refundNo,((Number)refund.get("amount_minor")).longValue(),
                    (String)refund.get("currency"),(String)refund.get("reason"));
            var gateway=providers.gateway(account.key());
            RefundResult response;
            if(Boolean.TRUE.equals(claim.get("fresh")))response=gateway.refund(account,request);
            else {
                try {response=gateway.queryRefund(account,request);}
                catch(ApiException e) {
                    // Retry only an idempotent merchant refund reference after a definitive not-found query.
                    if(queryOnly||refund.get("gateway_refund_no")!=null||!Set.of("REFUND_NOT_FOUND","GATEWAY_REFUND_NOT_FOUND","GATEWAY_ORDER_NOT_FOUND").contains(e.code())||
                            !Set.of("stripe","airwallex","alipay","wxpay").contains(account.key()))throw e;
                    response=gateway.refund(account,request);
                }
            }
            validate(refund,claim,response);
            recordGatewayResult(id,token,response);
            finalizeResult(order,id,token);
        }finally{db.update("update payment_refund set operation_token=null,operation_until=null where id=? and operation_token=?",id,token);}
        return orders.get(order,null);
    }
    private static void validate(Map<String,Object> refund,Map<String,Object> order,RefundResult result) {
        if(result==null||result.refundNo()==null||result.refundNo().isBlank()||
                (refund.get("gateway_refund_no")!=null&&!Objects.equals(refund.get("gateway_refund_no"),result.refundNo()))||
                result.amountMinor()!=((Number)refund.get("amount_minor")).longValue()||
                !String.valueOf(refund.get("currency")).equalsIgnoreCase(result.currency())||
                !Objects.equals(order.get("provider_order_id"),result.tradeNo())||result.status()==null||!Set.of("PENDING","SUCCEEDED","FAILED").contains(result.status()))
            throw ApiException.conflict("REFUND_MISMATCH","退款交易、金额或币种不符，请人工查单");
    }
    private RefundResult storedResult(Map<String,Object> refund) {
        if(!(refund.get("gateway_result_cipher") instanceof String cipher)||cipher.isBlank())
            throw ApiException.conflict("REFUND_RESULT_INVALID","缺少已确认的渠道退款结果，请人工核对");
        var data=providers.unsealData(cipher);
        try {
            var result=new RefundResult((String)data.get("refundNo"),(String)data.get("status"),
                    ((Number)data.get("amountMinor")).longValue(),(String)data.get("currency"),(String)data.get("tradeNo"));
            if(!Objects.equals(refund.get("gateway_status"),result.status())||
                    !Objects.equals(refund.get("gateway_refund_no"),result.refundNo()))throw new IllegalArgumentException();
            return result;
        } catch(Exception e) {
            throw ApiException.conflict("REFUND_RESULT_INVALID","已保存的渠道退款结果无效，请人工核对");
        }
    }
    private void recordGatewayResult(UUID refund,UUID token,RefundResult response) {
        String cipher=providers.seal(response);
        tx.executeWithoutResult(status->{
            if(db.update("""
                update payment_refund set gateway_refund_no=?,gateway_result_cipher=?,gateway_status=?,
                    gateway_recorded_at=now(),updated_at=now()
                where id=? and operation_token=? and status in ('PENDING','FAILED')
                    and (gateway_status is null or gateway_status<>'SUCCEEDED')
                """,response.refundNo(),cipher,response.status(),refund,token)!=1)
                throw ApiException.conflict("REFUND_OPERATION_STALE","退款操作已由其他请求接管，请刷新记录");
        });
    }
    private void finalizeResult(UUID order,UUID refund,UUID token) {
        tx.executeWithoutResult(status->{
            var owner=db.queryForObject("select user_id from subscription_order where id=?",UUID.class,order);
            db.queryForObject("select id from app_user where id=? for update",UUID.class,owner);
            var paid=db.queryForMap("select * from subscription_order where id=? for update",order);
            var current=db.queryForMap("select * from payment_refund where id=? for update",refund);
            if("SUCCEEDED".equals(current.get("status")))return;
            if(!Objects.equals(current.get("operation_token"),token))
                throw ApiException.conflict("REFUND_OPERATION_STALE","退款操作已由其他请求接管，请刷新记录");
            RefundResult response=storedResult(current);
            validate(current,paid,response);
            if("SUCCEEDED".equals(response.status())) {
                if(!"PAID".equals(paid.get("status")))throw ApiException.conflict("REFUND_STATE_CONFLICT","订单状态已变更");
                db.update("""
                    insert into point_entry(user_id,kind,reference,delta,order_id)
                    select user_id,'REFUND',reference,-delta,? from point_entry
                    where (reference=? or order_id=?) and kind in ('TOPUP','MONTHLY') on conflict do nothing
                    """,order,order,order);
                if(paid.get("product_id")==null&&paid.get("entitlement_end")!=null) {
                    // Remove this purchase's remaining interval and shift later purchases to keep their own duration.
                    db.update("""
                        update user_subscription s set expires_at=greatest(now(),s.expires_at-
                            greatest(interval '0',o.entitlement_end-greatest(now(),o.entitlement_start))),updated_at=now()
                        from subscription_order o where o.id=? and s.user_id=o.user_id and s.plan_id=o.plan_id
                        and s.expires_at>=o.entitlement_end and o.entitlement_end>now()
                        """,order);
                    db.update("""
                        update subscription_order later set
                            entitlement_start=later.entitlement_start-greatest(interval '0',original.entitlement_end-greatest(now(),original.entitlement_start)),
                            entitlement_end=later.entitlement_end-greatest(interval '0',original.entitlement_end-greatest(now(),original.entitlement_start))
                        from subscription_order original where original.id=? and later.user_id=original.user_id
                        and later.id<>original.id and later.status='PAID' and later.entitlement_start>=original.entitlement_end
                        """,order);
                }
                db.update("update subscription_order set status='REFUNDED',updated_at=now() where id=?",order);
            }
            db.update("update payment_refund set status=?,gateway_refund_no=?,finalized_at=case when ?='PENDING' then null else now() end,updated_at=now() where id=?",
                    response.status(),response.refundNo(),response.status(),refund);
        });
    }
}
