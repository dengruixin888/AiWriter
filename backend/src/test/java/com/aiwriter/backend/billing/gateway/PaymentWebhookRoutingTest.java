package com.aiwriter.backend.billing.gateway;

import com.aiwriter.backend.ai.provider.SecretCryptoService;
import com.aiwriter.backend.billing.controller.PaymentNotificationController;
import com.aiwriter.backend.billing.gateway.PaymentGateway.Account;
import com.aiwriter.backend.billing.gateway.PaymentGateway.Notification;
import com.aiwriter.backend.billing.service.PaymentOrderService;
import com.aiwriter.backend.billing.service.PaymentProviderService;
import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static com.aiwriter.backend.billing.gateway.InternationalGatewaySupport.form;
import static com.aiwriter.backend.billing.gateway.InternationalGatewaySupport.hmac;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

/** Real snapshot encryption, provider updates and channel signatures with an in-memory JDBC fixture. */
class PaymentWebhookRoutingTest {
    private static final Clock CLOCK=Clock.fixed(Instant.parse("2026-12-16T12:00:00Z"),ZoneOffset.UTC);
    private static final ObjectMapper JSON=new ObjectMapper();
    private static final String ORIGIN="https://writer.example.test";
    private static final String ORDER_ONE="1".repeat(32),ORDER_TWO="2".repeat(32);

    private static final class Fixture {
        final UUID id=UUID.randomUUID();
        final String key;
        final JdbcTemplate db=mock(JdbcTemplate.class);
        final GatewayHttpClient http=mock(GatewayHttpClient.class);
        final PaymentOrderService orders=mock(PaymentOrderService.class);
        final Map<String,Object> provider=new HashMap<>();
        final Map<Integer,String> revisions=new HashMap<>();
        final Map<String,Map<String,Object>> orderRows=new HashMap<>();
        final PaymentGateway gateway;
        final PaymentProviderService providers;
        final PaymentNotificationController controller;

        Fixture(String key) {
            this.key=key;
            gateway=switch(key) {
                case "stripe" -> new StripeGateway(http,JSON,CLOCK);
                case "airwallex" -> new AirwallexGateway(http,JSON,CLOCK);
                case "easypay" -> new EasyPayGateway(http,JSON);
                default -> throw new IllegalArgumentException();
            };
            var manager=mock(PlatformTransactionManager.class);
            when(manager.getTransaction(any())).thenAnswer(invocation->new SimpleTransactionStatus());
            providers=new PaymentProviderService(db,new SecretCryptoService("fixture-encryption-key"),JSON,List.of(gateway),manager,true,ORIGIN);
            controller=new PaymentNotificationController(providers,orders);
            var config=new LinkedHashMap<String,String>();
            config.put("webhookSecret","old-fixture-secret");
            switch(key) {
                case "stripe" -> {config.put("secretKey","sk_test_fixture");config.put("publishableKey","pk_test_fixture");}
                case "airwallex" -> {config.put("clientId","client_fixture");config.put("apiKey","api_fixture");config.put("apiBase","https://api-demo.airwallex.com/api/v1");config.put("accountId","account_fixture");}
                case "easypay" -> {config.put("pid","1001");config.put("pkey","easy-fixture-key");config.put("apiBase","https://merchant.example");}
            }
            provider.putAll(Map.of("id",id,"provider_key",key,"name","Original","currency",key.equals("easypay")?"CNY":"USD",
                    "methods",key.equals("easypay")?"[\"alipay\"]":"[\"card\"]","config_cipher",providers.seal(config),"enabled",true,"revision",1));
            when(db.queryForList(startsWith("select * from payment_provider where id=?"),eq(id))).thenAnswer(invocation->List.of(new HashMap<>(provider)));
            when(db.queryForList(eq("select * from payment_provider order by created_at,id"))).thenAnswer(invocation->List.of(new HashMap<>(provider)));
            when(db.queryForObject(eq("select id from payment_provider where id=? for update"),eq(UUID.class),eq(id))).thenReturn(id);
            when(db.queryForObject(eq("select revision from payment_provider where id=?"),eq(Integer.class),eq(id))).thenAnswer(invocation->provider.get("revision"));
            when(db.update(startsWith("update payment_provider set name="),anyString(),anyString(),anyString(),anyString(),anyBoolean(),eq(id)))
                    .thenAnswer(invocation->{
                        provider.put("name",invocation.getArgument(1));provider.put("currency",invocation.getArgument(2));
                        provider.put("methods",invocation.getArgument(3));provider.put("config_cipher",invocation.getArgument(4));
                        provider.put("enabled",invocation.getArgument(5));provider.put("revision",((Number)provider.get("revision")).intValue()+1);return 1;
                    });
            when(db.update(startsWith("insert into payment_provider_revision("),eq(id),anyInt(),anyString()))
                    .thenAnswer(invocation->{revisions.put(invocation.getArgument(2),invocation.getArgument(3));return 1;});
            when(db.queryForList(eq("select snapshot_cipher from payment_provider_revision where account_id=? and revision=?"),eq(id),anyInt()))
                    .thenAnswer(invocation->{String cipher=revisions.get(invocation.<Integer>getArgument(2));return cipher==null?List.of():List.of(Map.of("snapshot_cipher",cipher));});
            when(db.queryForList(eq("select gateway_snapshot_cipher,gateway_revision,provider from subscription_order where gateway_account_id=? and merchant_order_no=?"),any(UUID.class),anyString()))
                    .thenAnswer(invocation->{
                        var row=orderRows.get(invocation.<String>getArgument(2));
                        return row==null||!invocation.getArgument(1).equals(row.get("gateway_account_id"))?List.of():List.of(new HashMap<>(row));
                    });
            revisions.put(1,providers.seal(current()));
        }

        Account current() {return providers.account(id,false);}
        void save(String name,Map<String,String> update) {
            providers.save(id,new PaymentProviderService.ProviderInput(key,name,current().currency(),current().methods(),true,update));
        }
        void order(String number) {
            orderRows.put(number,new HashMap<>(Map.of("gateway_account_id",id,"gateway_snapshot_cipher",providers.seal(current()),
                    "gateway_revision",provider.get("revision"),"provider",key)));
        }
        String event(String number) {
            var intent=new LinkedHashMap<String,Object>();
            intent.put("id",(key.equals("stripe")?"pi_":"int_")+number);intent.put("currency","USD");
            var event=new LinkedHashMap<String,Object>();event.put("id","evt_"+number);
            if(key.equals("stripe")) {
                event.put("type","payment_intent.succeeded");intent.put("status","succeeded");intent.put("amount",1250);
                intent.put("amount_received",1250);intent.put("metadata",Map.of("orderId",number));
            } else {
                event.put("name","payment_intent.succeeded");event.put("account_id","account_fixture");
                intent.put("status","SUCCEEDED");intent.put("amount",new java.math.BigDecimal("12.50"));intent.put("merchant_order_id",number);
            }
            event.put("data",Map.of("object",intent));
            return InternationalGatewaySupport.json(JSON,event);
        }
        MockHttpServletRequest request(String body,String secret) {
            var request=new MockHttpServletRequest("POST","/api/v1/payment/webhook/"+id);
            request.setContent(body.getBytes(StandardCharsets.UTF_8));
            if(key.equals("stripe")) {
                String timestamp=Long.toString(CLOCK.instant().getEpochSecond());
                request.addHeader("Stripe-Signature","t="+timestamp+",v1="+hmac(secret,timestamp+"."+body));
            } else {
                String timestamp=Long.toString(CLOCK.millis());
                request.addHeader("x-timestamp",timestamp);request.addHeader("x-signature",hmac(secret,timestamp+body));
            }
            return request;
        }
        void assertAccepted(String number,int revision) {
            var notification=ArgumentCaptor.forClass(Notification.class);
            verify(orders).accept(eq(id),eq(revision),notification.capture());
            assertEquals(number,notification.getValue().orderNo());assertEquals(1250,notification.getValue().amountMinor());
            assertEquals("PAID",notification.getValue().status());
        }
    }

    @ParameterizedTest @ValueSource(strings={"stripe","airwallex"})
    void renamingProviderKeepsStableAddressAndAuthenticatesOldAndNewOrders(String key)throws Exception {
        var fixture=new Fixture(key);fixture.order(ORDER_ONE);
        String address=fixture.providers.list(true).getFirst().get("webhook_url").toString();
        fixture.save("Renamed",Map.of());fixture.order(ORDER_TWO);
        assertEquals(ORIGIN+"/api/v1/payment/webhook/"+fixture.id,address);
        assertEquals(address,fixture.providers.list(true).getFirst().get("webhook_url"));
        assertEquals(address,fixture.providers.notifyUrl(fixture.id,1));assertEquals(address,fixture.providers.notifyUrl(fixture.id,2));
        for(String order:List.of(ORDER_ONE,ORDER_TWO))
            assertEquals(200,fixture.controller.receiveStable(fixture.id,fixture.request(fixture.event(order),"old-fixture-secret")).getStatusCode().value());
        fixture.assertAccepted(ORDER_ONE,1);fixture.assertAccepted(ORDER_TWO,2);
        verifyNoInteractions(fixture.http);
    }

    @ParameterizedTest @ValueSource(strings={"stripe","airwallex"})
    void rotatedCredentialsUseEachOrdersEncryptedSnapshotOnStableAndLegacyPaths(String key)throws Exception {
        var fixture=new Fixture(key);fixture.order(ORDER_ONE);
        fixture.save("Rotated",Map.of("webhookSecret","new-fixture-secret",key.equals("stripe")?"secretKey":"apiKey","rotated-api-fixture"));
        fixture.order(ORDER_TWO);
        assertEquals(200,fixture.controller.receiveStable(fixture.id,fixture.request(fixture.event(ORDER_ONE),"old-fixture-secret")).getStatusCode().value());
        // Existing merchant endpoints with a version in their URL also select the actual order version.
        assertEquals(200,fixture.controller.receive(fixture.id,1,fixture.request(fixture.event(ORDER_TWO),"new-fixture-secret")).getStatusCode().value());
        fixture.assertAccepted(ORDER_ONE,1);fixture.assertAccepted(ORDER_TWO,2);
        clearInvocations(fixture.orders);
        assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,fixture.request(fixture.event(ORDER_ONE),"new-fixture-secret")));
        assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,fixture.request(fixture.event(ORDER_TWO),"old-fixture-secret")));
        verifyNoInteractions(fixture.orders,fixture.http);
    }

    @ParameterizedTest @ValueSource(strings={"stripe","airwallex"})
    void untrustedRoutingHintCannotCrossAccountOrSettleTamperedNotification(String key)throws Exception {
        var fixture=new Fixture(key);fixture.order(ORDER_ONE);fixture.order(ORDER_TWO);
        fixture.orderRows.get(ORDER_TWO).put("gateway_account_id",UUID.randomUUID());
        assertEquals("NOT_FOUND",assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,fixture.request(fixture.event(ORDER_TWO),"old-fixture-secret"))).code());
        String valid=fixture.event(ORDER_ONE);
        var tampered=fixture.request(valid,"old-fixture-secret");tampered.setContent((valid+" " ).getBytes(StandardCharsets.UTF_8));
        assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,tampered));
        fixture.orderRows.get(ORDER_TWO).put("gateway_account_id",fixture.id);
        var forgedRoute=fixture.request(valid,"old-fixture-secret");
        forgedRoute.setContent(valid.replace(ORDER_ONE,ORDER_TWO).getBytes(StandardCharsets.UTF_8));
        assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,forgedRoute));
        verifyNoInteractions(fixture.orders,fixture.http);
    }

    @ParameterizedTest @ValueSource(strings={"stripe","airwallex"})
    void routingRejectsDuplicateJsonTrailingTokensMissingOrNonTextOrderAndOversizePayload(String key) {
        var fixture=new Fixture(key);fixture.order(ORDER_ONE);String valid=fixture.event(ORDER_ONE);
        String orderField=key.equals("stripe")?"orderId":"merchant_order_id";
        String field="\""+orderField+"\":\""+ORDER_ONE+"\"";
        for(String invalid:List.of(valid+"{}",valid.replace(field,field+","+field),valid.replace(field,"\""+orderField+"\":123"),
                valid.replace(field,"\"other\":\"x\""),"[]","{invalid}","x".repeat(1024*1024+1))) {
            assertThrows(ApiException.class,()->fixture.gateway.notificationOrderNo(invalid));
            assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,fixture.request(invalid,"old-fixture-secret")));
        }
        verify(fixture.db,never()).queryForList(startsWith("select gateway_snapshot_cipher"),any(UUID.class),anyString());
        verifyNoInteractions(fixture.orders,fixture.http);
    }

    @Test void rejectsInvalidUtf8AndDuplicateSignatureHeadersBeforeRouting() {
        var fixture=new Fixture("stripe");fixture.order(ORDER_ONE);
        var invalid=fixture.request(fixture.event(ORDER_ONE),"old-fixture-secret");invalid.setContent(new byte[]{(byte)0xc3,0x28});
        assertEquals("INVALID_PAYMENT_NOTIFICATION",assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,invalid)).code());
        var duplicate=fixture.request(fixture.event(ORDER_ONE),"old-fixture-secret");duplicate.addHeader("Stripe-Signature","t=1,v1=invalid");
        assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,duplicate));
        verifyNoInteractions(fixture.orders,fixture.http);
    }

    @ParameterizedTest @ValueSource(strings={"stripe","airwallex"})
    void irrelevantEventsMustVerifyBeforeAcknowledgement(String key)throws Exception {
        var fixture=new Fixture(key);String event=key.equals("stripe")?"{\"id\":\"evt_fixture\",\"type\":\"customer.updated\"}":"{\"id\":\"evt_fixture\",\"name\":\"refund.settled\"}";
        assertEquals(200,fixture.controller.receiveStable(fixture.id,fixture.request(event,"old-fixture-secret")).getStatusCode().value());
        assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,fixture.request(event,"wrong-secret")));
        verifyNoInteractions(fixture.orders,fixture.http);
    }

    @Test void domesticVersionedEndpointKeepsContractAndLimitsRawGetQueryByBytes()throws Exception {
        var fixture=new Fixture("easypay");String url=ORIGIN+"/api/v1/payment/webhook/"+fixture.id+"/1";
        assertEquals(url,fixture.providers.list(true).getFirst().get("webhook_url"));assertEquals(url,fixture.providers.notifyUrl(fixture.id,1));
        var params=new LinkedHashMap<>(Map.of("pid","1001","trade_no","trade_fixture","out_trade_no",ORDER_ONE,"trade_status","TRADE_SUCCESS","money","12.50"));
        params.put("sign",EasyPayGateway.sign(params,"easy-fixture-key"));params.put("sign_type","MD5");
        var request=new MockHttpServletRequest("GET",url);request.setQueryString(form(params));
        assertEquals("success",fixture.controller.receive(fixture.id,1,request).getBody());fixture.assertAccepted(ORDER_ONE,1);
        clearInvocations(fixture.orders);
        for(String query:List.of("x".repeat(1024*1024+1),"写".repeat(400_000))) {
            var oversized=new MockHttpServletRequest("GET",url);oversized.setQueryString(query);
            assertEquals("PAYLOAD_TOO_LARGE",assertThrows(ApiException.class,()->fixture.controller.receive(fixture.id,1,oversized)).code());
        }
        assertThrows(ApiException.class,()->fixture.controller.receiveStable(fixture.id,new MockHttpServletRequest("POST",url)));
        verifyNoInteractions(fixture.orders,fixture.http);
    }

    @ParameterizedTest @ValueSource(booleans={false,true})
    void stripeAliasAndCardAreDeduplicatedToOneUpstreamCardMethod(boolean includeCard) {
        var fixture=new Fixture("stripe");
        fixture.providers.save(fixture.id,new PaymentProviderService.ProviderInput("stripe","Alias","USD",includeCard?List.of("stripe","card"):List.of("stripe"),true,Map.of()));
        when(fixture.http.send(eq("POST"),eq("https://api.stripe.com/v1/payment_intents"),anyMap(),anyString()))
                .thenReturn(new GatewayHttpClient.Response(200,"{\"id\":\"pi_fixture\",\"status\":\"requires_payment_method\",\"amount\":1250,\"currency\":\"usd\",\"client_secret\":\"fixture_secret\",\"metadata\":{\"orderId\":\""+ORDER_ONE+"\"}}",Map.of()));
        var result=fixture.gateway.create(fixture.current(),new PaymentGateway.PaymentRequest(ORDER_ONE,1250,"USD","subject","stripe",null,null,null,false,null));
        assertEquals("pi_fixture",result.tradeNo());
        verify(fixture.http).send(eq("POST"),anyString(),anyMap(),argThat(body->{var params=EasyPayGateway.parseForm(body);return "card".equals(params.get("payment_method_types[0]"))&&!params.containsKey("payment_method_types[1]");}));
    }
}
