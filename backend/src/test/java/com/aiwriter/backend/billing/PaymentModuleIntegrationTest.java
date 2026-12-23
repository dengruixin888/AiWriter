package com.aiwriter.backend.billing;

import com.aiwriter.backend.admin.AdminAuthorizationService;
import com.aiwriter.backend.ai.provider.SecretCryptoService;
import com.aiwriter.backend.billing.controller.PaymentNotificationController;
import com.aiwriter.backend.billing.gateway.PaymentGateway;
import com.aiwriter.backend.billing.gateway.PaymentGateway.*;
import com.aiwriter.backend.billing.service.*;
import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.common.AuditService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.mock.web.MockHttpServletRequest;

import java.time.OffsetDateTime;
import java.nio.charset.StandardCharsets;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

/** Real PostgreSQL transactions with an in-memory payment channel. No provider traffic. */
class PaymentModuleIntegrationTest {
    static JdbcTemplate db;static DataSourceTransactionManager manager;
    PaymentProviderService providers;PaymentOrderService orders;PaymentRefundService refunds;
    FakeGateway gateway;UUID user,actor,account;
    String paymentMethod;
    static final String SCHEMA="payment_module_test";
    @BeforeAll static void database(){
        String url=System.getenv("AIWRITER_TEST_DB_URL");
        Assumptions.assumeTrue(url!=null&&url.startsWith("jdbc:postgresql://127.0.0.1:"),"Requires disposable local PostgreSQL");
        String password=System.getenv("AIWRITER_TEST_DB_PASSWORD");
        Flyway.configure().dataSource(url,"aiwriter",password).schemas(SCHEMA).load().migrate();
        var source=new DriverManagerDataSource(url+(url.contains("?")?"&":"?")+"currentSchema="+SCHEMA,"aiwriter",password);
        db=new JdbcTemplate(source);manager=new DataSourceTransactionManager(source);
    }
    @BeforeEach void setup(){
        db.execute("truncate payment_receipt,payment_refund,payment_fulfillment,payment_provider_revision,subscription_order,payment_provider,point_entry,point_product,admin_approval_request,user_subscription,app_user cascade");
        db.update("update payment_settings set enabled=false");
        gateway=new FakeGateway();
        paymentMethod="card";
        providers=new PaymentProviderService(db,new SecretCryptoService("fixture-encryption-key"),new ObjectMapper(),List.of(gateway),manager,true,"https://writer.example.test");
        orders=new PaymentOrderService(db,providers,manager);refunds=new PaymentRefundService(db,providers,orders,manager);
        user=UUID.randomUUID();actor=UUID.randomUUID();
        db.update("insert into app_user(id,email,password_hash,display_name) values(?,?,'unused','Author'),(?,?,'unused','Admin')",user,user+"@fixture.invalid",actor,actor+"@fixture.invalid");
        db.update("update subscription_plan set price_minor=9900,monthly_points=1000 where plan_key='svip'");
        db.update("insert into point_product(product_key,name,points,price_minor) values('pack','积分包',500,2000)");
        account=providers.save(null,new PaymentProviderService.ProviderInput("stripe","Fixture","CNY",List.of("card"),true,Map.of("secretKey","merchant-secret","webhookSecret","notify-secret")));
    }
    Map<String,Object> buy(boolean topup,String key){
        return orders.create(user,new PaymentOrderService.CreateOrder(topup?null:"svip",topup?"pack":null,account,paymentMethod,false,null),key,"127.0.0.1");
    }
    UUID id(Map<String,Object> order){return (UUID)order.get("id");}
    Notification paid(UUID id,String event){
        var row=db.queryForMap("select merchant_order_no,provider_order_id,amount_minor from subscription_order where id=?",id);
        return new Notification(event,(String)row.get("merchant_order_no"),(String)row.get("provider_order_id"),"PAID",((Number)row.get("amount_minor")).longValue(),"CNY",Map.of());
    }
    void approve(UUID id){
        db.update("update subscription_order set refund_requested_at=now() where id=?",id);
        db.update("insert into admin_approval_request(action_type,target_id,requested_by,payload,reason,status,reviewed_by) values('REFUND_REQUEST',?,?,'{}','fixture','APPROVED',?)",id,user,actor);
    }
    @Test void disabledCheckoutAndEncryptedVersionedConfiguration(){
        assertEquals("BILLING_DISABLED",assertThrows(ApiException.class,()->buy(false,"disabled")).code());
        assertEquals(0,gateway.created.get());
        String cipher=db.queryForObject("select config_cipher from payment_provider where id=?",String.class,account);
        assertFalse(cipher.contains("merchant-secret"));assertFalse(cipher.contains("secretKey"));
        var safe=providers.list(true).getFirst();
        assertFalse(((Map<?,?>)safe.get("config")).containsKey("secretKey"));
        assertTrue(((List<?>)safe.get("secret_fields")).contains("secretKey"));
        providers.save(account,new PaymentProviderService.ProviderInput("stripe","Updated","CNY",List.of("card"),true,Map.of("secretKey","new-secret")));
        assertEquals("merchant-secret",providers.revision(account,1).config().get("secretKey"));
        assertEquals("new-secret",providers.account(account,true).config().get("secretKey"));
        assertEquals("notify-secret",providers.account(account,true).config().get("webhookSecret"));
    }
    @Test void idempotentOrderSnapshotsAndStrictPaymentValidation(){
        providers.configure(true);var first=buy(true,"same");UUID id=id(first);
        assertTrue(db.queryForObject("select merchant_order_no from subscription_order where id=?",String.class,id).matches("[0-9a-f]{32}"));
        assertEquals(id,id(buy(true,"same")));assertEquals(1,gateway.created.get());
        assertEquals("IDEMPOTENCY_CONFLICT",assertThrows(ApiException.class,()->buy(false,"same")).code());
        db.update("update point_product set points=900,price_minor=3500 where product_key='pack'");
        var notification=paid(id,"one");
        assertThrows(ApiException.class,()->orders.accept(account,new Notification("bad",notification.orderNo(),notification.tradeNo(),"PAID",1,"CNY",Map.of())));
        assertThrows(ApiException.class,()->orders.accept(account,new Notification("bad",notification.orderNo(),notification.tradeNo(),"PAID",2000,"USD",Map.of())));
        assertThrows(ApiException.class,()->orders.accept(account,2,notification));
        assertEquals("PENDING",orders.get(id,user).get("status"));
        orders.accept(account,1,notification);orders.accept(account,1,notification);orders.accept(account,paid(id,"two"));
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        assertEquals(1,db.queryForObject("select count(*) from payment_fulfillment where order_id=?",Integer.class,id));
        assertEquals("COMPLETED",orders.get(id,user).get("fulfillment_status"));
    }
    @Test void concurrentNotificationsAndFulfillmentExtendSubscriptionOnlyOnce()throws Exception{
        providers.configure(true);UUID id=id(buy(false,"member"));
        var executor=Executors.newFixedThreadPool(4);
        try{
            var calls=new ArrayList<Callable<Void>>();
            for(int i=0;i<8;i++){String event="paid-"+i;calls.add(()->{orders.accept(account,paid(id,event));return null;});}
            for(var result:executor.invokeAll(calls))result.get(15,TimeUnit.SECONDS);
        }finally{executor.shutdownNow();}
        var end=db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user);
        assertTrue(end.isAfter(OffsetDateTime.now().plusDays(29)));assertTrue(end.isBefore(OffsetDateTime.now().plusDays(31)));
        assertEquals(1000L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        assertEquals(1,db.queryForObject("select count(*) from payment_fulfillment",Integer.class));
    }
    @Test void failureAfterReceiptCanRetryFulfillmentWithoutLosingPayment(){
        providers.configure(true);UUID id=id(buy(true,"failure"));
        db.execute("alter table point_entry add constraint fixture_block_grant check(kind<>'TOPUP')");
        try{assertThrows(RuntimeException.class,()->orders.accept(account,paid(id,"receipt")));}
        finally{db.execute("alter table point_entry drop constraint fixture_block_grant");}
        assertEquals("PAID",orders.get(id,user).get("status"));assertEquals("FAILED",orders.get(id,user).get("fulfillment_status"));
        assertEquals(1,db.queryForObject("select count(*) from payment_receipt",Integer.class));
        assertEquals(0,db.queryForObject("select count(*) from payment_fulfillment",Integer.class));
        orders.fulfill(id);orders.fulfill(id);
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void refundRequiresApprovalAndConcurrentQueriesDeductOnce()throws Exception{
        providers.configure(true);UUID id=id(buy(true,"refund"));orders.accept(account,paid(id,"paid"));
        assertEquals("REFUND_APPROVAL_REQUIRED",assertThrows(ApiException.class,()->refunds.execute(id,actor,false)).code());
        assertEquals(0,gateway.refunded.get());approve(id);
        gateway.refundStatus="PENDING";refunds.execute(id,actor,false);assertEquals(1,gateway.refunded.get());
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        gateway.refundStatus="SUCCEEDED";
        var executor=Executors.newFixedThreadPool(2);
        try{
            var calls=List.<Callable<Void>>of(()->{try{refunds.execute(id,actor,true);}catch(ApiException e){assertEquals("REFUND_BUSY",e.code());}return null;},
                    ()->{try{refunds.execute(id,actor,true);}catch(ApiException e){assertEquals("REFUND_BUSY",e.code());}return null;});
            for(var result:executor.invokeAll(calls))result.get(15,TimeUnit.SECONDS);
        }finally{executor.shutdownNow();}
        assertEquals(0L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        assertEquals(1,db.queryForObject("select count(*) from point_entry where kind='REFUND'",Integer.class));
        assertEquals("REFUNDED",orders.get(id,user).get("status"));
        orders.accept(account,paid(id,"late"));assertEquals(0L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void cancelledOrderStillSettlesAndOwnershipIsEnforced(){
        providers.configure(true);UUID id=id(buy(true,"cancel"));
        assertThrows(ApiException.class,()->orders.get(id,actor));assertThrows(ApiException.class,()->orders.verify(id,actor));
        orders.cancel(id,user);assertEquals("CANCELLED",orders.get(id,user).get("status"));
        providers.configure(false);orders.accept(account,paid(id,"delayed"));
        assertEquals("PAID",orders.get(id,user).get("status"));assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void webhookVersionKeepsOriginalMerchantAfterCredentialRotation()throws Exception{
        providers.configure(true);UUID id=id(buy(true,"rotation"));
        providers.save(account,new PaymentProviderService.ProviderInput("stripe","Updated","CNY",List.of("card"),true,Map.of("secretKey","rotated")));
        var notification=paid(id,"rotated-event");gateway.notification=notification;
        var request=new MockHttpServletRequest("POST","/api/v1/payment/webhook/"+account+"/1");request.setContent("{}".getBytes());
        var response=new PaymentNotificationController(providers,orders).receive(account,1,request);
        assertEquals(200,response.getStatusCode().value());assertEquals("merchant-secret",gateway.verifiedSecret);
    }
    @Test void renewalUsesExistingExpiryAndDatabaseFailureRollsBackExtension(){
        providers.configure(true);UUID first=id(buy(false,"first"));orders.accept(account,paid(first,"first-paid"));
        var end=db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user);
        UUID second=id(buy(false,"second"));
        db.execute("alter table subscription_order add constraint fixture_no_complete check(fulfillment_status<>'COMPLETED' or id='"+first+"')");
        try{assertThrows(RuntimeException.class,()->orders.accept(account,paid(second,"second-paid")));}
        finally{db.execute("alter table subscription_order drop constraint fixture_no_complete");}
        assertEquals(end,db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user));
        orders.fulfill(second);orders.fulfill(second);
        assertEquals(end.plusDays(30),db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user));
    }
    @Test void refundSendFailureRecoversWithSameMerchantRefundReference(){
        providers.configure(true);UUID id=id(buy(true,"refund-send"));orders.accept(account,paid(id,"paid"));approve(id);
        gateway.failRefund=true;
        assertThrows(ApiException.class,()->refunds.execute(id,actor,false));
        String reference=gateway.lastRefundReference;
        gateway.failRefund=false;gateway.refundMissing=true;refunds.execute(id,actor,false);
        assertEquals(reference,gateway.lastRefundReference);assertEquals("REFUNDED",orders.get(id,user).get("status"));
        assertEquals(0L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void successfulChannelRefundDatabaseFailureCanFinalizeOnlyOnce(){
        providers.configure(true);UUID id=id(buy(true,"refund-db"));orders.accept(account,paid(id,"paid"));approve(id);
        db.execute("alter table point_entry add constraint fixture_block_refund check(kind<>'REFUND')");
        try{assertThrows(RuntimeException.class,()->refunds.execute(id,actor,false));}
        finally{db.execute("alter table point_entry drop constraint fixture_block_refund");}
        assertEquals("PAID",orders.get(id,user).get("status"));
        var saved=db.queryForMap("select * from payment_refund where order_id=?",id);
        assertEquals("PENDING",saved.get("status"));assertEquals("SUCCEEDED",saved.get("gateway_status"));
        assertNotNull(saved.get("gateway_recorded_at"));assertNotNull(saved.get("gateway_refund_no"));
        String cipher=(String)saved.get("gateway_result_cipher");
        assertFalse(cipher.contains("refundNo"));assertFalse(cipher.contains("SUCCEEDED"));
        assertEquals("SUCCEEDED",providers.unsealData(cipher).get("status"));
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        gateway.failRefund=true;gateway.noRefundQueries=true;
        refunds.execute(id,actor,true);refunds.execute(id,actor,true);
        assertEquals(1,gateway.refunded.get());assertEquals(0,gateway.refundQueries.get());
        assertEquals(0L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void easypaySuccessSurvivesLocalRollbackAndRetriesWithoutAnyChannelOperation(){
        gateway.providerKey="easypay";gateway.noRefundQueries=true;paymentMethod="alipay";
        providers=new PaymentProviderService(db,new SecretCryptoService("fixture-encryption-key"),new ObjectMapper(),List.of(gateway),manager,true,"https://writer.example.test");
        orders=new PaymentOrderService(db,providers,manager);refunds=new PaymentRefundService(db,providers,orders,manager);
        account=providers.save(null,new PaymentProviderService.ProviderInput("easypay","Fixture EasyPay","CNY",List.of(paymentMethod),true,Map.of("secretKey","fixture-secret")));
        providers.configure(true);UUID id=id(buy(true,"easypay-refund-db"));orders.accept(account,paid(id,"paid"));approve(id);
        db.execute("alter table point_entry add constraint fixture_block_refund check(kind<>'REFUND')");
        try{assertThrows(RuntimeException.class,()->refunds.execute(id,actor,false));}
        finally{db.execute("alter table point_entry drop constraint fixture_block_refund");}
        assertEquals("SUCCEEDED",db.queryForObject("select gateway_status from payment_refund where order_id=?",String.class,id));
        assertEquals("PAID",orders.get(id,user).get("status"));
        gateway.failRefund=true;
        var restarted=new PaymentRefundService(db,providers,orders,manager);
        assertEquals("REFUNDED",restarted.execute(id,actor,false).get("status"));
        restarted.execute(id,actor,true);restarted.execute(id,actor,false);
        assertEquals(1,gateway.refunded.get());assertEquals(1,gateway.refundAttempts.get());assertEquals(0,gateway.refundQueries.get());
        assertEquals(1,db.queryForObject("select count(*) from point_entry where order_id=? and kind='REFUND'",Integer.class,id));
        assertEquals(0L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void refundFinalStatusFailureRollsBackMembershipAndPointsButKeepsChannelSuccess(){
        providers.configure(true);UUID first=id(buy(false,"refund-member"));orders.accept(account,paid(first,"first-paid"));
        UUID second=id(buy(false,"member-after-refund"));orders.accept(account,paid(second,"second-paid"));approve(first);
        var expiry=db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user);
        var later=db.queryForMap("select entitlement_start,entitlement_end from subscription_order where id=?",second);
        db.execute("alter table payment_refund add constraint fixture_block_refund_success check(status<>'SUCCEEDED')");
        try{assertThrows(RuntimeException.class,()->refunds.execute(first,actor,false));}
        finally{db.execute("alter table payment_refund drop constraint fixture_block_refund_success");}
        assertEquals("SUCCEEDED",db.queryForObject("select gateway_status from payment_refund where order_id=?",String.class,first));
        assertEquals("PAID",orders.get(first,user).get("status"));
        assertEquals(expiry,db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user));
        assertEquals(later,db.queryForMap("select entitlement_start,entitlement_end from subscription_order where id=?",second));
        assertEquals(1000L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        gateway.failRefund=true;gateway.noRefundQueries=true;
        refunds.execute(first,actor,false);
        var adjusted=db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user);
        assertTrue(adjusted.isBefore(expiry.minusDays(29)));assertTrue(adjusted.isAfter(expiry.minusDays(31)));
        assertEquals(0L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        refunds.execute(first,actor,true);refunds.execute(first,actor,false);
        assertEquals(adjusted,db.queryForObject("select expires_at from user_subscription where user_id=?",OffsetDateTime.class,user));
        assertEquals(1,gateway.refunded.get());assertEquals(0,gateway.refundQueries.get());
    }
    @Test void failedChannelRefundCanBeQueriedWithoutStartingAnotherRefund(){
        providers.configure(true);UUID id=id(buy(true,"refund-failed"));orders.accept(account,paid(id,"paid"));approve(id);
        gateway.refundStatus="FAILED";var failed=refunds.execute(id,actor,false);
        assertEquals("PAID",failed.get("status"));assertEquals("FAILED",failed.get("refund_status"));
        assertEquals("REFUND_FAILED",assertThrows(ApiException.class,()->refunds.execute(id,actor,false)).code());
        assertEquals("FAILED",refunds.execute(id,actor,true).get("refund_status"));
        assertEquals(1,gateway.refundQueries.get());
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
        gateway.refundStatus="SUCCEEDED";
        db.execute("alter table point_entry add constraint fixture_block_refund check(kind<>'REFUND')");
        try{assertThrows(RuntimeException.class,()->refunds.execute(id,actor,true));}
        finally{db.execute("alter table point_entry drop constraint fixture_block_refund");}
        assertEquals("FAILED",orders.get(id,user).get("refund_status"));
        assertEquals("SUCCEEDED",db.queryForObject("select gateway_status from payment_refund where order_id=?",String.class,id));
        gateway.noRefundQueries=true;gateway.failRefund=true;
        assertEquals("REFUNDED",refunds.execute(id,actor,false).get("status"));
        assertEquals(1,gateway.refundAttempts.get());assertEquals(2,gateway.refundQueries.get());
        assertEquals(0L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void mismatchedRefundQueryCannotReplaceTheStoredChannelIdentity(){
        providers.configure(true);UUID id=id(buy(true,"refund-query-mismatch"));orders.accept(account,paid(id,"paid"));approve(id);
        gateway.refundStatus="PENDING";refunds.execute(id,actor,false);
        String cipher=db.queryForObject("select gateway_result_cipher from payment_refund where order_id=?",String.class,id);
        gateway.refundStatus="SUCCEEDED";gateway.mismatchedRefund=true;
        assertEquals("REFUND_MISMATCH",assertThrows(ApiException.class,()->refunds.execute(id,actor,true)).code());
        assertEquals(cipher,db.queryForObject("select gateway_result_cipher from payment_refund where order_id=?",String.class,id));
        assertEquals("PENDING",orders.get(id,user).get("refund_status"));
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void staleRefundOperationCannotOverwriteAResultOrReleaseAnotherClaim(){
        providers.configure(true);UUID id=id(buy(true,"refund-stale"));orders.accept(account,paid(id,"paid"));approve(id);
        UUID replacement=UUID.randomUUID();
        gateway.beforeRefundResult=()->db.update("update payment_refund set operation_token=? where order_id=?",replacement,id);
        assertEquals("REFUND_OPERATION_STALE",assertThrows(ApiException.class,()->refunds.execute(id,actor,false)).code());
        var saved=db.queryForMap("select * from payment_refund where order_id=?",id);
        assertEquals(replacement,saved.get("operation_token"));assertNull(saved.get("gateway_result_cipher"));
        assertEquals("PAID",orders.get(id,user).get("status"));
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    @Test void unresolvedExpiredOrderIsClosedLocallyAndCanStillSettle(){
        providers.configure(true);UUID id=id(buy(true,"expired"));
        db.update("update subscription_order set expires_at=now()-interval '1 minute' where id=?",id);
        gateway.orderMissing=true;orders.verify(id,user);assertEquals("EXPIRED",orders.get(id,user).get("status"));
        gateway.orderMissing=false;orders.accept(account,paid(id,"late-paid"));
        assertEquals("COMPLETED",orders.get(id,user).get("fulfillment_status"));
    }
    @Test void legacySignedCallbackCannotSettleChannelOrder()throws Exception{
        providers.configure(true);UUID id=id(buy(true,"legacy-bypass"));
        var mapper=new ObjectMapper();String secret="legacy-fixture-secret";
        var legacy=new BillingService(db,mapper,new AuditService(db,mapper),secret,"",true,"https://checkout.example.test");
        Map<String,Object> payload=Map.of("eventId","legacy-event","orderId",id.toString(),"status","PAID");
        String body=mapper.writeValueAsString(payload);
        Mac hmac=Mac.getInstance("HmacSHA256");hmac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8),"HmacSHA256"));
        String signature="sha256="+HexFormat.of().formatHex(hmac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        assertEquals("NOT_FOUND",assertThrows(ApiException.class,()->legacy.processWebhook("stripe",body,signature,payload)).code());
        assertEquals("PENDING",orders.get(id,user).get("status"));
        assertEquals(0,db.queryForObject("select count(*) from point_entry where user_id=?",Integer.class,user));
    }
    @Test void webhookRejectsOversizedBodyAndConflictingEventWithoutGranting()throws Exception{
        providers.configure(true);UUID first=id(buy(true,"event-first")),second=id(buy(true,"event-second"));
        var controller=new PaymentNotificationController(providers,orders);
        var oversized=new MockHttpServletRequest("POST","/api/v1/payment/webhook/"+account+"/1");
        oversized.setContent(new byte[1024*1024+1]);
        assertEquals("PAYLOAD_TOO_LARGE",assertThrows(ApiException.class,()->controller.receive(account,1,oversized)).code());
        assertEquals(0,db.queryForObject("select count(*) from payment_receipt",Integer.class));
        orders.accept(account,paid(first,"shared-event"));
        assertEquals("EVENT_CONFLICT",assertThrows(ApiException.class,()->orders.accept(account,paid(second,"shared-event"))).code());
        assertEquals("PENDING",orders.get(second,user).get("status"));
        assertEquals(500L,db.queryForObject("select sum(delta) from point_entry where user_id=?",Long.class,user));
    }
    static final class FakeGateway implements PaymentGateway {
        final AtomicInteger created=new AtomicInteger(),refunded=new AtomicInteger(),refundQueries=new AtomicInteger(),refundAttempts=new AtomicInteger();
        final Map<String,PaymentRequest> requests=new ConcurrentHashMap<>();
        String providerKey="stripe";Runnable beforeRefundResult=()->{};
        String refundStatus="SUCCEEDED",verifiedSecret,lastRefundReference;Notification notification;
        boolean failRefund,refundMissing,orderMissing,noRefundQueries,mismatchedRefund;
        public String key(){return providerKey;}public void validateConfig(Map<String,String> config){assertNotNull(config.get("secretKey"));}
        public PaymentResult create(Account account,PaymentRequest input){created.incrementAndGet();requests.put(input.orderNo(),input);return result(input,"PENDING");}
        PaymentResult result(PaymentRequest input,String status){return new PaymentResult(input.orderNo(),"pi_"+input.orderNo(),status,input.amountMinor(),input.currency(),null,"https://checkout.example.test/"+input.orderNo(),"client-fixture",null,Map.of());}
        public PaymentResult query(Account account,String order,String trade){if(orderMissing)throw ApiException.conflict("GATEWAY_ORDER_NOT_FOUND","fixture");return result(requests.get(order),"PAID");}
        public Notification verify(Account account,String body,Map<String,String>headers){verifiedSecret=account.config().get("secretKey");return notification;}
        public RefundResult refund(Account account,RefundRequest request){refundAttempts.incrementAndGet();lastRefundReference=request.refundNo();if(failRefund)throw ApiException.conflict("GATEWAY_UNAVAILABLE","fixture");refunded.incrementAndGet();beforeRefundResult.run();return new RefundResult(request.refundNo(),refundStatus,request.amountMinor(),request.currency(),request.tradeNo());}
        public RefundResult queryRefund(Account account,RefundRequest request){refundQueries.incrementAndGet();if(noRefundQueries)throw ApiException.badRequest("GATEWAY_UNSUPPORTED","fixture");if(refundMissing)throw ApiException.conflict("REFUND_NOT_FOUND","fixture");return new RefundResult(mismatchedRefund?"another_refund":request.refundNo(),refundStatus,request.amountMinor(),request.currency(),request.tradeNo());}
        public void cancel(Account account,String order,String trade){}
    }
}
