ALTER TABLE llm_usage_record
    ALTER COLUMN input_tokens TYPE BIGINT,
    ALTER COLUMN output_tokens TYPE BIGINT;

ALTER TABLE llm_usage_record
    ADD COLUMN IF NOT EXISTS billing_version VARCHAR(24) NOT NULL DEFAULT 'LEGACY',
    ADD COLUMN IF NOT EXISTS usage_source VARCHAR(20) NOT NULL DEFAULT 'ESTIMATED',
    ADD COLUMN IF NOT EXISTS quota_period DATE,
    ADD COLUMN IF NOT EXISTS reserved_points BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS released_points BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS monthly_charged_points BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS topup_charged_points BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS quota_source VARCHAR(20) NOT NULL DEFAULT 'SUBSCRIPTION',
    ADD COLUMN IF NOT EXISTS request_state VARCHAR(20) NOT NULL DEFAULT 'SETTLED',
    ADD COLUMN IF NOT EXISTS error_code VARCHAR(100);

ALTER TABLE subscription_plan
    ADD COLUMN IF NOT EXISTS monthly_points_effective_from DATE;

UPDATE subscription_plan
   SET monthly_points_effective_from = (date_trunc('month', now() at time zone 'Asia/Shanghai') + interval '1 month')::date
 WHERE monthly_quota_points > 0 AND monthly_points_effective_from IS NULL;

CREATE INDEX IF NOT EXISTS llm_usage_quota_period_idx
    ON llm_usage_record(user_id, quota_period, request_state);

CREATE TABLE IF NOT EXISTS billing_topup_product (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_key VARCHAR(80) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    points BIGINT NOT NULL CHECK (points > 0),
    price_minor INTEGER NOT NULL CHECK (price_minor >= 0),
    currency VARCHAR(3) NOT NULL DEFAULT 'CNY',
    validity_days INTEGER NOT NULL DEFAULT 365 CHECK (validity_days > 0),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS billing_topup_order (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES billing_topup_product(id),
    provider VARCHAR(40) NOT NULL DEFAULT 'external',
    provider_order_id VARCHAR(180),
    idempotency_key VARCHAR(180) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED')),
    points BIGINT NOT NULL CHECK (points > 0),
    amount_minor INTEGER NOT NULL CHECK (amount_minor >= 0),
    currency VARCHAR(3) NOT NULL,
    checkout_url VARCHAR(1000),
    paid_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS billing_topup_order_user_idx ON billing_topup_order(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS billing_topup_payment_event (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(40) NOT NULL,
    provider_event_id VARCHAR(180) NOT NULL,
    order_id UUID NOT NULL REFERENCES billing_topup_order(id) ON DELETE CASCADE,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_event_id)
);

CREATE TABLE IF NOT EXISTS billing_point_grant (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    source VARCHAR(20) NOT NULL CHECK (source IN ('TOPUP', 'MANUAL')),
    topup_order_id UUID REFERENCES billing_topup_order(id) ON DELETE SET NULL,
    total_points BIGINT NOT NULL CHECK (total_points > 0),
    remaining_points BIGINT NOT NULL CHECK (remaining_points >= 0),
    reserved_points BIGINT NOT NULL DEFAULT 0 CHECK (reserved_points >= 0),
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (remaining_points + reserved_points <= total_points)
);
CREATE INDEX IF NOT EXISTS billing_point_grant_available_idx
    ON billing_point_grant(user_id, expires_at, remaining_points, reserved_points);

CREATE TABLE IF NOT EXISTS billing_point_ledger (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    request_id UUID,
    grant_id UUID REFERENCES billing_point_grant(id) ON DELETE SET NULL,
    action VARCHAR(24) NOT NULL CHECK (action IN ('RESERVE', 'SETTLE', 'RELEASE', 'REFUND', 'EXPIRE', 'MANUAL_ADJUST')),
    points BIGINT NOT NULL CHECK (points >= 0),
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS billing_point_ledger_user_idx ON billing_point_ledger(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS billing_point_ledger_request_idx ON billing_point_ledger(request_id);

CREATE TABLE IF NOT EXISTS billing_point_debt (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    request_id UUID NOT NULL UNIQUE,
    points BIGINT NOT NULL CHECK (points > 0),
    remaining_points BIGINT NOT NULL CHECK (remaining_points >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    settled_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS billing_point_debt_user_idx ON billing_point_debt(user_id, created_at) WHERE remaining_points > 0;

INSERT INTO billing_topup_product(product_key, name, points, price_minor, currency, validity_days)
VALUES ('starter', '创作点 100', 100, 1200, 'CNY', 365),
       ('standard', '创作点 500', 500, 5500, 'CNY', 365),
       ('large', '创作点 1000', 1000, 9900, 'CNY', 365)
ON CONFLICT (product_key) DO NOTHING;

UPDATE subscription_plan SET monthly_quota_points = 50, price_minor = 0 WHERE plan_key = 'free' AND monthly_quota_points = 0;
UPDATE subscription_plan SET monthly_quota_points = 1200, price_minor = 7900 WHERE plan_key = 'pro' AND monthly_quota_points = 0;
UPDATE subscription_plan SET monthly_quota_points = 6000, price_minor = 29900 WHERE plan_key = 'team' AND monthly_quota_points = 0;

UPDATE subscription_plan
   SET monthly_points_effective_from = (date_trunc('month', now() at time zone 'Asia/Shanghai') + interval '1 month')::date
 WHERE monthly_quota_points > 0 AND monthly_points_effective_from IS NULL;
