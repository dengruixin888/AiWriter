CREATE TABLE admin_role (
    id UUID PRIMARY KEY,
    role_key VARCHAR(64) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_by UUID NOT NULL REFERENCES app_user(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE admin_role_permission (
    role_id UUID NOT NULL REFERENCES admin_role(id) ON DELETE CASCADE,
    permission_key VARCHAR(100) NOT NULL,
    scope_key VARCHAR(64) NOT NULL DEFAULT '*',
    PRIMARY KEY (role_id, permission_key, scope_key)
);
CREATE INDEX admin_role_permission_lookup_idx
    ON admin_role_permission(permission_key, scope_key, role_id);

CREATE TABLE admin_role_metric (
    role_id UUID NOT NULL REFERENCES admin_role(id) ON DELETE CASCADE,
    metric_key VARCHAR(64) NOT NULL,
    scope_key VARCHAR(64) NOT NULL DEFAULT '*',
    PRIMARY KEY (role_id, metric_key, scope_key)
);

CREATE TABLE admin_role_member (
    user_id UUID PRIMARY KEY REFERENCES app_user(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES admin_role(id),
    assigned_by UUID NOT NULL REFERENCES app_user(id),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX admin_role_member_role_idx ON admin_role_member(role_id, assigned_at);

CREATE TABLE admin_approval_request (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    action_type VARCHAR(40) NOT NULL,
    target_id UUID NOT NULL,
    requested_by UUID NOT NULL REFERENCES app_user(id),
    payload JSONB NOT NULL,
    reason VARCHAR(500) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
    reviewed_by UUID REFERENCES app_user(id),
    review_note VARCHAR(500),
    reviewed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (reviewed_by IS NULL OR reviewed_by <> requested_by)
);
CREATE INDEX admin_approval_request_queue_idx
    ON admin_approval_request(status, created_at DESC);
CREATE UNIQUE INDEX admin_approval_request_pending_target_idx
    ON admin_approval_request(action_type, target_id) WHERE status = 'PENDING';

CREATE TABLE admin_task_assignment (
    task_id UUID PRIMARY KEY REFERENCES ai_task(id) ON DELETE CASCADE,
    assignee_user_id UUID NOT NULL REFERENCES app_user(id),
    assigned_by UUID NOT NULL REFERENCES app_user(id),
    scope_key VARCHAR(64) NOT NULL DEFAULT 'ai_service',
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX admin_task_assignment_assignee_idx
    ON admin_task_assignment(assignee_user_id, assigned_at DESC);
