ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS parent_run_id UUID REFERENCES agent_run(id) ON DELETE SET NULL;
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS role VARCHAR(64);
CREATE INDEX IF NOT EXISTS agent_run_parent_idx ON agent_run(parent_run_id, updated_at DESC);
