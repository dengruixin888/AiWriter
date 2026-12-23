package com.aiwriter.backend;

import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.DockerClientFactory;
import org.junit.jupiter.api.Assumptions;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import com.aiwriter.backend.admin.AdminBootstrapService;
import com.aiwriter.backend.ai.provider.SecretCryptoService;
import com.aiwriter.backend.billing.service.BillingService;
import com.aiwriter.backend.common.AuditService;
import com.aiwriter.backend.project.controller.ProjectController;
import com.aiwriter.backend.project.controller.ProjectExportController;
import com.aiwriter.backend.project.service.JdbcProjectAuthorizationService;
import com.aiwriter.backend.sync.service.SyncService;
import com.aiwriter.backend.vfs.domain.FileCommands;
import com.aiwriter.backend.vfs.service.JdbcNovelFileService;
import com.fasterxml.jackson.databind.ObjectMapper;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.time.OffsetDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertThrows;
import com.aiwriter.backend.common.ApiException;

class DatabaseMigrationIntegrationTest {
    @org.junit.jupiter.api.io.TempDir
    java.nio.file.Path studioDir;

    @Test
    void allMigrationsApplyToCleanPostgres() {
        String local = System.getenv("AIWRITER_TEST_DB_URL");
        if (local != null && local.startsWith("jdbc:postgresql://127.0.0.1:")) {
            verifyMigrations(local, "aiwriter", System.getenv("AIWRITER_TEST_DB_PASSWORD"));
            return;
        }
        Assumptions.assumeTrue(DockerClientFactory.instance().isDockerAvailable());
        try (var postgres = new PostgreSQLContainer<>("postgres:16-alpine")) {
            postgres.start();
            verifyMigrations(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        }
    }

    private void verifyMigrations(String url, String username, String password) {
        Flyway flyway = Flyway.configure()
                .dataSource(url, username, password)
                .locations("classpath:db/migration")
                .load();
        JdbcTemplate jdbc = new JdbcTemplate(flyway.getConfiguration().getDataSource());
        assertEquals(0, jdbc.queryForObject("select count(*) from pg_tables where schemaname=current_schema()", Integer.class),
                "Requires a disposable empty database");
        var result = flyway.migrate();
        assertTrue(result.migrationsExecuted >= 40);
        assertEquals("45", flyway.info().current().getVersion().getVersion());
        assertEquals(4, jdbc.queryForObject("select count(*) from information_schema.columns where table_schema = current_schema() and table_name = 'ai_task' and column_name in ('worker_owner','worker_lease_expires_at','attempt_count','available_at')", Integer.class));
        String taskTypeConstraint = jdbc.queryForObject("select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'ai_task'::regclass and conname = 'ai_task_task_type_check'", String.class);
        assertTrue(taskTypeConstraint.contains("WORLD_REINDEX"));
        assertTrue(taskTypeConstraint.contains("MEMORY_CONSISTENCY"));
        verifyServicesInSchema(jdbc, "public");
        verifyLegacyUpgrade(url, username, password);
        new StudioHttpChecks().verify(url, username, password, studioDir);
    }

    private void verifyLegacyUpgrade(String url, String username, String password) {
        String schema = "legacy";
        var legacy = Flyway.configure().dataSource(url, username, password).schemas(schema).target("26").load();
        legacy.migrate();
        var jdbc = new JdbcTemplate(legacy.getConfiguration().getDataSource());
        UUID user = UUID.randomUUID(), workspace = UUID.randomUUID(), project = UUID.randomUUID();
        jdbc.update("insert into legacy.app_user(id,email,password_hash,display_name) values (?, 'old@example.invalid','unused','Legacy')", user);
        jdbc.update("insert into legacy.workspace(id,name,created_by) values (?,'Fixture',?)", workspace, user);
        jdbc.update("insert into legacy.novel_project(id,workspace_id,title,created_by) values (?,?,'Fixture',?)", project, workspace, user);
        jdbc.update("""
                insert into legacy.subscription_order(id,user_id,plan_id,provider,idempotency_key,status,amount_minor,currency)
                select gen_random_uuid(),?,id,'fixture','old-order','PAID',100,'CNY' from legacy.subscription_plan where plan_key='pro'
                """, user);
        jdbc.update("""
                insert into legacy.project_sync_change(id,project_id,file_path,operation,content,base_revision,server_revision,device_id,created_by)
                values (gen_random_uuid(),?,'old/nested/file.md','UPSERT','legacy text',0,1,'fixture',?)
                """, project, user);
        jdbc.update("insert into legacy.project_sync_state(project_id,server_revision) values (?,1)", project);
        var upgraded = Flyway.configure().dataSource(url, username, password).schemas(schema).load();
        upgraded.migrate();
        assertEquals("legacy text", jdbc.queryForObject("select content from legacy.novel_file_node where path='old/nested/file.md'", String.class));
        assertEquals(2, jdbc.queryForObject("select count(*) from legacy.novel_file_node where node_type='DIRECTORY'", Integer.class));
        assertEquals(1, jdbc.queryForObject("select count(*) from legacy_pre_v27.subscription_order where idempotency_key='old-order'", Integer.class));
        assertEquals(0, upgraded.migrate().migrationsExecuted);
        verifyServicesInSchema(jdbc, schema);
        assertEquals(1, jdbc.queryForObject("select count(*) from legacy_pre_v27.subscription_order where idempotency_key='old-order' and status='PAID' and amount_minor=100", Integer.class));
        assertEquals("legacy text", jdbc.queryForObject("select content from legacy.novel_file_node where project_id=? and path='old/nested/file.md'", String.class, project));
    }

    private void verifyServicesInSchema(JdbcTemplate jdbc, String schema) {
        var tx = new TransactionTemplate(new DataSourceTransactionManager(jdbc.getDataSource()));
        tx.executeWithoutResult(status -> {
            jdbc.queryForObject("select set_config('search_path', ?, true)", String.class, schema);
            assertEquals(schema, jdbc.queryForObject("select current_schema()", String.class));
            exerciseServices(jdbc);
        });
        assertEquals(1, jdbc.queryForObject(
                "select count(*) from " + schema + ".subscription_order where idempotency_key='same-key' and status='PAID'",
                Integer.class));
        System.out.println("Verified " + schema + " schema: billing, callback retries, admin bootstrap, sync, export and backups");
    }

    private static String signature(String body) {
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec("fixture".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return "sha256=" + HexFormat.of().formatHex(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new AssertionError(e);
        }
    }

    private void exerciseServices(JdbcTemplate jdbc) {
        var mapper = new ObjectMapper();
        var audit = new AuditService(jdbc, mapper);
        var user = UUID.randomUUID();
        jdbc.update("insert into app_user(id,email,password_hash,display_name) values (?, 'author@example.invalid','unused','Fixture')", user);
        var bootstrap = new AdminBootstrapService(jdbc, "author@example.invalid");
        bootstrap.bootstrap();
        assertEquals("USER", jdbc.queryForObject("select role from app_user where id=?", String.class, user));
        jdbc.update("update app_user set email_verified_at=now() where id=?", user);
        bootstrap.bootstrap();
        assertEquals("ADMIN", jdbc.queryForObject("select role from app_user where id=?", String.class, user));
        jdbc.update("insert into app_user(id,email,password_hash,display_name,email_verified_at) values (?, 'second@example.invalid','unused','Second',now())", UUID.randomUUID());
        new AdminBootstrapService(jdbc, "second@example.invalid").bootstrap();
        assertEquals("USER", jdbc.queryForObject("select role from app_user where email='second@example.invalid'", String.class));
        var billing = new BillingService(jdbc, mapper, audit, "fixture", "test-token", true, "https://example.invalid/checkout");
        jdbc.update("update subscription_plan set price_minor=100 where plan_key='svip'");
        var order = billing.createOrder(user, "svip", "wechat", "same-key");
        assertEquals(order.get("order_id"), billing.createOrder(user, "svip", "wechat", "same-key").get("order_id"));
        UUID orderId = (UUID) order.get("order_id");
        var event = Map.<String, Object>of("eventId", "paid-1", "orderId", orderId.toString(), "status", "PAID");
        String rawBody = mapper.valueToTree(event).toString();
        assertThrows(ApiException.class, () -> billing.processWebhook("wechat", rawBody, null, event));
        assertEquals("PENDING", billing.getOrder(user, orderId).get("status"));
        assertEquals("processed", billing.processWebhook("wechat", rawBody, signature(rawBody), event).get("status"));
        assertEquals("PAID", billing.getOrder(user, orderId).get("status"));
        String expirySql = "select expires_at from user_subscription where user_id=?";
        var expiry = jdbc.queryForObject(expirySql, OffsetDateTime.class, user);
        assertTrue(expiry != null && expiry.isAfter(OffsetDateTime.now()));
        assertEquals("already_processed", billing.processWebhook("wechat", rawBody, signature(rawBody), event).get("status"));
        assertEquals(expiry, jdbc.queryForObject(expirySql, OffsetDateTime.class, user));
        assertEquals(1, jdbc.queryForObject("select count(*) from payment_event where order_id=?", Integer.class, orderId));
        var payload = Map.<String, Object>of("data", Map.of("order", Map.of("out_trade_no", "test-1", "status", 2,
                "remark", "author@example.invalid", "total_amount", "1.00", "month", 1)));
        assertEquals("ok", billing.processAfdianWebhook(payload, "test-token").get("em"));
        var extended = jdbc.queryForObject(expirySql, OffsetDateTime.class, user);
        assertTrue(extended != null && extended.isAfter(expiry));
        assertEquals("already_processed", billing.processAfdianWebhook(payload, "test-token").get("em"));
        assertEquals(extended, jdbc.queryForObject(expirySql, OffsetDateTime.class, user));
        assertEquals(2, jdbc.queryForObject("select count(*) from payment_event", Integer.class));
        var auth = new JdbcProjectAuthorizationService(jdbc);
        var files = new JdbcNovelFileService(jdbc, mapper, auth, audit);
        var projects = new ProjectController(jdbc, auth, audit, files, mapper);
        var project = (UUID) projects.create(user, new ProjectController.CreateProjectRequest("Fixture",null,null,Map.of(),null)).get("id");
        var sync = new SyncService(jdbc, mapper, auth, audit, new SecretCryptoService("fixture"), files);
        long start = sync.pull(user, project, 0).serverRevision();
        String path = "draft/one.md";
        var change = new SyncService.PushRequest("device", List.of(new SyncService.PushChange(path,"UPSERT","fixture",start,"one"),
                new SyncService.PushChange("draft/two.md","UPSERT","second",start,"two")));
        assertEquals(2, sync.push(user, project, change).accepted().size());
        assertEquals(start + 2, sync.push(user, project, change).serverRevision());
        assertEquals(2, sync.pull(user, project, start).changes().size());
        assertEquals("fixture", files.readFiles(user, project, List.of(path)).getFirst().content());
        assertEquals(2, files.getTree(user, project, "").stream().filter(f -> f.path().equals("draft")).findFirst().orElseThrow().children().size());
        files.createOrOverwrite(user, project, new FileCommands.WriteCommand(path,"changed",1L));
        assertEquals("changed", sync.pull(user, project, start+2).changes().getFirst().content());
        var export = new ProjectExportController(jdbc, auth, files);
        assertTrue(export.exportText(user,project).getBody().contains("changed"));
        var delete = new SyncService.PushChange(path, "DELETE", null, start+3, "three");
        assertEquals(1, sync.push(user, project, new SyncService.PushRequest("device", List.of(delete))).accepted().size());
        assertTrue(!export.exportText(user,project).getBody().contains(path));
        assertEquals(1, sync.push(user, project, new SyncService.PushRequest("device", List.of(
                new SyncService.PushChange(path, "UPSERT", "old", start, "stale")))).conflicts().size());
        sync.backup(user, project, new SyncService.BackupRequest("device", List.of(new SyncService.BackupFile(path,"fixture",1))));
        assertTrue(sync.latestBackup(user,project).payload().contains("fixture"));
        var duplicate = new SyncService.BackupFile("draft/one.md", "other", 2);
        assertThrows(ApiException.class, () -> sync.backup(user, project,
                new SyncService.BackupRequest("device", List.of(duplicate, duplicate))));
        assertThrows(ApiException.class, () -> sync.backup(user, project,
                new SyncService.BackupRequest("device", List.of())));
        assertTrue(sync.latestBackup(user,project).payload().contains("fixture"));
        files.createOrOverwrite(user, project, new FileCommands.WriteCommand("draft_%/one.md","literal",null));
        files.createOrOverwrite(user, project, new FileCommands.WriteCommand("draftAB/two.md","unrelated",null));
        var subtree = files.getTree(user, project, "draft_%");
        assertEquals(1, subtree.size());
        assertEquals("draft_%/one.md", subtree.getFirst().path());
    }
}
