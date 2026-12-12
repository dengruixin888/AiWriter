ALTER TABLE subscription_plan
    DROP COLUMN IF EXISTS monthly_token_limit,
    DROP COLUMN IF EXISTS monthly_points_effective_from;
