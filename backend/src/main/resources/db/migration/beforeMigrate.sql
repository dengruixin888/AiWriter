-- Preserve pre-V27 financial history before the legacy free-edition migration drops it.
-- V27 checksums must stay intact on installations that already passed that version.
DO $$
DECLARE
    source_table text;
    source_schema text := current_schema();
    archive_schema text := CASE WHEN current_schema()='public' THEN 'aiwriter_pre_v27' ELSE current_schema() || '_pre_v27' END;
BEGIN
    IF to_regclass(format('%I.flyway_schema_history', source_schema)) IS NULL THEN RETURN; END IF;
    IF EXISTS (SELECT 1 FROM flyway_schema_history WHERE version = '27' AND success) THEN RETURN; END IF;
    IF to_regclass(format('%I.subscription_order', source_schema)) IS NULL THEN RETURN; END IF;
    EXECUTE format('CREATE SCHEMA IF NOT EXISTS %I', archive_schema);
    FOREACH source_table IN ARRAY ARRAY['subscription_plan','user_subscription','subscription_order','payment_event',
        'billing_topup_product','billing_topup_order','billing_topup_payment_event','billing_point_ledger',
        'billing_point_debt','billing_point_grant','llm_usage_record','model_category','model_billing_rule','model_billing_config'] LOOP
        IF to_regclass(format('%I.%I', source_schema, source_table)) IS NOT NULL THEN
            EXECUTE format('CREATE TABLE IF NOT EXISTS %I.%I AS TABLE %I.%I', archive_schema, source_table, source_schema, source_table);
        END IF;
    END LOOP;
END $$;
