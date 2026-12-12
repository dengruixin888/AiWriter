package com.aiwriter.backend;

import org.flywaydb.core.Flyway;
import org.springframework.jdbc.core.JdbcTemplate;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@Testcontainers(disabledWithoutDocker = true)
class DatabaseMigrationIntegrationTest {
    @Container
    static final PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine")
            .withDatabaseName("aiwriter_test")
            .withUsername("aiwriter")
            .withPassword("aiwriter_test_password");

    @Test
    void allMigrationsApplyToCleanPostgres() {
        Flyway flyway = Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration")
                .load();
        var result = flyway.migrate();
        assertTrue(result.migrationsExecuted >= 40);
        assertEquals("40", flyway.info().current().getVersion().getVersion());
        JdbcTemplate jdbc = new JdbcTemplate(flyway.getConfiguration().getDataSource());
        assertEquals(4, jdbc.queryForObject("select count(*) from information_schema.columns where table_schema = current_schema() and table_name = 'ai_task' and column_name in ('worker_owner','worker_lease_expires_at','attempt_count','available_at')", Integer.class));
        String taskTypeConstraint = jdbc.queryForObject("select pg_get_constraintdef(oid) from pg_constraint where conrelid = 'ai_task'::regclass and conname = 'ai_task_task_type_check'", String.class);
        assertTrue(taskTypeConstraint.contains("WORLD_REINDEX"));
        assertTrue(taskTypeConstraint.contains("MEMORY_CONSISTENCY"));
    }
}
