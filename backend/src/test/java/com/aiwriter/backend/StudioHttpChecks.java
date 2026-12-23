package com.aiwriter.backend;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.servlet.context.ServletWebServerApplicationContext;
import org.springframework.jdbc.core.JdbcTemplate;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Path;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Runs only against the disposable database created by DatabaseMigrationIntegrationTest. */
final class StudioHttpChecks {
    private final ObjectMapper json = new ObjectMapper();
    private String base;
    private HttpClient http;
    private record Account(UUID id, String token) {}

    void verify(String url, String username, String password, Path dir) {
        try (var context = new SpringApplicationBuilder(AiWriterApplication.class).run(
                "--server.address=127.0.0.1", "--server.port=0",
                "--spring.datasource.url=" + url, "--spring.datasource.username=" + username,
                "--spring.datasource.password=" + password,
                "--spring.autoconfigure.exclude=org.springframework.boot.autoconfigure.data.redis.RedisAutoConfiguration",
                "--aiwriter.auth.require-email-verification=false", "--aiwriter.admin.bootstrap-email=",
                "--aiwriter.security.jwt-key-dir=" + dir.resolve("keys"),
                "--aiwriter.skills.storage-root=" + dir.resolve("skills"),
                "--aiwriter.billing.enabled=false");
             var client = HttpClient.newHttpClient()) {
            http = client;
            base = "http://127.0.0.1:" + ((ServletWebServerApplicationContext) context).getWebServer().getPort() + "/api/v1";
            var db = context.getBean(JdbcTemplate.class);
            var author = register("writer");
            var reader = register("reader");
            var manager = register("manager");
            var staff = register("staff");
            db.update("update app_user set role='ADMIN',email_verified_at=now() where id in (?,?)", manager.id, staff.id);
            var role = UUID.randomUUID();
            db.update("insert into admin_role(id,role_key,name,created_by) values (?,'service','Service',?)", role, manager.id);
            db.update("insert into admin_role_member(user_id,role_id,assigned_by) values (?,?,?)", staff.id, role, manager.id);
            db.update("""
                    insert into admin_role_permission(role_id,permission_key,scope_key) values
                    (?,'support.view','support'),(?,'support.reply','support'),(?,'support.compensate','support'),
                    (?,'community.moderate','community'),(?,'community.recommend','community')
                    """, role, role, role, role, role);
            assertEquals(14, get(manager, "/admin/studio/metrics?days=7").path("series").size());
            get(manager, "/admin/studio/billing");
            get(manager, "/admin/studio/models");
            get(author, "/usage");
            payment(author, manager, staff);
            support(author, reader, manager, staff);
            community(author, reader, manager, staff, db);
        }
    }

    private void payment(Account author,Account manager,Account staff) {
        assertFalse(get(author,"/payment/config").path("enabled").asBoolean());
        call(author,"GET","/admin/payment/config",null,403);
        call(staff,"GET","/admin/payment/providers",null,403);
        assertTrue(get(manager,"/admin/payment/config").path("adminsCanConfigure").asBoolean());
        var input=Map.of("key","stripe","name","离线测试草稿","currency","CNY","methods",java.util.List.of("card"),
                "enabled",false,"config",Map.of("secretKey","sk_fixture_secret"));
        call(author,"POST","/admin/payment/providers",input,403);
        String id=post(manager,"/admin/payment/providers",input).path("id").asText();
        assertFalse(id.isBlank());
        var config=get(manager,"/admin/payment/providers");
        assertFalse(config.toString().contains("sk_fixture_secret"));
        assertTrue(config.get(0).path("secret_fields").toString().contains("secretKey"));
        assertTrue(config.get(0).path("webhook_url").asText().endsWith("/payment/webhook/"+id));
        call(manager,"PUT","/admin/payment/config",Map.of("enabled",true),200);
        assertFalse(get(author,"/payment/config").path("enabled").asBoolean());
        call(manager,"PUT","/admin/payment/config",Map.of("enabled",false),200);
        call(author,"GET","/payment/orders/"+UUID.randomUUID(),null,404);
        call(manager,"GET","/admin/payment/orders?page=1&page_size=10",null,200);
        call(manager,"DELETE","/admin/payment/providers/"+id,null,200);
    }

    private void support(Account author, Account reader, Account manager, Account staff) {
        var id = post(author, "/support", Map.of("subject","积分","body","请核对用量")).asText();
        String thread = "/support/" + id;
        String queue = "/admin/studio" + thread;
        call(reader, "GET", thread, null, 403);
        call(reader, "POST", thread, Map.of("body","无权回复"), 403);
        call(author, "GET", "/admin/studio/support", null, 403);
        assertTrue(get(staff, "/admin/studio/support").isEmpty());
        call(staff, "GET", queue, null, 403);
        call(manager, "PUT", queue + "/assignment", Map.of("user",staff.id), 200);
        var detail = get(staff, queue);
        assertEquals(1, detail.path("messages").size());
        assertTrue(detail.has("calls") && detail.has("ledger"));
        post(staff, queue, Map.of("body","已核对"));
        assertTrue(get(author, thread).get(1).path("staff").asBoolean());
        assertEquals("ANSWERED", get(author,"/support").get(0).path("status").asText());
        approve(staff, manager, Map.of("action","SUPPORT_COMPENSATE","target",id,"points",12,"reason","使用异常"));
        assertEquals(12, get(author,"/usage/ledger").get(0).path("delta").asInt());
        assertTrue(get(reader,"/usage/ledger").isEmpty());
        post(staff, queue, Map.of("body","处理完毕","close",true));
        assertEquals("CLOSED", get(author,"/support").get(0).path("status").asText());
        call(author,"POST",thread,Map.of("body","已关闭"),409);
        call(staff,"POST",queue,Map.of("body","已关闭"),409);
        assertEquals(3, get(author,thread).size());
    }

    private void community(Account author, Account reader, Account manager, Account staff, JdbcTemplate db) {
        for (String kind : new String[]{"POST","PROMPT","SKILL"}) {
            String id = post(author,"/community", Map.of("kind",kind,"title",kind,"body","初稿")).asText();
            String path = "/community/" + id;
            var update = Map.of("id",id,"kind",kind,"title",kind,"body","第二稿");
            call(reader,"POST","/community",update,403);
            approve(staff, manager, Map.of("action","COMMUNITY_RECOMMEND","target",id,"version",1,"reason","推荐初稿"));
            post(author,"/community",update);
            assertEquals(1, get(reader,"/community?recommended=true").get(0).path("version").asInt());
            assertEquals(2, get(reader,path).get(0).path("version").asInt());
            String plaza = switch (kind) {
                case "SKILL" -> "/skill-plaza/" + db.queryForObject(
                        "select skill_id from community_asset_binding where post_id=? and community_version=2",
                        UUID.class,UUID.fromString(id));
                case "PROMPT" -> "/prompts/community_" + id.replace("-", "");
                default -> null;
            };
            if (plaza != null) {
                get(reader,plaza);
                assertEquals(2, db.queryForObject("select count(*) from community_asset_binding where post_id=? and kind=?",
                        Integer.class, UUID.fromString(id), kind));
            }
            var report = Map.of("version",2,"reason","内容异常");
            post(reader,path + "/report",report);
            call(reader,"POST",path + "/report",report,409);
            var item = get(manager,"/admin/studio/reports").get(0);
            assertEquals(kind,item.path("kind").asText());
            String reportId = item.path("id").asText();
            String decision = "/admin/studio/reports/" + reportId;
            var hide = Map.of("decision","HIDE","note","核实下架");
            call(staff,"POST",decision,hide,409);
            call(manager,"PUT","/admin/studio/community/" + reportId + "/assignment",Map.of("user",staff.id),200);
            post(staff,decision,hide);
            if (plaza != null) call(reader,"GET",plaza,null,404);
            assertTrue(get(reader,path).isEmpty());
            assertTrue(get(reader,"/community?recommended=true").isEmpty());
            call(author,"POST","/community",update,403);
        }
    }

    private void approve(Account requester, Account reviewer, Map<String,?> change) {
        var request = post(requester,"/admin/access/changes",change);
        String path = "/admin/access/approvals/" + request.path("id").asText() + "/decision";
        var approve = Map.of("decision","APPROVE");
        call(requester,"POST",path,approve,403);
        assertEquals("APPROVED",post(reviewer,path,approve).path("status").asText());
        call(reviewer,"POST",path,approve,409);
    }

    private Account register(String name) {
        var result = post(null,"/auth/register",Map.of("email",name+"@example.invalid","password",UUID.randomUUID().toString(),"displayName",name));
        return new Account(UUID.fromString(result.get("userId").asText()),result.get("accessToken").asText());
    }

    private JsonNode get(Account user, String path) {
        return call(user,"GET",path,null,200);
    }

    private JsonNode post(Account user, String path, Object body) {
        return call(user,"POST",path,body,200);
    }

    private JsonNode call(Account user, String method, String path, Object body, int expected) {
        try {
            var request = HttpRequest.newBuilder(URI.create(base+path)).timeout(Duration.ofSeconds(15))
                    .header("Content-Type","application/json");
            if (user != null) request.header("Authorization","Bearer " + user.token);
            request.method(method, body == null ? HttpRequest.BodyPublishers.noBody() :
                    HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
            var response = http.send(request.build(), HttpResponse.BodyHandlers.ofString());
            assertEquals(expected, response.statusCode(), method + " " + path);
            return json.readTree(response.body());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new AssertionError(e);
        } catch (IOException e) {
            throw new AssertionError(e);
        }
    }
}
