package com.aiwriter.backend.admin;

import com.aiwriter.backend.ai.service.LlmProxyService;
import com.aiwriter.backend.billing.service.BillingService;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class StudioController {
    private final JdbcTemplate db;
    private final AdminAuthorizationService auth;
    private final BillingService billing;
    private final LlmProxyService models;
    private final AuditService audit;

    public StudioController(JdbcTemplate db,AdminAuthorizationService auth,BillingService billing,LlmProxyService models,AuditService audit) {
        this.db=db;
        this.auth=auth;
        this.billing=billing;
        this.models=models;
        this.audit=audit;
    }

    @GetMapping("/admin/studio/metrics")
    public Map<String,Object> metrics(@RequestAttribute UUID userId,@RequestParam(defaultValue="30") int days) {
        auth.requireAdmin(userId);
        if(!Set.of(7,30,90).contains(days)) throw ApiException.badRequest("INVALID_DAYS","请选择 7、30 或 90 天");
        List<String> fields=new ArrayList<>();
        fields.add("d::date::text as day");
        if(auth.hasMetric(userId,"members","membership")) fields.add("""
            (select count(distinct user_id) from subscription_order where product_id is null
                and amount_minor>0 and paid_at<cutoff and coalesce(entitlement_start,paid_at)<cutoff
                and coalesce(entitlement_end,paid_at+interval '30 days')>=cutoff
                and (status='PAID' or status='REFUNDED' and updated_at>=cutoff)) as members
            """);
        if(auth.hasMetric(userId,"revenue","membership")) fields.add("""
            (select coalesce(sum(amount_minor),0)/100.0 from subscription_order
              where currency='CNY' and paid_at>=d and paid_at<cutoff and status in ('PAID','REFUNDED')) as revenue
            """);
        if(auth.hasMetric(userId,"cost","ai_service")) fields.add("""
            (select sum(cost_cny) from platform_call where created_at>=d and created_at<cutoff) as cost,
            (select count(*) from platform_call where created_at>=d and created_at<cutoff and cost_cny is null) as unpriced
            """);
        if(auth.hasMetric(userId,"points","ai_service")) fields.add("(select coalesce(sum(charged),0) from platform_call where created_at>=d and created_at<cutoff) as points");
        if(auth.hasMetric(userId,"requests","ai_service")) fields.add("(select count(*) from platform_call where created_at>=d and created_at<cutoff) as requests");
        if(fields.size()==1) return Map.of("series",List.of());
        return Map.of("series",db.queryForList("select "+String.join(",",fields)+"\n"+"""
             from generate_series(current_date-(?::int-1),current_date,interval '1 day') as dates(d)
             cross join lateral (select least(d+interval '1 day',now()) cutoff) bounds order by d
             """,days*2));
    }

    @GetMapping("/admin/studio/models")
    public Map<String,Object> models(@RequestAttribute UUID userId) {
        auth.requirePermission(userId,"models.view","ai_service");
        var stats=db.queryForList("""
            select model,channel,count(*) requests,round(avg(latency_ms)) latency,
              count(*) filter(where status in ('COMPLETED','PARTIAL')) successes,
              sum(charged) points,sum(cost_cny) cost,count(*) filter(where cost_cny is null) unpriced
            from platform_call where created_at>=now()-interval '30 days' group by model,channel
            """);
        for(var row:stats) {
            if(!auth.hasMetric(userId,"cost","ai_service")) row.remove("cost");
            if(!auth.hasMetric(userId,"points","ai_service")) row.remove("points");
        }
        return Map.of("channels",models.channels(),"preferred",models.preferred(),"metered",models.metered(),
                "stats",stats,"prices",db.queryForList("""
                   select model_key,display_name,input_price_per_million,output_price_per_million,input_points,output_points,revision,enabled
                   from model_billing_rule order by model_key
                   """),"errors",db.queryForList("select id,model,channel,status,created_at from platform_call where status<>'COMPLETED' order by created_at desc limit 100"));
    }

    @PutMapping("/admin/studio/route/{channel}")
    @Transactional
    public void route(@RequestAttribute UUID userId,@PathVariable String channel) {
        auth.requirePermission(userId,"models.routing.change","ai_service");
        if(models.channels().stream().noneMatch(c->channel.equals(c.get("channel")) && Boolean.TRUE.equals(c.get("configured"))))
            throw ApiException.badRequest("CHANNEL_UNAVAILABLE","请先配置该线路");
        db.update("update platform_route set preferred=? where id",channel);
        audit.record("ADMIN_ROUTE_CHANGE",userId,null,null,Map.of("channel",channel));
    }

    @GetMapping("/billing/plans")
    public List<Map<String,Object>> plans(@RequestAttribute UUID userId) {
        return billing.checkoutReady()?db.queryForList("select plan_key,name,price_minor,currency,monthly_points monthly_quota_points from subscription_plan where enabled and plan_key='svip' and price_minor>0"):List.of();
    }

    @GetMapping("/billing/topup-products")
    public List<Map<String,Object>> products(@RequestAttribute UUID userId) {
        return billing.checkoutReady()?db.queryForList("select product_key,name,points,price_minor from point_product where enabled order by price_minor"):List.of();
    }

    @PostMapping("/billing/topup-orders")
    public Map<String,Object> topup(@RequestAttribute UUID userId,@RequestHeader("Idempotency-Key") String retry,@RequestBody Map<String,String> body) {
        return billing.topup(userId,body.get("productKey"),retry);
    }

    private static final String ORDERS="""
        select o.id,o.status,o.provider,o.amount_minor,o.currency,o.created_at,o.paid_at,o.refund_requested_at,
        o.grant_points points,coalesce(p.name,s.name) name,case when o.product_id is null then s.plan_key end as "planKey",
        p.product_key as "productKey",o.user_id,
        exists(select 1 from admin_approval_request a where a.target_id=o.id
          and a.action_type='REFUND_REQUEST' and a.status='PENDING') as refund_pending
        from subscription_order o left join point_product p on p.id=o.product_id join subscription_plan s on s.id=o.plan_id
        """;

    @GetMapping("/billing/{type:orders|topup-orders}")
    public List<Map<String,Object>> orders(@RequestAttribute UUID userId,@PathVariable String type) {
        return db.queryForList(ORDERS.replace("select o.id","select o.checkout_url,o.id")+" where o.user_id=? and (o.product_id is null)=? order by o.created_at desc limit 200",userId,type.equals("orders"));
    }

    @PostMapping("/billing/{type:orders|topup-orders}/{id}/cancel")
    @Transactional
    public void cancel(@RequestAttribute UUID userId,@PathVariable String type,@PathVariable UUID id) {
        boolean topup=type.equals("topup-orders");
        if(db.update("update subscription_order set status='CANCELLED',updated_at=now() where id=? and user_id=? and status='PENDING' and (product_id is null)=?",id,userId,!topup)!=1)
            throw ApiException.conflict("STATE_CHANGED","请刷新订单状态");
    }

    @GetMapping("/admin/studio/billing")
    public Map<String,Object> billing(@RequestAttribute UUID userId,@RequestParam(defaultValue="") String q) {
        auth.requirePermission(userId,"billing.view","membership");
        String term="%"+q.trim()+"%";
        return Map.of("checkout",billing.checkoutReady(),"orders",db.queryForList(ORDERS.replace("select o.id","select u.email,o.id")+"""
            join app_user u on u.id=o.user_id where u.email ilike ? or o.id::text ilike ?
            order by o.created_at desc limit 200
            """,term,term),"balances",db.queryForList("""
            select u.id,u.email,u.display_name,coalesce(sum(e.delta),0) balance from app_user u left join point_entry e on e.user_id=u.id
            where u.email ilike ? or u.id::text ilike ? or u.display_name ilike ? group by u.id order by u.created_at desc limit 100
            """,term,term,term),"products",db.queryForList("select * from point_product order by price_minor"),
                "plan",db.queryForMap("select price_minor,monthly_points,currency from subscription_plan where plan_key='svip'"));
    }

    @GetMapping("/usage")
    @Transactional
    public Map<String,Object> usage(@RequestAttribute UUID userId) {
        db.queryForObject("select id from app_user where id=? for update",UUID.class,userId);
        billing.issueDueGrants(userId);
        long balance=db.queryForObject("select coalesce(sum(delta),0) from point_entry where user_id=?",Long.class,userId);
        var subscription=db.queryForList("""
            select p.plan_key,s.status,s.expires_at from user_subscription s
            join subscription_plan p on p.id=s.plan_id where s.user_id=? order by s.expires_at desc limit 1
            """,userId).stream().findFirst().orElseGet(() -> {
                var free=new java.util.LinkedHashMap<String,Object>();
                free.put("plan_key","free"); free.put("status","ACTIVE"); free.put("expires_at",null);
                return free;
            });
        var packs=db.queryForList("""
            select o.id,o.grant_points points,o.entitlement_start,o.entitlement_end,
                   coalesce(p.name,s.name) name,coalesce(p.product_key,s.plan_key) product_key
            from subscription_order o left join point_product p on p.id=o.product_id
            join subscription_plan s on s.id=o.plan_id
            where o.user_id=? and o.status='PAID' and o.grant_points>0
            order by o.created_at desc limit 50
            """,userId);
        return Map.of("totalRemainingPoints",Math.max(balance,0),"outstandingPointsDebt",Math.max(-balance,0),
            "subscription",subscription,
            "packs",packs,
            "items",calls(userId),"metered",models.metered(),"checkout",billing.checkoutReady());
    }

    List<Map<String,Object>> calls(UUID account) {
        return db.queryForList("""
            select id as "requestId",model,status,input_tokens as "inputTokens",output_tokens as "outputTokens",
            charged as "chargedPoints",created_at as "createdAt",price_revision as "priceRevision"
            from platform_call where user_id=? order by created_at desc limit 100
            """,account);
    }

    @GetMapping("/usage/ledger")
    public List<Map<String,Object>> ledger(@RequestAttribute UUID userId) {
        return ledgerFor(userId);
    }

    public List<Map<String,Object>> ledgerFor(UUID accountId) {
        return db.queryForList("select id,kind,reference,delta,created_at from point_entry where user_id=? order by created_at desc limit 200",accountId);
    }
}
