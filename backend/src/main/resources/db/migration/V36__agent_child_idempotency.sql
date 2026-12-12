ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS orchestration_key VARCHAR(120);
ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS orchestration_request_hash VARCHAR(64);
CREATE UNIQUE INDEX IF NOT EXISTS agent_run_child_key_idx ON agent_run(parent_run_id, orchestration_key) WHERE parent_run_id IS NOT NULL AND orchestration_key IS NOT NULL;
