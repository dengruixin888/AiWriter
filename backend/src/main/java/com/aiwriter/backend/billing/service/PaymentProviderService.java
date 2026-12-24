package com.aiwriter.backend.billing.service;

import com.aiwriter.backend.ai.provider.SecretCryptoService;
import com.aiwriter.backend.billing.gateway.PaymentGateway;
import com.aiwriter.backend.common.ApiException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;

import java.net.URI;
import java.util.*;

@Service
public class PaymentProviderService {
    private final JdbcTemplate db;
    private final SecretCryptoService crypto;
    private final ObjectMapper mapper;
    private final Map<String,PaymentGateway> gateways = new LinkedHashMap<>();
    private final boolean environmentEnabled;
    private final String publicUrl;
    private final TransactionTemplate tx;
    private static final Set<String> PUBLIC_FIELDS=Set.of("apiBase","apiUrl","pid","appId","mchId","certSerial",
            "publicKeyId","publishableKey","clientId","accountId","currency","countryCode","environment","sandbox",
            "cid","cidAlipay","cidWxpay","mpAppId","paymentMode");

    public PaymentProviderService(JdbcTemplate db,SecretCryptoService crypto,ObjectMapper mapper,
                                  List<PaymentGateway> gateways,PlatformTransactionManager manager,
                                  @Value("${aiwriter.billing.enabled:false}") boolean environmentEnabled,
                                  @Value("${aiwriter.billing.public-url:https://aiwriter.aixoai.com}") String publicUrl) {
        this.db=db; this.crypto=crypto; this.mapper=mapper; this.environmentEnabled=environmentEnabled;
        this.publicUrl=publicUrl.replaceAll("/+$",""); this.tx=new TransactionTemplate(manager);
        gateways.forEach(gateway->this.gateways.put(gateway.key(),gateway));
    }

    public PaymentGateway gateway(String key) {
        var gateway=gateways.get(key);
        if(gateway==null) throw ApiException.badRequest("UNSUPPORTED_PROVIDER","不支持此支付渠道");
        return gateway;
    }
    public boolean enabled() { return environmentEnabled && configuredEnabled(); }
    public boolean environmentEnabled() { return environmentEnabled; }
    public boolean configuredEnabled() { return Boolean.TRUE.equals(db.queryForObject("select enabled from payment_settings where id=true",Boolean.class)); }
    public void requireEnabled() {
        if(!enabled()) throw new ApiException("BILLING_DISABLED","付费功能尚未开放",HttpStatus.SERVICE_UNAVAILABLE);
    }
    public static boolean usesStableWebhook(String key) { return Set.of("stripe","airwallex").contains(key); }
    public String notifyUrl(AccountWithRevision account) {
        String url=publicUrl+"/api/v1/payment/webhook/"+account.account().id();
        return usesStableWebhook(account.account().key())?url:url+"/"+account.revision();
    }
    public String notifyUrl(UUID account) {
        Integer revision=db.queryForObject("select revision from payment_provider where id=?",Integer.class,account);
        return notifyUrl(account,revision);
    }
    public String notifyUrl(UUID account,int revision) { return notifyUrl(new AccountWithRevision(revision(account,revision),revision)); }
    public int currentRevision(UUID account) {return Objects.requireNonNull(db.queryForObject("select revision from payment_provider where id=?",Integer.class,account));}
    public record AccountWithRevision(PaymentGateway.Account account,int revision) {}
    public PaymentGateway.Account revision(UUID id,int revision) {
        var rows=db.queryForList("select snapshot_cipher from payment_provider_revision where account_id=? and revision=?",id,revision);
        if(rows.isEmpty())throw ApiException.notFound("支付渠道版本不存在");
        return snapshot((String)rows.getFirst().get("snapshot_cipher"));
    }
    /** Routing by untrusted order number performs a read scoped to the URL's channel account. */
    public AccountWithRevision notificationAccount(UUID id,String orderNo) {
        if(orderNo==null||orderNo.isBlank()||orderNo.length()>64)
            throw ApiException.badRequest("INVALID_PAYMENT_NOTIFICATION","支付通知缺少有效商户订单编号");
        var rows=db.queryForList("select gateway_snapshot_cipher,gateway_revision,provider from subscription_order where gateway_account_id=? and merchant_order_no=?",id,orderNo);
        if(rows.isEmpty())throw ApiException.notFound("支付通知未匹配订单");
        var row=rows.getFirst();
        if(!(row.get("gateway_revision") instanceof Number version)||version.intValue()<1||!(row.get("gateway_snapshot_cipher") instanceof String cipher))
            throw ApiException.badRequest("INVALID_PAYMENT_NOTIFICATION","支付订单缺少渠道快照");
        var account=snapshot(cipher);
        if(!id.equals(account.id())||!Objects.equals(row.get("provider"),account.key())||!usesStableWebhook(account.key()))
            throw ApiException.conflict("PROVIDER_SNAPSHOT_MISMATCH","支付订单渠道快照不匹配");
        return new AccountWithRevision(account,version.intValue());
    }
    public String returnUrl(UUID order) { return publicUrl+"/payment/result?order_id="+order; }
    public String seal(Object value) {
        try { return crypto.encrypt(mapper.writeValueAsString(value)); }
        catch(Exception e) { throw new IllegalStateException("Payment configuration could not be encrypted"); }
    }
    public Map<String,Object> unsealData(String value) {
        if(value==null || value.isBlank()) return Map.of();
        try { return mapper.readValue(crypto.decrypt(value),new TypeReference<>(){}); }
        catch(Exception e) { throw new IllegalStateException("Payment data could not be read"); }
    }
    public PaymentGateway.Account snapshot(String cipher) {
        try { return mapper.readValue(crypto.decrypt(cipher),PaymentGateway.Account.class); }
        catch(Exception e) { throw new IllegalStateException("Payment channel snapshot could not be read"); }
    }
    public PaymentGateway.Account account(UUID id,boolean requireActive) {
        var row=db.queryForList("select * from payment_provider where id=?"+(requireActive?" and enabled":""),id)
                .stream().findFirst().orElseThrow(()->ApiException.notFound("支付渠道不存在或已停用"));
        return account(row);
    }
    private PaymentGateway.Account account(Map<String,Object> row) {
        try {
            Map<String,String> config=mapper.readValue(crypto.decrypt((String)row.get("config_cipher")),new TypeReference<>(){});
            List<String> methods=mapper.readValue(row.get("methods").toString(),new TypeReference<>(){});
            return new PaymentGateway.Account((UUID)row.get("id"),(String)row.get("provider_key"),(String)row.get("name"),
                    (String)row.get("currency"),methods,config);
        } catch(Exception e) { throw new IllegalStateException("Payment configuration could not be read"); }
    }
    public List<Map<String,Object>> list(boolean admin) {
        return db.queryForList("select * from payment_provider"+(admin?"":" where enabled")+" order by created_at,id").stream().map(row->{
            var account=account(row);
            Map<String,Object> result=new LinkedHashMap<>();
            result.put("id",account.id()); result.put("key",account.key()); result.put("name",account.name());
            result.put("currency",account.currency()); result.put("methods",account.methods()); result.put("enabled",row.get("enabled"));
            if(admin) {
                Map<String,String> safe=new LinkedHashMap<>(); List<String> secrets=new ArrayList<>();
                account.config().forEach((key,value)->{if(PUBLIC_FIELDS.contains(key))safe.put(key,value);else if(value!=null&&!value.isBlank())secrets.add(key);});
                result.put("config",safe); result.put("secret_fields",secrets); result.put("revision",row.get("revision"));
                result.put("webhook_url",notifyUrl(new AccountWithRevision(account,((Number)row.get("revision")).intValue())));
            }
            return result;
        }).toList();
    }
    public record ProviderInput(String key,String name,String currency,List<String> methods,Boolean enabled,Map<String,String> config) {}
    public UUID save(UUID id,ProviderInput input) {
        return tx.execute(status->{
            boolean create=id==null; UUID target=create?UUID.randomUUID():id;
            Map<String,String> config=new LinkedHashMap<>();
            if(!create) {
                db.queryForObject("select id from payment_provider where id=? for update",UUID.class,target);
                var existing=account(target,false);
                if(!existing.key().equals(input.key()))throw ApiException.badRequest("PROVIDER_KEY_IMMUTABLE","渠道类型不能修改");
                config.putAll(existing.config());
            }
            if(input.config()!=null) config.putAll(input.config());
            if(input.name()==null||input.name().isBlank()||input.name().length()>100)throw ApiException.badRequest("INVALID_PROVIDER","请输入渠道名称");
            String currency=Optional.ofNullable(input.currency()).orElse("CNY").toUpperCase(Locale.ROOT);
            if(!Set.of("CNY","USD","EUR","GBP","HKD","SGD","JPY","AUD","CAD").contains(currency))
                throw ApiException.badRequest("INVALID_CURRENCY","不支持此币种");
            List<String> methods=input.methods()==null?List.of():input.methods().stream().distinct().toList();
            if(methods.isEmpty()||methods.size()>10||methods.stream().anyMatch(m->m==null||!m.matches("[a-z_]{2,30}")))
                throw ApiException.badRequest("INVALID_METHOD","请选择支付方式");
            Set<String> allowed=switch(Objects.requireNonNullElse(input.key(),"")){
                case "easypay" -> Set.of("alipay","wxpay");
                case "alipay" -> Set.of("alipay");
                case "wxpay" -> Set.of("wxpay");
                case "stripe" -> Set.of("card","alipay","wxpay","link","stripe");
                case "airwallex" -> Set.of("airwallex","card");
                default -> Set.of();
            };
            if(!allowed.containsAll(methods))throw ApiException.badRequest("INVALID_METHOD","渠道类型与支付方式不匹配");
            if(config.size()>40||config.entrySet().stream().anyMatch(e->e.getKey()==null||e.getValue()==null||e.getKey().length()>64||e.getValue().length()>24000))
                throw ApiException.badRequest("INVALID_CONFIG","渠道配置超出范围");
            config.put("currency",currency);
            var gateway=gateway(input.key());
            if(Boolean.TRUE.equals(input.enabled()))gateway.validateConfig(config);
            // Even disabled drafts cannot save credential-bearing URLs.
            for(String key:List.of("apiBase","apiUrl")) if(config.containsKey(key)&&!config.get(key).isBlank()) {
                try { var uri=URI.create(config.get(key)); if(!"https".equalsIgnoreCase(uri.getScheme())||uri.getHost()==null||uri.getUserInfo()!=null||uri.getQuery()!=null||uri.getFragment()!=null)throw new IllegalArgumentException(); }
                catch(Exception e){throw ApiException.badRequest("INVALID_GATEWAY_URL","渠道地址须为不含密钥参数的 HTTPS 地址");}
            }
            String methodJson;try{methodJson=mapper.writeValueAsString(methods);}catch(Exception e){throw new IllegalStateException(e);}
            if(create)db.update("insert into payment_provider(id,provider_key,name,currency,methods,config_cipher,enabled) values(?,?,?,?,?::jsonb,?,?)",
                    target,input.key(),input.name().trim(),currency,methodJson,seal(config),Boolean.TRUE.equals(input.enabled()));
            else db.update("update payment_provider set name=?,currency=?,methods=?::jsonb,config_cipher=?,enabled=?,revision=revision+1,updated_at=now() where id=?",
                    input.name().trim(),currency,methodJson,seal(config),Boolean.TRUE.equals(input.enabled()),target);
            Integer revision=db.queryForObject("select revision from payment_provider where id=?",Integer.class,target);
            db.update("insert into payment_provider_revision(account_id,revision,snapshot_cipher) values(?,?,?)",target,revision,seal(account(target,false)));
            return target;
        });
    }
    public void disable(UUID id) {
        if(db.update("update payment_provider set enabled=false,updated_at=now() where id=?",id)!=1)throw ApiException.notFound("支付渠道不存在");
    }
    public void configure(boolean enabled) { db.update("update payment_settings set enabled=?,updated_at=now() where id=true",enabled); }
}
