ALTER TABLE ai_task
    DROP CONSTRAINT IF EXISTS ai_task_task_type_check;

ALTER TABLE ai_task
    ADD CONSTRAINT ai_task_task_type_check
        CHECK (task_type IN ('CHAT', 'AGENT', 'WORLD_REINDEX', 'MEMORY_CONSISTENCY'));

ALTER TABLE ai_task
    ADD COLUMN IF NOT EXISTS worker_owner VARCHAR(160),
    ADD COLUMN IF NOT EXISTS worker_lease_expires_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
    ADD COLUMN IF NOT EXISTS available_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS ai_task_queue_idx
    ON ai_task(status, available_at, created_at)
    WHERE task_type IN ('WORLD_REINDEX', 'MEMORY_CONSISTENCY');

CREATE INDEX IF NOT EXISTS ai_task_active_owner_idx
    ON ai_task(project_id, created_by, status, task_type, created_at DESC);
