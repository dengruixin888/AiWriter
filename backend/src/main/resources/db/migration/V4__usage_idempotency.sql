ALTER TABLE llm_usage_record ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES app_user(id) ON DELETE SET NULL;
ALTER TABLE llm_usage_record ADD COLUMN IF NOT EXISTS request_id UUID;
ALTER TABLE llm_usage_record ADD COLUMN IF NOT EXISTS endpoint VARCHAR(40) NOT NULL DEFAULT 'builtin_proxy';
CREATE UNIQUE INDEX IF NOT EXISTS llm_usage_request_idx ON llm_usage_record(request_id) WHERE request_id IS NOT NULL;

ALTER TABLE project_sync_change ADD COLUMN IF NOT EXISTS client_change_id VARCHAR(180);
CREATE UNIQUE INDEX IF NOT EXISTS project_sync_idempotency_idx ON project_sync_change(project_id, device_id, client_change_id) WHERE client_change_id IS NOT NULL;
