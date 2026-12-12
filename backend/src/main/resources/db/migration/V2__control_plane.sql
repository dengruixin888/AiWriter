CREATE TABLE subscription_plan (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_key VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    custom_model_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    builtin_model_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    monthly_token_limit BIGINT NOT NULL DEFAULT 0,
    max_devices INTEGER NOT NULL DEFAULT 3,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE user_subscription (
    user_id UUID PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES subscription_plan(id),
    status VARCHAR(20) NOT NULL CHECK (status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'CANCELLED', 'EXPIRED')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE device_session (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    device_id VARCHAR(180) NOT NULL,
    device_name VARCHAR(180),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    revoked_at TIMESTAMPTZ,
    UNIQUE (user_id, device_id)
);

CREATE TABLE entitlement_lease (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    device_id VARCHAR(180) NOT NULL,
    capability VARCHAR(80) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX entitlement_lease_lookup_idx ON entitlement_lease(user_id, device_id, capability, expires_at);

CREATE TABLE project_sync_state (
    project_id UUID PRIMARY KEY REFERENCES novel_project(id) ON DELETE CASCADE,
    server_revision BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE project_sync_change (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    file_path VARCHAR(512) NOT NULL,
    operation VARCHAR(20) NOT NULL CHECK (operation IN ('UPSERT', 'DELETE')),
    content TEXT,
    content_hash CHAR(64),
    base_revision BIGINT NOT NULL,
    server_revision BIGINT NOT NULL,
    device_id VARCHAR(180) NOT NULL,
    created_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX project_sync_change_cursor_idx ON project_sync_change(project_id, server_revision);

CREATE TABLE backup_manifest (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id UUID NOT NULL REFERENCES novel_project(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    device_id VARCHAR(180),
    content_hash CHAR(64) NOT NULL,
    file_count INTEGER NOT NULL DEFAULT 0,
    byte_count BIGINT NOT NULL DEFAULT 0,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO subscription_plan(plan_key, name, custom_model_enabled, builtin_model_enabled, monthly_token_limit, max_devices)
VALUES ('free', '免费版', FALSE, TRUE, 100000, 2),
       ('pro', '专业版', TRUE, TRUE, 5000000, 5),
       ('team', '团队版', TRUE, TRUE, 20000000, 20)
ON CONFLICT (plan_key) DO NOTHING;
