-- V59: G3.1 Complete Fail-Closed RLS Hardening & Webhook Tenant Isolation
--
-- Remediates two P0/P1 multi-tenant security gaps discovered on main:
--   1. V58 (unified_lifecycle_missing_modules) ran after V55 and re-introduced:
--        * Default zero-UUID tenant_id values
--        * Fail-open RLS policies (NULLIF(current_setting(...), '') IS NULL OR ...)
--        * Missing FORCE ROW LEVEL SECURITY and missing trg_rls_audit triggers
--      on crm_opportunities, boq_records, boq_items, project_warranties,
--      after_sales_service_tickets, project_lifecycle_references, and
--      integration_outbox_events.
--   2. V5 (integrations_conformance) created global webhook tables without tenant_id:
--        * integration_webhooks
--        * integration_events
--        * webhook_deliveries
--
-- This migration is idempotent, forward-only, and ends with a failing DO $$
-- verification block guaranteeing 100% fail-closed RLS coverage across public.

-- ============================================================================
-- Part 1: Add tenant_id to V5 webhook integration tables (G3.1-R2)
-- ============================================================================

ALTER TABLE integration_webhooks
    ADD COLUMN IF NOT EXISTS tenant_id UUID;

ALTER TABLE integration_events
    ADD COLUMN IF NOT EXISTS tenant_id UUID;

ALTER TABLE webhook_deliveries
    ADD COLUMN IF NOT EXISTS tenant_id UUID;

-- Backfill any legacy rows safely using existing tenant references or primary tenant
UPDATE integration_webhooks
SET tenant_id = '00000000-0000-0000-0000-000000000001'
WHERE tenant_id IS NULL;

UPDATE integration_events
SET tenant_id = '00000000-0000-0000-0000-000000000001'
WHERE tenant_id IS NULL;

UPDATE webhook_deliveries d
SET tenant_id = COALESCE(
    (SELECT w.tenant_id FROM integration_webhooks w WHERE w.id = d.webhook_id),
    (SELECT e.tenant_id FROM integration_events e WHERE e.id = d.event_id),
    '00000000-0000-0000-0000-000000000001'
)
WHERE d.tenant_id IS NULL;

-- Enforce NOT NULL, remove any defaults, and add tenant foreign keys
ALTER TABLE integration_webhooks
    ALTER COLUMN tenant_id SET NOT NULL,
    ALTER COLUMN tenant_id DROP DEFAULT;

ALTER TABLE integration_events
    ALTER COLUMN tenant_id SET NOT NULL,
    ALTER COLUMN tenant_id DROP DEFAULT;

ALTER TABLE webhook_deliveries
    ALTER COLUMN tenant_id SET NOT NULL,
    ALTER COLUMN tenant_id DROP DEFAULT;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_integration_webhooks_tenant') THEN
        ALTER TABLE integration_webhooks
            ADD CONSTRAINT fk_integration_webhooks_tenant
            FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_integration_events_tenant') THEN
        ALTER TABLE integration_events
            ADD CONSTRAINT fk_integration_events_tenant
            FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT;
    END IF;

    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_webhook_deliveries_tenant') THEN
        ALTER TABLE webhook_deliveries
            ADD CONSTRAINT fk_webhook_deliveries_tenant
            FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE RESTRICT;
    END IF;
END $$;

-- Scope idempotency key uniqueness per tenant instead of globally
ALTER TABLE integration_events
    DROP CONSTRAINT IF EXISTS integration_events_idempotency_key_key;

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_integration_events_tenant_idempotency') THEN
        ALTER TABLE integration_events
            ADD CONSTRAINT uq_integration_events_tenant_idempotency
            UNIQUE (tenant_id, idempotency_key);
    END IF;
END $$;

CREATE INDEX IF NOT EXISTS ix_integration_webhooks_tenant_enabled
    ON integration_webhooks (tenant_id, enabled);

CREATE INDEX IF NOT EXISTS ix_integration_events_tenant_created
    ON integration_events (tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS ix_webhook_deliveries_tenant_due
    ON webhook_deliveries (tenant_id, status, next_attempt_at, lease_until);

-- ============================================================================
-- Part 2: Apply fail-closed FORCE RLS, drop tenant_id defaults, and attach
--         trg_rls_audit across ALL tenant-owned tables (including V58 & V59)
-- ============================================================================

DO $$
DECLARE
    t RECORD;
    missing_rls TEXT[] := '{}';
    missing_force_rls TEXT[] := '{}';
    missing_policy TEXT[] := '{}';
    missing_with_check TEXT[] := '{}';
    remaining_default TEXT[] := '{}';
    missing_audit_trigger TEXT[] := '{}';
    webhook_tables_missing_tenant TEXT[] := '{}';
    wt TEXT;
BEGIN
    -- Verify webhook tables now carry tenant_id
    FOREACH wt IN ARRAY ARRAY['integration_webhooks', 'integration_events', 'webhook_deliveries']
    LOOP
        IF NOT EXISTS (
            SELECT 1
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = wt
              AND column_name = 'tenant_id'
        ) THEN
            webhook_tables_missing_tenant := array_append(webhook_tables_missing_tenant, wt);
        END IF;
    END LOOP;

    IF array_length(webhook_tables_missing_tenant, 1) > 0 THEN
        RAISE EXCEPTION 'V59 FAILED: webhook tables missing tenant_id: %',
            array_to_string(webhook_tables_missing_tenant, ', ');
    END IF;

    -- Harden every public base table with a tenant_id column (excluding platform-only rls_audit_log)
    FOR t IN
        SELECT c.relname AS table_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND c.relname <> 'rls_audit_log'
          AND EXISTS (
              SELECT 1
              FROM information_schema.columns col
              WHERE col.table_schema = 'public'
                AND col.table_name = c.relname
                AND col.column_name = 'tenant_id'
          )
        ORDER BY c.relname
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.table_name);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t.table_name);
        EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id DROP DEFAULT', t.table_name);

        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', t.table_name);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            t.table_name
        );

        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', t.table_name);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            t.table_name
        );
    END LOOP;

    -- Verify 100% compliance before committing migration
    FOR t IN
        SELECT c.relname AS table_name,
               c.relrowsecurity,
               c.relforcerowsecurity
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND c.relname <> 'rls_audit_log'
          AND EXISTS (
              SELECT 1
              FROM information_schema.columns col
              WHERE col.table_schema = 'public'
                AND col.table_name = c.relname
                AND col.column_name = 'tenant_id'
          )
    LOOP
        IF NOT t.relrowsecurity THEN
            missing_rls := array_append(missing_rls, t.table_name);
        END IF;

        IF NOT t.relforcerowsecurity THEN
            missing_force_rls := array_append(missing_force_rls, t.table_name);
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = t.table_name
              AND policyname = 'tenant_isolation_policy'
              AND qual LIKE '%rls_tenant_isolation_check%'
        ) THEN
            missing_policy := array_append(missing_policy, t.table_name);
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = t.table_name
              AND policyname = 'tenant_isolation_policy'
              AND with_check IS NOT NULL
              AND with_check LIKE '%rls_tenant_isolation_check%'
        ) THEN
            missing_with_check := array_append(missing_with_check, t.table_name);
        END IF;

        IF EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = t.table_name
              AND column_name = 'tenant_id'
              AND column_default IS NOT NULL
        ) THEN
            remaining_default := array_append(remaining_default, t.table_name);
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_trigger trg
            JOIN pg_class tbl ON tbl.oid = trg.tgrelid
            JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
            WHERE ns.nspname = 'public'
              AND tbl.relname = t.table_name
              AND trg.tgname = 'trg_rls_audit'
              AND NOT trg.tgisinternal
        ) THEN
            missing_audit_trigger := array_append(missing_audit_trigger, t.table_name);
        END IF;
    END LOOP;

    IF array_length(missing_rls, 1) > 0 THEN
        RAISE EXCEPTION 'V59 FAILED: tables without ENABLE RLS: %', array_to_string(missing_rls, ', ');
    END IF;
    IF array_length(missing_force_rls, 1) > 0 THEN
        RAISE EXCEPTION 'V59 FAILED: tables without FORCE RLS: %', array_to_string(missing_force_rls, ', ');
    END IF;
    IF array_length(missing_policy, 1) > 0 THEN
        RAISE EXCEPTION 'V59 FAILED: tables without fail-closed USING policy: %', array_to_string(missing_policy, ', ');
    END IF;
    IF array_length(missing_with_check, 1) > 0 THEN
        RAISE EXCEPTION 'V59 FAILED: tables without fail-closed WITH CHECK policy: %', array_to_string(missing_with_check, ', ');
    END IF;
    IF array_length(remaining_default, 1) > 0 THEN
        RAISE EXCEPTION 'V59 FAILED: tables still defining tenant_id DEFAULT: %', array_to_string(remaining_default, ', ');
    END IF;
    IF array_length(missing_audit_trigger, 1) > 0 THEN
        RAISE EXCEPTION 'V59 FAILED: tables missing trg_rls_audit trigger: %', array_to_string(missing_audit_trigger, ', ');
    END IF;
END $$;
