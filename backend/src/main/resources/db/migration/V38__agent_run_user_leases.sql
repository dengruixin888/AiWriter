ALTER TABLE agent_run
    ADD COLUMN IF NOT EXISTS lease_user_id UUID REFERENCES app_user(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS agent_run_active_user_lease_idx
    ON agent_run(project_id, lease_user_id, lease_expires_at)
    WHERE status = 'RUNNING';
