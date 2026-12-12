ALTER TABLE subscription_plan
    ADD COLUMN IF NOT EXISTS price_minor INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'CNY';

UPDATE subscription_plan SET price_minor = 0, currency = 'CNY' WHERE plan_key = 'free';
UPDATE subscription_plan SET price_minor = 1999, currency = 'CNY' WHERE plan_key = 'pro';
UPDATE subscription_plan SET price_minor = 4999, currency = 'CNY' WHERE plan_key = 'team';

CREATE TABLE IF NOT EXISTS subscription_order (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES app_user(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES subscription_plan(id),
    provider VARCHAR(40) NOT NULL,
    provider_order_id VARCHAR(180),
    idempotency_key VARCHAR(180) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED')),
    amount_minor INTEGER NOT NULL,
    currency VARCHAR(3) NOT NULL,
    checkout_url VARCHAR(1000),
    paid_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS subscription_order_user_idx ON subscription_order(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS payment_event (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(40) NOT NULL,
    provider_event_id VARCHAR(180) NOT NULL,
    order_id UUID REFERENCES subscription_order(id) ON DELETE SET NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (provider, provider_event_id)
);
