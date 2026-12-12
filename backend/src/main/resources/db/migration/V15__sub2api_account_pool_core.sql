CREATE TABLE IF NOT EXISTS proxies (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    protocol VARCHAR(20) NOT NULL DEFAULT 'http',
    host VARCHAR(255) NOT NULL,
    port INTEGER NOT NULL,
    username VARCHAR(100),
    password_ciphertext TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    expires_at TIMESTAMPTZ,
    fallback_mode VARCHAR(20) NOT NULL DEFAULT 'none',
    backup_proxy_id BIGINT REFERENCES proxies(id) ON DELETE SET NULL,
    expiry_warn_days INTEGER NOT NULL DEFAULT 7,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS groups (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    platform VARCHAR(50) NOT NULL DEFAULT 'openai',
    rate_multiplier NUMERIC(10,4) NOT NULL DEFAULT 1.0,
    is_exclusive BOOLEAN NOT NULL DEFAULT FALSE,
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS accounts (
    id BIGSERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    notes TEXT,
    platform VARCHAR(50) NOT NULL,
    type VARCHAR(30) NOT NULL,
    credentials_ciphertext TEXT NOT NULL DEFAULT '',
    extra JSONB NOT NULL DEFAULT '{}'::jsonb,
    proxy_id BIGINT REFERENCES proxies(id) ON DELETE SET NULL,
    concurrency INTEGER NOT NULL DEFAULT 3,
    load_factor INTEGER,
    priority INTEGER NOT NULL DEFAULT 50,
    rate_multiplier NUMERIC(10,4) NOT NULL DEFAULT 1.0,
    status VARCHAR(30) NOT NULL DEFAULT 'active',
    error_message TEXT,
    last_used_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    auto_pause_on_expired BOOLEAN NOT NULL DEFAULT TRUE,
    schedulable BOOLEAN NOT NULL DEFAULT TRUE,
    rate_limited_at TIMESTAMPTZ,
    rate_limit_reset_at TIMESTAMPTZ,
    overload_until TIMESTAMPTZ,
    temp_unschedulable_until TIMESTAMPTZ,
    temp_unschedulable_reason TEXT,
    session_window_start TIMESTAMPTZ,
    session_window_end TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS account_groups (
    account_id BIGINT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    group_id BIGINT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
    priority INTEGER NOT NULL DEFAULT 50,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (account_id, group_id)
);

CREATE INDEX IF NOT EXISTS idx_accounts_pool_status ON accounts(status, schedulable) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_accounts_pool_platform ON accounts(platform, type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_accounts_pool_proxy ON accounts(proxy_id) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_accounts_pool_extra ON accounts USING GIN(extra);
CREATE INDEX IF NOT EXISTS idx_account_groups_group ON account_groups(group_id, priority);

CREATE OR REPLACE FUNCTION aiwriter_touch_account_pool_updated_at()
RETURNS TRIGGER AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$ LANGUAGE plpgsql;
DROP TRIGGER IF EXISTS accounts_pool_updated_at_trigger ON accounts;
CREATE TRIGGER accounts_pool_updated_at_trigger BEFORE UPDATE ON accounts FOR EACH ROW EXECUTE FUNCTION aiwriter_touch_account_pool_updated_at();
DROP TRIGGER IF EXISTS groups_pool_updated_at_trigger ON groups;
CREATE TRIGGER groups_pool_updated_at_trigger BEFORE UPDATE ON groups FOR EACH ROW EXECUTE FUNCTION aiwriter_touch_account_pool_updated_at();
DROP TRIGGER IF EXISTS proxies_pool_updated_at_trigger ON proxies;
CREATE TRIGGER proxies_pool_updated_at_trigger BEFORE UPDATE ON proxies FOR EACH ROW EXECUTE FUNCTION aiwriter_touch_account_pool_updated_at();
