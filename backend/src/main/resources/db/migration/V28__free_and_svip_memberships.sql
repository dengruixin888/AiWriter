ALTER TABLE subscription_plan
    DROP CONSTRAINT IF EXISTS subscription_plan_single_free;

INSERT INTO subscription_plan(plan_key, name, custom_model_enabled, max_devices, enabled)
VALUES ('svip', 'SVIP会员', TRUE, 5, TRUE)
ON CONFLICT (plan_key) DO UPDATE
    SET name = EXCLUDED.name,
        custom_model_enabled = TRUE,
        max_devices = EXCLUDED.max_devices,
        enabled = TRUE;

UPDATE subscription_plan
   SET name = '免费会员',
       custom_model_enabled = FALSE,
       enabled = TRUE
 WHERE plan_key = 'free';

UPDATE user_subscription
   SET plan_id = (SELECT id FROM subscription_plan WHERE plan_key = 'free'),
       status = 'ACTIVE',
       expires_at = NULL,
       updated_at = now()
 WHERE plan_id <> (SELECT id FROM subscription_plan WHERE plan_key = 'svip');
