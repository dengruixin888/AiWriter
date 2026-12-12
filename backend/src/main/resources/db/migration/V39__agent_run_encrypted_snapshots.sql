CREATE TABLE IF NOT EXISTS agent_run_snapshot (
    run_id UUID PRIMARY KEY REFERENCES agent_run(id) ON DELETE CASCADE,
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    owner_user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    revision BIGINT NOT NULL CHECK (revision > 0),
    ciphertext TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (length(ciphertext) <= 2_100_000)
);

CREATE INDEX IF NOT EXISTS agent_run_snapshot_project_idx
    ON agent_run_snapshot(project_id, updated_at DESC);
