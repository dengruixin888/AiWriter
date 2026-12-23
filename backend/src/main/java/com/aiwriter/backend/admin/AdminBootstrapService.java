package com.aiwriter.backend.admin;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class AdminBootstrapService {
    private final JdbcTemplate jdbc;
    private final String email;

    public AdminBootstrapService(JdbcTemplate jdbc, @Value("${aiwriter.admin.bootstrap-email:}") String email) {
        this.jdbc = jdbc;
        this.email = email == null ? "" : email.trim().toLowerCase(java.util.Locale.ROOT);
    }

    @Transactional
    @EventListener(ApplicationReadyEvent.class)
    public void bootstrap() {
        if (email.isBlank()) return;
        jdbc.execute("select pg_advisory_xact_lock(hashtext('aiwriter-admin-bootstrap'))");
        jdbc.update("""
                update app_user set role = 'ADMIN'
                 where email = ? and email_verified_at is not null
                   and not exists (select 1 from app_user where role = 'ADMIN')
                """, email);
    }
}
