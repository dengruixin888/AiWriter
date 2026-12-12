CREATE TABLE IF NOT EXISTS agent_run (
    id UUID PRIMARY KEY,
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    session_id UUID REFERENCES conversation_session(id) ON DELETE SET NULL,
    plan_id UUID REFERENCES agent_plan(id) ON DELETE SET NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'RUNNING' CHECK (status IN ('RUNNING','PAUSED','COMPLETED','FAILED','CANCELLED','INTERRUPTED')),
    current_step VARCHAR(64),
    checkpoint JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_by UUID REFERENCES app_user(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_run_project_idx ON agent_run(project_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS agent_run_session_idx ON agent_run(session_id, updated_at DESC);
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS lease_owner VARCHAR(160);
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS lease_expires_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS agent_run_lease_idx ON agent_run(project_id, lease_expires_at);
