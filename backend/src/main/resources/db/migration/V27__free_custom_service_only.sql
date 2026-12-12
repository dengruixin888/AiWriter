UPDATE subscription_plan
   SET custom_model_enabled = TRUE,
       builtin_model_enabled = FALSE,
       enabled = TRUE,
       max_devices = (SELECT greatest(max(max_devices), 1) FROM subscription_plan)
 WHERE plan_key = 'free';

UPDATE user_subscription
   SET plan_id = (SELECT id FROM subscription_plan WHERE plan_key = 'free'),
       status = 'ACTIVE',
       expires_at = NULL,
       updated_at = now();

INSERT INTO user_subscription(user_id, plan_id, status)
SELECT u.id, p.id, 'ACTIVE'
  FROM app_user u
 CROSS JOIN subscription_plan p
 WHERE p.plan_key = 'free'
ON CONFLICT (user_id) DO NOTHING;

DROP TABLE IF EXISTS billing_topup_payment_event;
DROP TABLE IF EXISTS billing_point_ledger;
DROP TABLE IF EXISTS billing_point_debt;
DROP TABLE IF EXISTS billing_point_grant;
DROP TABLE IF EXISTS billing_topup_order;
DROP TABLE IF EXISTS billing_topup_product;
DROP TABLE IF EXISTS payment_event;
DROP TABLE IF EXISTS subscription_order;

DROP TABLE IF EXISTS llm_usage_record;
DROP TABLE IF EXISTS project_model_binding;
DROP TABLE IF EXISTS llm_model;
DROP TABLE IF EXISTS llm_provider;
DROP TABLE IF EXISTS model_billing_config;
DROP TABLE IF EXISTS model_billing_rule;
DROP TABLE IF EXISTS model_category;
DROP TABLE IF EXISTS account_groups;
DROP TABLE IF EXISTS accounts;
DROP TABLE IF EXISTS groups;
DROP TABLE IF EXISTS proxies;
DROP FUNCTION IF EXISTS aiwriter_touch_account_pool_updated_at();
DROP FUNCTION IF EXISTS aiwriter_touch_llm_provider_updated_at();

DROP INDEX IF EXISTS subscription_plan_enabled_price_idx;
ALTER TABLE subscription_plan
    DROP CONSTRAINT IF EXISTS subscription_plan_single_free,
    DROP COLUMN IF EXISTS price_minor,
    DROP COLUMN IF EXISTS currency,
    DROP COLUMN IF EXISTS monthly_quota_points,
    DROP COLUMN IF EXISTS monthly_points_effective_from,
    DROP COLUMN IF EXISTS monthly_token_limit,
    DROP COLUMN IF EXISTS builtin_model_enabled;

DELETE FROM subscription_plan WHERE plan_key <> 'free';
ALTER TABLE subscription_plan
    ADD CONSTRAINT subscription_plan_single_free CHECK (plan_key = 'free');
