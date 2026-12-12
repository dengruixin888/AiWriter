ALTER TABLE ai_usage_event
    ADD COLUMN IF NOT EXISTS cost_status VARCHAR(16) NOT NULL DEFAULT 'UNPRICED'
        CHECK (cost_status IN ('ACTUAL', 'ESTIMATED', 'UNPRICED'));

CREATE TABLE IF NOT EXISTS ai_eval_event (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL,
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    user_id UUID REFERENCES app_user(id) ON DELETE SET NULL,
    metric VARCHAR(48) NOT NULL CHECK (metric IN ('USER_ACCEPTED', 'USER_REJECTED', 'USER_EDITED', 'CITATION_CORRECT', 'CONSISTENCY_PASS', 'TASK_COMPLETED')),
    score NUMERIC(5, 4) NOT NULL CHECK (score >= 0 AND score <= 1),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (request_id, metric)
);
CREATE INDEX IF NOT EXISTS ai_eval_project_idx ON ai_eval_event(project_id, created_at DESC, metric);
