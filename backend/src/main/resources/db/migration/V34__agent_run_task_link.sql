ALTER TABLE agent_run ADD COLUMN IF NOT EXISTS task_id UUID REFERENCES ai_task(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS agent_run_task_idx ON agent_run(task_id);
