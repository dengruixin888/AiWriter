CREATE TABLE payment_settings (
    id boolean PRIMARY KEY DEFAULT true CHECK(id),
    enabled boolean NOT NULL DEFAULT false,
    updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO payment_settings(id,enabled) VALUES(true,false);

CREATE TABLE payment_provider (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_key varchar(30) NOT NULL CHECK(provider_key IN ('easypay','alipay','wxpay','stripe','airwallex')),
    name varchar(100) NOT NULL, currency varchar(3) NOT NULL,
    methods jsonb NOT NULL DEFAULT '[]', config_cipher text NOT NULL,
    enabled boolean NOT NULL DEFAULT false, revision integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE payment_provider_revision (
    account_id uuid NOT NULL REFERENCES payment_provider(id), revision integer NOT NULL,
    snapshot_cipher text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(account_id,revision)
);
ALTER TABLE subscription_order
    ADD COLUMN gateway_account_id uuid REFERENCES payment_provider(id),
    ADD COLUMN gateway_revision integer,
    ADD COLUMN gateway_snapshot_cipher text,
    ADD COLUMN payment_data_cipher text,
    ADD COLUMN payment_method varchar(40),
    ADD COLUMN merchant_order_no varchar(64),
    ADD COLUMN fulfillment_status varchar(20) NOT NULL DEFAULT 'PENDING'
        CHECK(fulfillment_status IN ('PENDING','COMPLETED','FAILED')),
    ADD COLUMN fulfilled_at timestamptz,
    ADD COLUMN gateway_checked_at timestamptz,
    ADD COLUMN operation_token uuid, ADD COLUMN operation_until timestamptz,
    ADD COLUMN last_error_code varchar(64),
    ADD COLUMN entitlement_days integer NOT NULL DEFAULT 30 CHECK(entitlement_days BETWEEN 1 AND 3600);
CREATE UNIQUE INDEX payment_merchant_order_no ON subscription_order(merchant_order_no) WHERE merchant_order_no IS NOT NULL;
CREATE UNIQUE INDEX payment_provider_transaction ON subscription_order(gateway_account_id,provider_order_id)
    WHERE gateway_account_id IS NOT NULL AND provider_order_id IS NOT NULL AND provider_order_id<>'';
UPDATE subscription_order SET fulfillment_status='COMPLETED', fulfilled_at=paid_at WHERE status IN ('PAID','REFUNDED');
ALTER TABLE subscription_order DROP CONSTRAINT IF EXISTS subscription_order_status_check;
ALTER TABLE subscription_order ADD CONSTRAINT subscription_order_status_check
    CHECK(status IN ('PENDING','PAID','FAILED','CANCELLED','EXPIRED','REFUNDED'));

CREATE TABLE payment_fulfillment (
    order_id uuid PRIMARY KEY REFERENCES subscription_order(id),
    user_id uuid NOT NULL REFERENCES app_user(id),
    completed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE payment_receipt (
    account_id uuid NOT NULL REFERENCES payment_provider(id),
    event_id varchar(200) NOT NULL, order_id uuid NOT NULL REFERENCES subscription_order(id),
    trade_no varchar(180) NOT NULL, amount_minor bigint NOT NULL, currency varchar(3) NOT NULL,
    status varchar(20) NOT NULL, received_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(account_id,event_id)
);
CREATE TABLE payment_refund (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id uuid NOT NULL UNIQUE REFERENCES subscription_order(id),
    amount_minor bigint NOT NULL CHECK(amount_minor>0), currency varchar(3) NOT NULL,
    reason varchar(500) NOT NULL, status varchar(20) NOT NULL DEFAULT 'PENDING'
        CHECK(status IN ('PENDING','SUCCEEDED','FAILED')),
    gateway_refund_no varchar(180),
    gateway_result_cipher text,
    gateway_status varchar(20) CHECK(gateway_status IN ('PENDING','SUCCEEDED','FAILED')),
    gateway_recorded_at timestamptz,
    requested_by uuid NOT NULL REFERENCES app_user(id),
    finalized_at timestamptz, operation_token uuid, operation_until timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX payment_pending_reconciliation ON subscription_order(gateway_checked_at,created_at)
    WHERE gateway_account_id IS NOT NULL AND status IN ('PENDING','PAID','CANCELLED','EXPIRED');
