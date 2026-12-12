ALTER TABLE model_billing_rule
    ADD COLUMN IF NOT EXISTS input_price_per_million NUMERIC(18, 8),
    ADD COLUMN IF NOT EXISTS output_price_per_million NUMERIC(18, 8),
    ADD CONSTRAINT model_billing_rule_input_price_nonnegative
        CHECK (input_price_per_million IS NULL OR input_price_per_million >= 0),
    ADD CONSTRAINT model_billing_rule_output_price_nonnegative
        CHECK (output_price_per_million IS NULL OR output_price_per_million >= 0);

CREATE TABLE model_billing_config (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    baseline_input_price_per_million NUMERIC(18, 8) NOT NULL CHECK (baseline_input_price_per_million > 0),
    baseline_output_price_per_million NUMERIC(18, 8) NOT NULL CHECK (baseline_output_price_per_million > 0),
    conversion_multiplier NUMERIC(12, 4) NOT NULL DEFAULT 100.0000 CHECK (conversion_multiplier > 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO model_billing_config(id, baseline_input_price_per_million, baseline_output_price_per_million, conversion_multiplier)
VALUES (1, 1.00000000, 1.00000000, 100.0000);

ALTER TABLE llm_usage_record
    ADD COLUMN IF NOT EXISTS model_input_price_per_million NUMERIC(18, 8),
    ADD COLUMN IF NOT EXISTS model_output_price_per_million NUMERIC(18, 8),
    ADD COLUMN IF NOT EXISTS baseline_input_price_per_million NUMERIC(18, 8),
    ADD COLUMN IF NOT EXISTS baseline_output_price_per_million NUMERIC(18, 8),
    ADD COLUMN IF NOT EXISTS conversion_multiplier NUMERIC(12, 4);
