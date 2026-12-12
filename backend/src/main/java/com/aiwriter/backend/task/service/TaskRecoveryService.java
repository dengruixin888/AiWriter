package com.aiwriter.backend.task.service;

import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
public class TaskRecoveryService {
    private final JdbcTemplate jdbc;

    public TaskRecoveryService(JdbcTemplate jdbc) { this.jdbc = jdbc; }

    @EventListener(ApplicationReadyEvent.class)
    public void markInterrupted() {
        jdbc.update("update ai_task set status = 'INTERRUPTED', error_code = 'SERVICE_RESTARTED', worker_owner = null, worker_lease_expires_at = null, updated_at = now() where task_type in ('CHAT','AGENT') and status in ('QUEUED', 'RUNNING')");
        jdbc.update("update agent_run set status = 'INTERRUPTED', lease_owner = null, lease_user_id = null, lease_expires_at = null, updated_at = now() where task_id in (select id from ai_task where status = 'INTERRUPTED' and error_code = 'SERVICE_RESTARTED') and status in ('RUNNING', 'PAUSED')");
    }
}
