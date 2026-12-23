package com.aiwriter.backend.billing.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.util.UUID;

@Component
public class PaymentReconciliationJob {
    private static final Logger LOG=LoggerFactory.getLogger(PaymentReconciliationJob.class);
    private final JdbcTemplate db;private final PaymentOrderService orders;
    public PaymentReconciliationJob(JdbcTemplate db,PaymentOrderService orders){this.db=db;this.orders=orders;}
    @Scheduled(fixedDelayString="${aiwriter.billing.reconcile-ms:60000}",initialDelayString="${aiwriter.billing.reconcile-ms:60000}")
    public void reconcile() {
        // Existing purchases must settle even when new checkout is switched off.
        var candidates=db.queryForList("""
            select id,status from subscription_order where gateway_account_id is not null
            and (operation_until is null or operation_until<now())
            and (gateway_checked_at is null or gateway_checked_at<now()-interval '2 minutes')
            and ((status='PAID' and fulfillment_status<>'COMPLETED')
              or (status in ('PENDING','CANCELLED','EXPIRED') and created_at>now()-interval '3 days'))
            order by gateway_checked_at nulls first,created_at limit 10
            """);
        for(var order:candidates) {
            UUID id=(UUID)order.get("id");
            try {
                if("PAID".equals(order.get("status")))orders.fulfill(id);else orders.verify(id,null);
            }catch(RuntimeException e){LOG.warn("Payment reconciliation deferred for order {}",id);}
            finally{db.update("update subscription_order set gateway_checked_at=now() where id=?",id);}
        }
    }
}
