ALTER TABLE app_user
    ADD COLUMN IF NOT EXISTS balance NUMERIC(18, 6) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS concurrency INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS rpm_limit INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

ALTER TABLE app_user
    ADD CONSTRAINT app_user_balance_non_negative CHECK (balance >= 0),
    ADD CONSTRAINT app_user_concurrency_non_negative CHECK (concurrency >= 0),
    ADD CONSTRAINT app_user_rpm_limit_non_negative CHECK (rpm_limit >= 0);
