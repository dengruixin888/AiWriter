ALTER TABLE subscription_plan
    ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS subscription_plan_enabled_price_idx
    ON subscription_plan(enabled, price_minor, plan_key);
