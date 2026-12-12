ALTER TABLE ai_trace_event ADD COLUMN IF NOT EXISTS run_id UUID;
ALTER TABLE ai_usage_event ADD COLUMN IF NOT EXISTS run_id UUID;
ALTER TABLE ai_eval_event ADD COLUMN IF NOT EXISTS run_id UUID;
CREATE INDEX IF NOT EXISTS ai_trace_run_idx ON ai_trace_event(project_id, run_id, created_at);
CREATE INDEX IF NOT EXISTS ai_usage_run_idx ON ai_usage_event(project_id, run_id, created_at);
CREATE INDEX IF NOT EXISTS ai_eval_run_idx ON ai_eval_event(project_id, run_id, created_at);
