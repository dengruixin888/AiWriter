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


-- Recover only operator pricing. Never reactivate legacy checkout, private providers or old grants.
DO $$
DECLARE
    archive text := CASE WHEN current_schema()='public' THEN 'aiwriter_pre_v27' ELSE current_schema() || '_pre_v27' END;
    src text;
BEGIN
    FOREACH src IN ARRAY ARRAY['model_category','model_billing_rule','model_billing_config'] LOOP
        IF to_regclass(format('%I.%I',archive,src)) IS NOT NULL THEN
            EXECUTE format('INSERT INTO %I SELECT (jsonb_populate_record(NULL::%I,to_jsonb(t))).* FROM %I.%I t ON CONFLICT DO NOTHING',src,src,archive,src);
        END IF;
    END LOOP;
END $$;

CREATE TABLE platform_route (
    id boolean PRIMARY KEY DEFAULT true CHECK(id),
    preferred text NOT NULL CHECK(preferred IN ('primary','fallback'))
);
INSERT INTO platform_route VALUES(true,'primary');
ALTER TABLE model_billing_rule ADD COLUMN revision int NOT NULL DEFAULT 0,
    ADD COLUMN input_points numeric(18,4) CHECK(input_points>=0),
    ADD COLUMN output_points numeric(18,4) CHECK(output_points>=0);
CREATE TABLE platform_call (
    id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app_user(id),
    model varchar(180) NOT NULL, channel text NOT NULL, status text NOT NULL,
    input_tokens int, output_tokens int, latency_ms bigint, cost_cny numeric(24,8),
    charged bigint NOT NULL DEFAULT 0, price_revision int, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX platform_call_time ON platform_call(created_at,model);
CREATE INDEX platform_call_user ON platform_call(user_id,created_at DESC);
CREATE TABLE point_entry (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES app_user(id),
    delta bigint NOT NULL, kind text NOT NULL, reference uuid NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(kind,reference)
);
CREATE INDEX point_entry_user ON point_entry(user_id,created_at DESC);
ALTER TABLE subscription_plan ADD COLUMN monthly_points bigint NOT NULL DEFAULT 0 CHECK(monthly_points>=0);
CREATE TABLE point_product (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), product_key varchar(64) UNIQUE NOT NULL,
    name varchar(120) NOT NULL, points bigint NOT NULL CHECK(points>0),
    price_minor int NOT NULL CHECK(price_minor>0), enabled boolean NOT NULL DEFAULT true
);
ALTER TABLE subscription_order ADD COLUMN product_id uuid REFERENCES point_product,
    ADD COLUMN grant_points bigint NOT NULL DEFAULT 0,
    ADD COLUMN entitlement_start timestamptz, ADD COLUMN entitlement_end timestamptz,
    ADD COLUMN refund_requested_at timestamptz;
CREATE TABLE support_ticket (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES app_user(id),
    subject varchar(120) NOT NULL, assignee uuid REFERENCES app_user(id),
    status text NOT NULL DEFAULT 'OPEN', created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE support_message (
    id bigserial PRIMARY KEY, ticket_id uuid NOT NULL REFERENCES support_ticket(id),
    author_id uuid NOT NULL REFERENCES app_user(id), staff boolean NOT NULL, body varchar(3000) NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_thread ON support_message(ticket_id,id);
CREATE TABLE community_post (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), author_id uuid NOT NULL REFERENCES app_user(id),
    kind text NOT NULL CHECK(kind IN ('POST','SKILL','PROMPT')), hidden boolean NOT NULL DEFAULT false,
    recommended int, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE community_version (
    post_id uuid NOT NULL REFERENCES community_post(id), version int NOT NULL,
    title varchar(160) NOT NULL, body varchar(50000) NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(post_id,version)
);
CREATE TABLE community_asset_binding (
    post_id uuid NOT NULL,
    community_version int NOT NULL,
    kind text NOT NULL CHECK(kind IN ('SKILL','PROMPT')),
    skill_id uuid REFERENCES skill_definition(id),
    skill_version int,
    prompt_id uuid REFERENCES prompt_definition(id),
    prompt_version int,
    PRIMARY KEY(post_id,community_version),
    FOREIGN KEY(post_id,community_version) REFERENCES community_version(post_id,version) ON DELETE CASCADE,
    FOREIGN KEY(skill_id,skill_version) REFERENCES skill_version(skill_id,version),
    FOREIGN KEY(prompt_id,prompt_version) REFERENCES prompt_version(prompt_id,version),
    CHECK ((kind='SKILL' AND skill_id IS NOT NULL AND skill_version IS NOT NULL AND prompt_id IS NULL AND prompt_version IS NULL)
        OR (kind='PROMPT' AND prompt_id IS NOT NULL AND prompt_version IS NOT NULL AND skill_id IS NULL AND skill_version IS NULL))
);
ALTER TABLE community_post ADD FOREIGN KEY(id,recommended) REFERENCES community_version(post_id,version);
CREATE TABLE community_report (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(), post_id uuid NOT NULL, version int NOT NULL,
    reporter uuid NOT NULL REFERENCES app_user(id), reason varchar(500) NOT NULL,
    assignee uuid REFERENCES app_user(id), decision text, note varchar(500),
    created_at timestamptz NOT NULL DEFAULT now(), FOREIGN KEY(post_id,version) REFERENCES community_version(post_id,version),
    UNIQUE(post_id,version,reporter)
);
CREATE INDEX support_queue ON support_ticket(assignee,status,updated_at DESC);
CREATE INDEX report_queue ON community_report(assignee,created_at DESC) WHERE decision IS NULL;
CREATE INDEX approval_author ON admin_approval_request(requested_by,created_at DESC);
CREATE UNIQUE INDEX support_compensation_once ON admin_approval_request(target_id)
    WHERE action_type='SUPPORT_COMPENSATE' AND status='APPROVED';
ALTER TABLE point_entry ADD COLUMN order_id uuid REFERENCES subscription_order(id);
