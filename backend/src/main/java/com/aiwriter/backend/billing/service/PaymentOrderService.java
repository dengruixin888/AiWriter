package com.aiwriter.backend.billing.service;

import com.aiwriter.backend.billing.gateway.PaymentGateway;
import com.aiwriter.backend.billing.gateway.PaymentGateway.*;
import com.aiwriter.backend.common.ApiException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.OffsetDateTime;
import java.util.*;

@Service
public class PaymentOrderService {
    private final JdbcTemplate db;
    private final PaymentProviderService providers;
    private final TransactionTemplate tx;

    public PaymentOrderService(JdbcTemplate db,PaymentProviderService providers,PlatformTransactionManager manager) {
        this.db=db; this.providers=providers; this.tx=new TransactionTemplate(manager);
    }
    public record CreateOrder(String plan_key,String product_key,UUID provider_id,String method,Boolean mobile,String open_id) {}

    public Map<String,Object> config(boolean admin) {
        Map<String,Object> result=new LinkedHashMap<>();
        result.put("enabled",providers.enabled()); result.put("environment_enabled",providers.environmentEnabled());
        result.put("configured_enabled",providers.configuredEnabled());
        var channels=providers.list(false); result.put("configured",!channels.isEmpty()); result.put("providers",channels);
        result.put("plans",db.queryForList("select id,plan_key,name,price_minor,currency,monthly_points,30 as days from subscription_plan where enabled and plan_key='svip' and price_minor>0"));
        result.put("products",db.queryForList("select id,product_key,name,price_minor,'CNY' as currency,points from point_product where enabled order by price_minor"));
        return result;
    }
    private Map<String,Object> row(UUID id,UUID owner,boolean lock) {
        String sql="select o.*,s.plan_key,coalesce(p.name,s.name) as name,p.product_key from subscription_order o join subscription_plan s on s.id=o.plan_id left join point_product p on p.id=o.product_id where o.id=?";
        var rows=owner==null?db.queryForList(sql+(lock?" for update of o":""),id):
                db.queryForList(sql+" and o.user_id=?"+(lock?" for update of o":""),id,owner);
        return rows.stream().findFirst().orElseThrow(()->ApiException.notFound("订单不存在"));
    }
    private void lockUser(UUID user) { db.queryForObject("select id from app_user where id=? for update",UUID.class,user); }
    private Account account(Map<String,Object> row) {
        if(row.get("gateway_snapshot_cipher")==null)throw ApiException.badRequest("LEGACY_ORDER","历史收银台订单请在原渠道处理");
        return providers.snapshot((String)row.get("gateway_snapshot_cipher"));
    }
    public Map<String,Object> get(UUID id,UUID user) { return view(row(id,user,false)); }
    public Map<String,Object> list(UUID user,int page,int pageSize,String status) {
        int limit=Math.max(1,Math.min(pageSize,100)), current=Math.max(page,1);
        String where=" where 1=1"; List<Object> args=new ArrayList<>();
        if(user!=null){where+=" and o.user_id=?";args.add(user);}
        if(status!=null&&!status.isBlank()){where+=" and o.status=?";args.add(status.toUpperCase(Locale.ROOT));}
        long total=Objects.requireNonNullElse(db.queryForObject("select count(*) from subscription_order o"+where,Long.class,args.toArray()),0L);
        args.add(limit);args.add((long)(current-1)*limit);
        var rows=db.queryForList("select o.*,s.plan_key,coalesce(p.name,s.name) as name,p.product_key from subscription_order o join subscription_plan s on s.id=o.plan_id left join point_product p on p.id=o.product_id"+where+" order by o.created_at desc limit ? offset ?",args.toArray());
        return Map.of("items",rows.stream().map(this::view).toList(),"total",total,"page",current,"page_size",limit);
    }
    private Map<String,Object> view(Map<String,Object> row) {
        Map<String,Object> result=new LinkedHashMap<>();
        for(String field:List.of("id","user_id","amount_minor","currency","status","fulfillment_status","created_at","paid_at","expires_at","name","plan_key","product_key","grant_points","refund_requested_at","last_error_code"))
            result.put(field,row.get(field));
        result.put("order_id",row.get("id")); result.put("order_type",row.get("product_id")==null?"subscription":"topup");
        result.put("provider_id",row.get("gateway_account_id"));result.put("provider_key",row.get("provider"));
        result.put("payment_type",row.get("payment_method"));
        if(row.get("payment_data_cipher")!=null)result.putAll(providers.unsealData((String)row.get("payment_data_cipher")));
        result.put("currency",row.get("currency"));result.put("amount_minor",row.get("amount_minor"));
        var refunds=db.queryForList("select status,amount_minor,id from payment_refund where order_id=?",row.get("id"));
        if(!refunds.isEmpty()){result.put("refund_status",refunds.getFirst().get("status"));result.put("refund_id",refunds.getFirst().get("id"));}
        result.put("refund_pending",Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from admin_approval_request where target_id=? and action_type='REFUND_REQUEST' and status='PENDING')",Boolean.class,row.get("id"))));
        return result;
    }
    public Map<String,Object> create(UUID user,CreateOrder input,String retry,String clientIp) {
        providers.requireEnabled();
        if(retry==null||retry.isBlank()||retry.length()>180)throw ApiException.badRequest("IDEMPOTENCY_KEY_REQUIRED","请提供有效订单幂等标识");
        if(input==null||input.provider_id()==null||(input.plan_key()==null)==(input.product_key()==null))
            throw ApiException.badRequest("INVALID_ORDER","请选择一项会员方案或积分包及支付渠道");
        UUID order=tx.execute(status->{
            lockUser(user);
            var existing=db.queryForList("select id from subscription_order where user_id=? and idempotency_key=?",user,retry);
            if(!existing.isEmpty()) {
                UUID id=(UUID)existing.getFirst().get("id");var prior=row(id,user,false);
                if(!Objects.equals(prior.get("gateway_account_id"),input.provider_id())||!Objects.equals(prior.get("payment_method"),input.method())||
                        !Objects.equals(prior.get(input.product_key()!=null?"product_key":"plan_key"),input.product_key()!=null?input.product_key():input.plan_key())||
                        (prior.get("product_id")!=null)!=(input.product_key()!=null))
                    throw ApiException.conflict("IDEMPOTENCY_CONFLICT","该标识已用于另一订单");
                return id;
            }
            db.queryForObject("select id from payment_provider where id=? for share",UUID.class,input.provider_id());
            Account account=providers.account(input.provider_id(),true);
            if(input.method()==null||!account.methods().contains(input.method()))throw ApiException.badRequest("INVALID_METHOD","此渠道不支持所选支付方式");
            boolean topup=input.product_key()!=null;
            var items=topup?db.queryForList("select p.id as product_id,s.id as plan_id,p.price_minor,'CNY' as currency,p.points as grant_points from point_product p cross join subscription_plan s where p.product_key=? and p.enabled and s.plan_key='free' for share of p",input.product_key()):
                    db.queryForList("select id as plan_id,price_minor,currency,monthly_points as grant_points from subscription_plan where plan_key=? and plan_key='svip' and enabled for share",input.plan_key());
            if(items.isEmpty())throw ApiException.notFound("商品不存在或已下架");var item=items.getFirst();
            long amount=((Number)item.get("price_minor")).longValue();
            if(amount<=0||amount>100000000)throw ApiException.badRequest("INVALID_AMOUNT","商品尚未设置有效价格");
            if(!account.currency().equalsIgnoreCase((String)item.get("currency")))throw ApiException.badRequest("CURRENCY_MISMATCH","商品与支付渠道币种不一致");
            Integer pending=db.queryForObject("select count(*) from subscription_order where user_id=? and status='PENDING' and expires_at>now()",Integer.class,user);
            if(pending!=null&&pending>=5)throw ApiException.conflict("TOO_MANY_PENDING_ORDERS","请先处理未付款订单");
            UUID id=UUID.randomUUID();String orderNo=id.toString().replace("-","");
            db.update("""
                insert into subscription_order(id,user_id,plan_id,product_id,provider,idempotency_key,status,amount_minor,currency,
                grant_points,gateway_account_id,gateway_snapshot_cipher,payment_method,merchant_order_no,gateway_revision,expires_at)
                values(?,?,?,?,?,?,'PENDING',?,?,?,?,?,?,?,?,now()+interval '30 minutes')
                """,id,user,item.get("plan_id"),item.get("product_id"),account.key(),retry,amount,item.get("currency"),
                    item.get("grant_points"),account.id(),providers.seal(account),input.method(),orderNo,providers.currentRevision(account.id()));
            return id;
        });
        var current=row(order,user,false);
        if(current.get("payment_data_cipher")!=null||!"PENDING".equals(current.get("status")))return view(current);
        if(time(current.get("expires_at")).isBefore(OffsetDateTime.now())) {
            db.update("update subscription_order set status='EXPIRED',updated_at=now() where id=? and status='PENDING'",order);
            throw ApiException.conflict("ORDER_EXPIRED","订单已过期，请重新下单");
        }
        UUID operation=claim(order,user);
        try {
            current=row(order,user,false);Account account=account(current);
            var request=new PaymentRequest((String)current.get("merchant_order_no"),((Number)current.get("amount_minor")).longValue(),
                    (String)current.get("currency"),(String)current.get("name"),(String)current.get("payment_method"),
                    providers.notifyUrl(account.id(),((Number)current.get("gateway_revision")).intValue()),providers.returnUrl(order),clientIp,Boolean.TRUE.equals(input.mobile()),input.open_id());
            PaymentResult response=providers.gateway(account.key()).create(account,request);
            checkPaymentResult(current,response,false);
            Map<String,Object> data=new LinkedHashMap<>();
            data.put("pay_url",response.payUrl());data.put("qr_code",response.qrCode());
            data.put("client_secret",response.clientSecret());data.put("intent_id",response.intentId());
            data.put("publishable_key",account.config().get("publishableKey"));
            data.put("payment_env",response.extra()!=null&&response.extra().get("env")!=null?response.extra().get("env"):account.config().getOrDefault("environment","prod"));
            data.put("country_code",account.config().getOrDefault("countryCode","CN"));
            if(response.extra()!=null)for(String field:List.of("jsapi","result_type","oauth"))if(response.extra().containsKey(field))data.put(field,response.extra().get(field));
            db.update("update subscription_order set payment_data_cipher=?,provider_order_id=coalesce(provider_order_id,?),checkout_url=?,last_error_code=null,updated_at=now() where id=? and operation_token=?",
                    providers.seal(data),response.tradeNo(),response.payUrl(),order,operation);
        } catch(RuntimeException e) { markError(order,e);throw e; }
        finally {release(order,operation);}
        return get(order,user);
    }
    private UUID claim(UUID order,UUID owner) {
        row(order,owner,false);UUID token=UUID.randomUUID();
        if(db.update("update subscription_order set operation_token=?,operation_until=now()+interval '90 seconds' where id=? and (operation_until is null or operation_until<now())",token,order)!=1)
            throw ApiException.conflict("PAYMENT_BUSY","订单正在处理中，请稍后查单");
        return token;
    }
    private void release(UUID order,UUID token) {db.update("update subscription_order set operation_token=null,operation_until=null where id=? and operation_token=?",order,token);}
    private void markError(UUID order,RuntimeException e) {db.update("update subscription_order set last_error_code=?,updated_at=now() where id=?",e instanceof ApiException api?api.code():"GATEWAY_UNAVAILABLE",order);}

    private static void checkPaymentResult(Map<String,Object> row,PaymentResult result,boolean requireTrade) {
        if(result==null||!Objects.equals(row.get("merchant_order_no"),result.orderNo())||
                result.amountMinor()!=((Number)row.get("amount_minor")).longValue()||!String.valueOf(row.get("currency")).equalsIgnoreCase(result.currency())||
                (requireTrade&&(result.tradeNo()==null||result.tradeNo().isBlank())))
            throw ApiException.conflict("PAYMENT_MISMATCH","支付渠道返回的订单、金额或币种不符");
        Object pinned=row.get("provider_order_id");
        if(pinned!=null&&!String.valueOf(pinned).isBlank()&&!Objects.equals(pinned,result.tradeNo()))
            throw ApiException.conflict("TRANSACTION_MISMATCH","支付交易标识不符");
    }
    public Map<String,Object> verify(UUID id,UUID user) {
        UUID token=claim(id,user);
        try {
            var order=row(id,user,false);
            if("REFUNDED".equals(order.get("status")))return view(order);
            var account=account(order);PaymentResult response;
            try {response=providers.gateway(account.key()).query(account,(String)order.get("merchant_order_no"),(String)order.get("provider_order_id"));}
            catch(ApiException e) {
                if(e.code().equals("GATEWAY_ORDER_NOT_FOUND")&&time(order.get("expires_at")).isBefore(OffsetDateTime.now())) {
                    db.update("update subscription_order set status='EXPIRED',gateway_checked_at=now(),updated_at=now() where id=? and status='PENDING'",id);
                    return get(id,user);
                }
                throw e;
            }
            if("PENDING".equals(response.status())&&response.amountMinor()==0&&(response.tradeNo()==null||response.tradeNo().isBlank())) {
                if(time(order.get("expires_at")).isBefore(OffsetDateTime.now())) {
                    db.update("update subscription_order set status='EXPIRED',gateway_checked_at=now(),updated_at=now() where id=? and status='PENDING'",id);
                    return get(id,user);
                }
                throw ApiException.conflict("GATEWAY_ORDER_NOT_FOUND","渠道暂未找到订单，请稍后重试");
            }
            checkPaymentResult(order,response,"PAID".equals(response.status()));
            db.update("update subscription_order set gateway_checked_at=now() where id=?",id);
            if("PAID".equals(response.status())) {
                accept(account.id(),new Notification("query:"+response.tradeNo(),response.orderNo(),response.tradeNo(),"PAID",response.amountMinor(),response.currency(),Map.of()));
            } else if(Set.of("FAILED","CANCELLED").contains(response.status())) {
                db.update("update subscription_order set status=?,updated_at=now() where id=? and status in ('PENDING','EXPIRED')",response.status(),id);
            } else if("PENDING".equals(order.get("status"))&&time(order.get("expires_at")).isBefore(OffsetDateTime.now())) {
                closeChannel(account,order);
                db.update("update subscription_order set status='EXPIRED',updated_at=now() where id=? and status='PENDING'",id);
            }
            return get(id,user);
        } catch(RuntimeException e){markError(id,e);throw e;}
        finally{release(id,token);}
    }
    public Map<String,Object> cancel(UUID id,UUID user) {
        UUID token=claim(id,user);
        try {
            var order=row(id,user,false);
            if(!"PENDING".equals(order.get("status")))throw ApiException.conflict("INVALID_ORDER_STATE","订单已变更，请刷新");
            var account=account(order);
            closeChannel(account,order);
            db.update("update subscription_order set status='CANCELLED',updated_at=now() where id=? and status='PENDING'",id);
            return get(id,user);
        }finally{release(id,token);}
    }
    private void closeChannel(Account account,Map<String,Object> order) {
        try { providers.gateway(account.key()).cancel(account,(String)order.get("merchant_order_no"),(String)order.get("provider_order_id")); }
        catch(ApiException e) {
            if(!Set.of("GATEWAY_OPERATION_UNSUPPORTED","GATEWAY_ORDER_NOT_FOUND").contains(e.code()))throw e;
            // Channels without close support remain reconcilable and late genuine payments still settle.
        }
    }
    /** Receipts are durable independently of entitlement delivery, so retry never loses a payment. */
    public void accept(UUID accountId,Notification notification) {
        accept(accountId,null,notification);
    }
    public void accept(UUID accountId,Integer revision,Notification notification) {
        if(notification==null)return;
        if(notification.eventId()==null||notification.eventId().isBlank()||notification.eventId().length()>200||
                notification.tradeNo()==null||notification.tradeNo().isBlank()||notification.tradeNo().length()>180||
                notification.orderNo()==null||notification.orderNo().isBlank()||notification.amountMinor()<=0)
            throw ApiException.badRequest("INVALID_PAYMENT_NOTIFICATION","支付通知缺少交易信息");
        UUID orderId=tx.execute(status->{
            var rows=db.queryForList("select id from subscription_order where merchant_order_no=? and gateway_account_id=?",notification.orderNo(),accountId);
            if(rows.isEmpty())throw ApiException.notFound("支付通知未匹配订单");
            UUID id=(UUID)rows.getFirst().get("id");var order=row(id,null,true);
            if(revision!=null&&!revision.equals(order.get("gateway_revision")))throw ApiException.conflict("PROVIDER_REVISION_MISMATCH","渠道配置版本与订单不符");
            checkPaymentResult(order,new PaymentResult(notification.orderNo(),notification.tradeNo(),notification.status(),notification.amountMinor(),notification.currency(),null,null,null,null,Map.of()),true);
            // Multiple event IDs for one transaction still converge on one order and one fulfillment.
            db.update("insert into payment_receipt(account_id,event_id,order_id,trade_no,amount_minor,currency,status) values(?,?,?,?,?,?,?) on conflict do nothing",
                    accountId,notification.eventId(),id,notification.tradeNo(),notification.amountMinor(),notification.currency(),notification.status());
            var receipt=db.queryForMap("select order_id,trade_no,amount_minor,currency,status from payment_receipt where account_id=? and event_id=?",accountId,notification.eventId());
            if(!id.equals(receipt.get("order_id"))||!notification.tradeNo().equals(receipt.get("trade_no"))||
                    ((Number)receipt.get("amount_minor")).longValue()!=notification.amountMinor()||!notification.currency().equalsIgnoreCase((String)receipt.get("currency"))||
                    !notification.status().equals(receipt.get("status")))
                throw ApiException.conflict("EVENT_CONFLICT","支付事件已绑定其他交易");
            if("PAID".equals(notification.status())&&!"REFUNDED".equals(order.get("status")))
                db.update("update subscription_order set status='PAID',provider_order_id=?,paid_at=coalesce(paid_at,now()),last_error_code=null,updated_at=now() where id=?",notification.tradeNo(),id);
            // A failed attempt can still be retried successfully by the customer. Keep the order open.
            return id;
        });
        if("PAID".equals(notification.status()))fulfill(orderId);
    }
    public Map<String,Object> fulfill(UUID id) {
        try {
            tx.executeWithoutResult(status->{
                var initial=row(id,null,false);UUID user=(UUID)initial.get("user_id");lockUser(user);var order=row(id,null,true);
                if("REFUNDED".equals(order.get("status")))return;
                if(!"PAID".equals(order.get("status")))throw ApiException.conflict("NOT_PAID","订单尚未确认付款");
                if("COMPLETED".equals(order.get("fulfillment_status")))return;
                if(db.update("insert into payment_fulfillment(order_id,user_id) values(?,?) on conflict do nothing",id,user)==0)return;
                long points=((Number)order.get("grant_points")).longValue();
                if(order.get("product_id")!=null) {
                    db.update("insert into point_entry(user_id,kind,reference,delta,order_id) values(?,'TOPUP',?,?,?) on conflict do nothing",user,id,points,id);
                } else {
                    var subscriptions=db.queryForList("select expires_at from user_subscription where user_id=? for update",user);
                    OffsetDateTime start=OffsetDateTime.now();
                    if(!subscriptions.isEmpty()&&subscriptions.getFirst().get("expires_at")!=null) {
                        OffsetDateTime expires=time(subscriptions.getFirst().get("expires_at"));
                        if(expires.isAfter(start))start=expires;
                    }
                    OffsetDateTime end=start.plusDays(((Number)order.get("entitlement_days")).intValue());
                    if(subscriptions.isEmpty())db.update("insert into user_subscription(user_id,plan_id,status,started_at,expires_at,updated_at) values(?,?,'ACTIVE',now(),?,now())",user,order.get("plan_id"),end);
                    else db.update("update user_subscription set plan_id=?,status='ACTIVE',expires_at=?,updated_at=now() where user_id=?",order.get("plan_id"),end,user);
                    db.update("update subscription_order set entitlement_start=?,entitlement_end=? where id=?",start,end,id);
                    db.update("""
                        insert into point_entry(user_id,kind,reference,delta,order_id)
                        select o.user_id,'MONTHLY',md5(o.id::text||'/'||n)::uuid,o.grant_points,o.id
                        from subscription_order o cross join lateral generate_series(0,119) n
                        where o.id=? and o.grant_points>0 and o.entitlement_start+n*interval '720 hours'<=clock_timestamp()
                          and o.entitlement_start+n*interval '720 hours'<o.entitlement_end on conflict do nothing
                        """,id);
                }
                db.update("update subscription_order set fulfillment_status='COMPLETED',fulfilled_at=now(),last_error_code=null,updated_at=now() where id=?",id);
            });
        }catch(RuntimeException e){
            db.update("update subscription_order set fulfillment_status='FAILED',last_error_code='FULFILLMENT_FAILED',updated_at=now() where id=? and status='PAID' and fulfillment_status<>'COMPLETED'",id);throw e;
        }
        return get(id,null);
    }
    private static OffsetDateTime time(Object value) {
        if(value instanceof OffsetDateTime time)return time;
        if(value instanceof java.sql.Timestamp stamp)return stamp.toInstant().atOffset(java.time.ZoneOffset.UTC);
        throw new IllegalStateException("Missing payment timestamp");
    }
}
