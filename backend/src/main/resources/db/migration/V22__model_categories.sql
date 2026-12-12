CREATE TABLE IF NOT EXISTS model_category (
    category_key VARCHAR(64) PRIMARY KEY,
    display_name VARCHAR(120) NOT NULL,
    icon_key VARCHAR(64) NOT NULL DEFAULT 'other',
    icon_url VARCHAR(1000),
    sort_order INTEGER NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE model_billing_rule
    ADD COLUMN IF NOT EXISTS category_key VARCHAR(64);

CREATE INDEX IF NOT EXISTS model_billing_rule_category_idx
    ON model_billing_rule(category_key);

INSERT INTO model_category(category_key, display_name, icon_key, sort_order)
VALUES
    ('openai', 'OpenAI', 'openai', 10),
    ('claude', 'Claude', 'claude', 20),
    ('grok', 'Grok', 'xai', 30),
    ('gemini', 'Gemini', 'gemini', 40),
    ('deepseek', 'DeepSeek', 'deepseek', 50),
    ('zhipu', 'Zhipu', 'zhipu', 60),
    ('qwen', 'Qwen', 'qwen', 70),
    ('kimi', 'Kimi', 'kimi', 80),
    ('doubao', 'Doubao', 'doubao', 90),
    ('minimax', 'MiniMax', 'minimax', 100),
    ('other', 'Other', 'other', 1000)
ON CONFLICT (category_key) DO NOTHING;
