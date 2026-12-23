package com.aiwriter.backend.billing;

import com.aiwriter.backend.billing.service.BillingService;
import com.aiwriter.backend.common.AuditService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.UUID;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

class PaymentMonthlyGrantIntegrationTest {
    static JdbcTemplate db;
    static TransactionTemplate tx;
    static BillingService billing;
    UUID user,order;

    @BeforeAll static void database() {
        String url=System.getenv("AIWRITER_TEST_DB_URL");
        Assumptions.assumeTrue(url!=null&&url.startsWith("jdbc:postgresql://127.0.0.1:"),"Requires disposable local PostgreSQL");
        String password=System.getenv("AIWRITER_TEST_DB_PASSWORD");
        String schema="payment_monthly_grant_test";
        Flyway.configure().dataSource(url,"aiwriter",password).schemas(schema).load().migrate();
        var source=new DriverManagerDataSource(url+(url.contains("?")?"&":"?")+"currentSchema="+schema,"aiwriter",password);
        db=new JdbcTemplate(source);tx=new TransactionTemplate(new DataSourceTransactionManager(source));
        var mapper=new ObjectMapper();
        billing=new BillingService(db,mapper,new AuditService(db,mapper),"","",false,"");
    }
    @BeforeEach void setup() {
        user=UUID.randomUUID();order=UUID.randomUUID();UUID provider=UUID.randomUUID();
        db.update("insert into app_user(id,email,password_hash,display_name) values(?,?,'unused','Grant fixture')",user,user+"@fixture.invalid");
        db.update("insert into payment_provider(id,provider_key,name,currency,config_cipher) values(?,'stripe','Fixture','CNY','unused')",provider);
        db.update("""
            insert into subscription_order(id,user_id,plan_id,provider,idempotency_key,status,amount_minor,currency,
                grant_points,gateway_account_id,entitlement_start,entitlement_end)
            select ?,?,id,'stripe',?,'PAID',9900,'CNY',1000,?,now()-interval '1 hour',now()+interval '29 days'
            from subscription_plan where plan_key='svip'
            """,order,user,order.toString(),provider);
    }
    long balance() {return db.queryForObject("select coalesce(sum(delta),0) from point_entry where user_id=?",Long.class,user);}
    @Test void monthlyGrantWaitsForFulfillmentAndRemainsIdempotent() {
        tx.executeWithoutResult(status->billing.issueDueGrants(user));
        assertEquals(0,balance());
        db.update("update subscription_order set fulfillment_status='COMPLETED' where id=?",order);
        tx.executeWithoutResult(status->billing.issueDueGrants(user));
        tx.executeWithoutResult(status->billing.issueDueGrants(user));
        assertEquals(1000,balance());
    }
    @Test void grantWaitsForRefundUserLockAndRechecksCommittedOrderStatus()throws Exception {
        db.update("update subscription_order set fulfillment_status='COMPLETED' where id=?",order);
        var executor=Executors.newSingleThreadExecutor();
        var started=new CountDownLatch(1);
        try {
            Future<?> grant=tx.execute(status->{
                db.queryForObject("select id from app_user where id=? for update",UUID.class,user);
                Future<?> pending=executor.submit(()->tx.executeWithoutResult(other->{started.countDown();billing.issueDueGrants(user);}));
                try {
                    assertTrue(started.await(5,TimeUnit.SECONDS));
                    assertThrows(TimeoutException.class,()->pending.get(300,TimeUnit.MILLISECONDS));
                } catch(InterruptedException e) {Thread.currentThread().interrupt();throw new IllegalStateException(e);}
                db.update("update subscription_order set status='REFUNDED' where id=?",order);
                return pending;
            });
            grant.get(10,TimeUnit.SECONDS);
            assertEquals(0,balance());
        } finally {executor.shutdownNow();}
    }
}
