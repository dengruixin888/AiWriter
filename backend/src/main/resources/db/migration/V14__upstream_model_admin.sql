ALTER TABLE llm_provider
    ADD COLUMN IF NOT EXISTS enabled BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS platform VARCHAR(80) NOT NULL DEFAULT 'openai',
    ADD COLUMN IF NOT EXISTS account_type VARCHAR(40) NOT NULL DEFAULT 'apikey',
    ADD COLUMN IF NOT EXISTS last_tested_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS last_error TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

ALTER TABLE llm_provider
    DROP CONSTRAINT IF EXISTS llm_provider_account_type_check;

ALTER TABLE llm_provider
    ADD CONSTRAINT llm_provider_account_type_check
    CHECK (account_type IN ('apikey', 'upstream', 'oauth', 'setup-token', 'service_account', 'bedrock'));

CREATE INDEX IF NOT EXISTS llm_provider_admin_listing_idx
    ON llm_provider (enabled, created_at DESC);

CREATE OR REPLACE FUNCTION aiwriter_touch_llm_provider_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS llm_provider_updated_at_trigger ON llm_provider;
CREATE TRIGGER llm_provider_updated_at_trigger
    BEFORE UPDATE ON llm_provider
    FOR EACH ROW EXECUTE FUNCTION aiwriter_touch_llm_provider_updated_at();
