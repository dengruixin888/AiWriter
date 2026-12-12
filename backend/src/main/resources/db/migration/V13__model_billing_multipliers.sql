CREATE TABLE IF NOT EXISTS model_billing_rule (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    model_key VARCHAR(180) NOT NULL UNIQUE,
    display_name VARCHAR(180) NOT NULL,
    billing_tier VARCHAR(20) NOT NULL DEFAULT 'STANDARD'
        CHECK (billing_tier IN ('BASIC', 'STANDARD', 'PREMIUM')),
    multiplier NUMERIC(8, 4) NOT NULL DEFAULT 1.0000
        CHECK (multiplier >= 0.0100 AND multiplier <= 100.0000),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS model_billing_rule_enabled_idx
    ON model_billing_rule(enabled, model_key);

ALTER TABLE subscription_plan
    ADD COLUMN IF NOT EXISTS monthly_quota_points BIGINT NOT NULL DEFAULT 0;

ALTER TABLE llm_usage_record
    ADD COLUMN IF NOT EXISTS model_name VARCHAR(180),
    ADD COLUMN IF NOT EXISTS model_multiplier NUMERIC(8, 4) NOT NULL DEFAULT 1.0000,
    ADD COLUMN IF NOT EXISTS estimated_points BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS charged_points BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS settled_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS llm_usage_billing_user_month_idx
    ON llm_usage_record(user_id, created_at, charged_points);

CREATE INDEX IF NOT EXISTS llm_usage_billing_model_idx
    ON llm_usage_record(model_name, created_at);
