CREATE TABLE IF NOT EXISTS project_memory_item (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    kind VARCHAR(32) NOT NULL CHECK (kind IN ('PREFERENCE', 'CHARACTER', 'RELATIONSHIP', 'LOCATION', 'FACTION', 'RULE', 'TIMELINE', 'ITEM', 'PLOT', 'STYLE', 'OTHER')),
    subject VARCHAR(240),
    predicate VARCHAR(240),
    object_value VARCHAR(2000),
    content TEXT NOT NULL,
    confidence NUMERIC(5, 4) NOT NULL DEFAULT 0.5000 CHECK (confidence >= 0 AND confidence <= 1),
    status VARCHAR(16) NOT NULL DEFAULT 'PROPOSED' CHECK (status IN ('PROPOSED', 'CONFIRMED', 'REJECTED', 'STALE')),
    source_path VARCHAR(512),
    source_revision BIGINT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by UUID REFERENCES app_user(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS project_memory_lookup_idx
    ON project_memory_item(project_id, status, kind, updated_at DESC);
CREATE INDEX IF NOT EXISTS project_memory_text_idx
    ON project_memory_item USING gin(to_tsvector('simple', coalesce(subject, '') || ' ' || coalesce(predicate, '') || ' ' || coalesce(object_value, '') || ' ' || content));

CREATE TABLE IF NOT EXISTS world_document (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    file_id UUID REFERENCES novel_file_node(id) ON DELETE SET NULL,
    path VARCHAR(512) NOT NULL,
    revision BIGINT NOT NULL DEFAULT 1,
    title VARCHAR(500),
    content_hash CHAR(64) NOT NULL,
    content TEXT NOT NULL,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    indexed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, path, revision)
);
CREATE INDEX IF NOT EXISTS world_document_project_idx ON world_document(project_id, indexed_at DESC);

CREATE TABLE IF NOT EXISTS world_chunk (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES world_document(id) ON DELETE CASCADE,
    chunk_index INTEGER NOT NULL,
    heading VARCHAR(500),
    content TEXT NOT NULL,
    token_count INTEGER NOT NULL DEFAULT 0,
    embedding JSONB,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    UNIQUE (document_id, chunk_index)
);
CREATE INDEX IF NOT EXISTS world_chunk_text_idx
    ON world_chunk USING gin(to_tsvector('simple', coalesce(heading, '') || ' ' || content));

CREATE TABLE IF NOT EXISTS agent_plan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    session_id UUID REFERENCES conversation_session(id) ON DELETE SET NULL,
    task_id UUID REFERENCES ai_task(id) ON DELETE SET NULL,
    intent VARCHAR(64) NOT NULL,
    goal TEXT NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'READY', 'RUNNING', 'PAUSED', 'COMPLETED', 'FAILED', 'CANCELLED')),
    plan JSONB NOT NULL DEFAULT '{}'::jsonb,
    current_step INTEGER NOT NULL DEFAULT 0,
    max_steps INTEGER NOT NULL DEFAULT 12,
    token_budget INTEGER NOT NULL DEFAULT 0,
    cost_budget NUMERIC(18, 8) NOT NULL DEFAULT 0,
    requires_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
    created_by UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_plan_project_idx ON agent_plan(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS agent_plan_step (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES agent_plan(id) ON DELETE CASCADE,
    step_index INTEGER NOT NULL,
    title VARCHAR(240) NOT NULL,
    action VARCHAR(64) NOT NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'RUNNING', 'WAITING_CONFIRMATION', 'COMPLETED', 'FAILED', 'SKIPPED')),
    input JSONB NOT NULL DEFAULT '{}'::jsonb,
    output JSONB NOT NULL DEFAULT '{}'::jsonb,
    requires_confirmation BOOLEAN NOT NULL DEFAULT FALSE,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    UNIQUE (plan_id, step_index)
);
CREATE INDEX IF NOT EXISTS agent_plan_step_status_idx ON agent_plan_step(plan_id, step_index);

CREATE TABLE IF NOT EXISTS ai_trace_event (
    id BIGSERIAL PRIMARY KEY,
    request_id UUID NOT NULL,
    task_id UUID REFERENCES ai_task(id) ON DELETE SET NULL,
    project_id UUID REFERENCES novel_project(id) ON DELETE CASCADE,
    user_id UUID REFERENCES app_user(id) ON DELETE SET NULL,
    event_type VARCHAR(64) NOT NULL,
    duration_ms BIGINT,
    data JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_trace_request_idx ON ai_trace_event(request_id, created_at);
CREATE INDEX IF NOT EXISTS ai_trace_project_idx ON ai_trace_event(project_id, created_at DESC);

CREATE TABLE IF NOT EXISTS ai_usage_event (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL,
    task_id UUID REFERENCES ai_task(id) ON DELETE SET NULL,
    project_id UUID REFERENCES novel_project(id) ON DELETE CASCADE,
    user_id UUID REFERENCES app_user(id) ON DELETE SET NULL,
    provider VARCHAR(120),
    model VARCHAR(180),
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    latency_ms BIGINT NOT NULL DEFAULT 0,
    estimated_cost NUMERIC(18, 8) NOT NULL DEFAULT 0,
    status VARCHAR(24) NOT NULL DEFAULT 'COMPLETED',
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (request_id)
);
CREATE INDEX IF NOT EXISTS ai_usage_project_idx ON ai_usage_event(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ai_usage_user_idx ON ai_usage_event(user_id, created_at DESC);
