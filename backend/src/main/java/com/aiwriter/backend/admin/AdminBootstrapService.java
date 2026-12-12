package com.aiwriter.backend.admin;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class AdminBootstrapService {
    private final JdbcTemplate jdbc; private final String email;
    public AdminBootstrapService(JdbcTemplate jdbc, @Value("${aiwriter.admin.bootstrap-email:}") String email) { this.jdbc = jdbc; this.email = email == null ? "" : email.trim().toLowerCase(java.util.Locale.ROOT); }
    @EventListener(ApplicationReadyEvent.class)
    public void bootstrap() { if (!email.isBlank()) jdbc.update("update app_user set role = 'ADMIN', email_verified_at = coalesce(email_verified_at, now()) where email = ?", email); }
}
