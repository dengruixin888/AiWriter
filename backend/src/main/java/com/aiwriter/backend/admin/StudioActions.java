package com.aiwriter.backend.admin;

import com.aiwriter.backend.common.ApiException;
import com.aiwriter.backend.ai.service.LlmProxyService;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.*;

@Service
public class StudioActions {
    private final JdbcTemplate db;
    private final AdminAuthorizationService auth;
    private final LlmProxyService models;

    public StudioActions(JdbcTemplate db, AdminAuthorizationService auth, LlmProxyService models) {
        this.db=db;
        this.auth=auth;
        this.models=models;
    }

    public record Change(String action, UUID target, String reason, Long points, Integer version,
                         String model, BigDecimal input, BigDecimal output,
                         BigDecimal inputPoints, BigDecimal outputPoints, Integer priceMinor,
                         String productKey, String name, Boolean enabled) {}

    public record Proposal(UUID target, Map<String,Object> data) {}

    private Map<String,Object> one(String sql, Object... args) {
        return db.queryForList(sql,args).stream().findFirst().orElseThrow(() -> ApiException.notFound("记录不存在或已失效"));
    }

    private static void check(boolean ok) {
        if (!ok) throw ApiException.badRequest("INVALID_CHANGE","请核对申请对象、金额、积分和版本");
    }

    private static BigDecimal price(BigDecimal value, int scale) {
        check(value!=null && value.signum()>=0 && value.scale()<=scale && value.compareTo(new BigDecimal("100000000"))<=0);
        return value;
    }

    public Proposal prepare(UUID actor, Change c) {
        check(c.reason()!=null && !c.reason().isBlank() && c.reason().length()<=500 && c.action()!=null);
        UUID target=c.target();
        Map<String,Object> p=new LinkedHashMap<>();
        switch (c.action()) {
            case "POINT_ADJUST", "SUPPORT_COMPENSATE" -> {
                boolean compensation=c.action().startsWith("SUPPORT");
                auth.requirePermission(actor,compensation?"support.compensate":"billing.points.adjust",compensation?"support":"membership");
                check(c.points()!=null && c.points()!=0 && c.points()>=-100000000 && c.points()<=100000000 && (!compensation || c.points()>0));
                UUID account=target;
                if(compensation) {
                    account=(UUID)one("select user_id from support_ticket where id=? and assignee=? and status<>'CLOSED' for update",target,actor).get("user_id");
                    if(Boolean.TRUE.equals(db.queryForObject("select exists(select 1 from admin_approval_request where target_id=? and action_type='SUPPORT_COMPENSATE' and status='APPROVED')",Boolean.class,target)))
                        throw ApiException.conflict("ALREADY_COMPENSATED","此工单已补偿");
                }
                p.put("userId",account);
                p.put("account",one("select email from app_user where id=?",account).get("email"));
                p.put("points",c.points());
            }
            case "REFUND_REQUEST" -> {
                auth.requirePermission(actor,"billing.refund.request","membership");
                p.putAll(one("""
                    select o.amount_minor,o.currency,o.provider,u.email as account
                      from subscription_order o join app_user u on u.id=o.user_id
                     where o.id=? and o.status='PAID' and o.refund_requested_at is null for update of o
                    """,target));
            }
            case "COMMUNITY_RECOMMEND" -> {
                auth.requirePermission(actor,"community.recommend","community");
                p.putAll(one("""
                    select v.title,v.version,p.recommended,p.kind from community_post p
                    join community_version v on v.post_id=p.id where p.id=? and not p.hidden
                    and v.version=? and p.recommended is distinct from v.version
                    """,target,c.version()));
            }
            case "MODEL_PRICE" -> {
                auth.requirePermission(actor,"models.price.request","ai_service");
                check(c.model()!=null && models.channels().stream().anyMatch(m->c.model().equals(m.get("model"))));
                db.update("insert into model_billing_rule(model_key,display_name,enabled) values(?,?,false) on conflict do nothing",c.model(),c.model());
                var old=one("select id,revision,input_price_per_million,output_price_per_million,input_points,output_points from model_billing_rule where model_key=? for update",c.model());
                target=(UUID)old.remove("id");
                p.put("before",old);
                p.put("model",c.model());
                p.put("input",price(c.input(),8));
                p.put("output",price(c.output(),8));
                p.put("inputPoints",price(c.inputPoints(),4));
                p.put("outputPoints",price(c.outputPoints(),4));
            }
            case "PLAN_PRICE","TOPUP_PRICE" -> {
                auth.requirePermission(actor,"billing.products","membership");
                check(c.priceMinor()!=null && c.priceMinor()>=0 && c.points()!=null && c.points()>=0 && c.points()<=100000000);
                p.put("priceMinor",c.priceMinor());
                p.put("points",c.points());
                if(c.action().equals("PLAN_PRICE")) {
                    var plan=one("select id,price_minor,monthly_points from subscription_plan where plan_key='svip' and currency='CNY'");
                    target=(UUID)plan.remove("id");
                    p.put("before",plan);
                } else {
                    check(c.productKey()!=null && c.productKey().matches("[a-z0-9_-]{1,64}") && c.name()!=null && !c.name().isBlank() && c.name().length()<=120 && c.points()>0 && c.priceMinor()>0);
                    target=UUID.nameUUIDFromBytes(("product:"+c.productKey()).getBytes(java.nio.charset.StandardCharsets.UTF_8));
                    p.put("productKey",c.productKey());
                    p.put("name",c.name().trim());
                    p.put("enabled",Boolean.TRUE.equals(c.enabled()));
                }
            }
            default -> throw ApiException.badRequest("UNKNOWN_CHANGE","不支持该申请");
        }
        return new Proposal(target,p);
    }

    public void apply(UUID approval, UUID target, UUID actor, String action, JsonNode p) {
        int changed=switch(action) {
            case "POINT_ADJUST","SUPPORT_COMPENSATE" -> {
                UUID account=UUID.fromString(p.get("userId").asText());
                boolean support=action.startsWith("SUPPORT");
                auth.requirePermission(actor,support?"support.compensate":"billing.points.adjust",support?"support":"membership");
                if(support) one("select id from support_ticket where id=? and user_id=? and assignee=? for update",target,account,actor);
                one("select id from app_user where id=? for update",account);
                long delta=p.get("points").longValue();
                if(delta<0 && db.queryForObject("select coalesce(sum(delta),0) from point_entry where user_id=?",Long.class,account)<-delta)
                    throw ApiException.conflict("INSUFFICIENT_POINTS","可用积分不足");
                yield db.update("insert into point_entry(user_id,delta,kind,reference) values(?,?,?,?)",account,delta,action,approval);
            }
            case "REFUND_REQUEST" -> {
                auth.requirePermission(actor,"billing.refund.request","membership");
                yield db.update("update subscription_order set refund_requested_at=now() where id=? and status='PAID' and refund_requested_at is null and amount_minor=?",target,p.get("amount_minor").intValue());
            }
            case "MODEL_PRICE" -> {
                auth.requirePermission(actor,"models.price.request","ai_service");
                yield db.update("""
                    update model_billing_rule set input_price_per_million=?,output_price_per_million=?,input_points=?,
                    output_points=?,revision=revision+1,enabled=true,updated_at=now() where id=? and revision=?
                    """,p.get("input").decimalValue(),p.get("output").decimalValue(),p.get("inputPoints").decimalValue(),
                        p.get("outputPoints").decimalValue(),target,p.path("before").get("revision").intValue());
            }
            case "COMMUNITY_RECOMMEND" -> {
                auth.requirePermission(actor,"community.recommend","community");
                yield db.update("update community_post set recommended=? where id=? and not hidden",p.get("version").intValue(),target);
            }
            case "PLAN_PRICE" -> {
                auth.requirePermission(actor,"billing.products","membership");
                yield db.update("update subscription_plan set price_minor=?,monthly_points=? where id=? and plan_key='svip'",p.get("priceMinor").intValue(),p.get("points").longValue(),target);
            }
            case "TOPUP_PRICE" -> {
                auth.requirePermission(actor,"billing.products","membership");
                yield db.update("""
                    insert into point_product(id,product_key,name,points,price_minor,enabled) values(?,?,?,?,?,?)
                    on conflict(product_key) do update set name=excluded.name,points=excluded.points,
                    price_minor=excluded.price_minor,enabled=excluded.enabled
                    """,target,p.get("productKey").asText(),p.get("name").asText(),p.get("points").longValue(),p.get("priceMinor").intValue(),p.get("enabled").booleanValue());
            }
            default -> 0;
        };
        if(changed!=1) throw ApiException.conflict("STALE_CHANGE","记录已变更，请驳回后重新申请");
    }
}
