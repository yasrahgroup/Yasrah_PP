-- V55: Complete fail-closed RLS coverage for every tenant-owned table.
--
-- V35/V36 protected a hard-coded list of tables. Many tenant-owned tables created
-- by V7, V14-V19, V30, V33 and later were never protected (procurement, inventory,
-- warehouses, suppliers, finance, site surveys, subscription records, etc.), which
-- allowed any authenticated tenant to read and write other tenants' rows.
--
-- This migration dynamically discovers every base table in the public schema that
-- has a tenant_id column and applies the same fail-closed policy used elsewhere:
--   * RLS enabled and forced (also applies to the table owner)
--   * USING and WITH CHECK both go through rls_tenant_isolation_check(tenant_id)
--   * no tenant context => deny (unless an explicit platform role applies)
--
-- rls_audit_log is excluded because its policy is intentionally platform-only.

DO $$
DECLARE
    t RECORD;
    missing_rls TEXT[] := '{}';
    missing_policy TEXT[] := '{}';
    missing_with_check TEXT[] := '{}';
    missing_default TEXT[] := '{}';
BEGIN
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

        -- Remove permissive defaults so an omitted tenant_id can never silently
        -- place a row into the primary tenant.
        EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id DROP DEFAULT', t.table_name);

        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', t.table_name);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            t.table_name
        );

        -- Keep the automatic RLS audit trail consistent with V36/V49.
        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', t.table_name);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            t.table_name
        );
    END LOOP;

    -- Fail the migration if any tenant-owned table remains unprotected.
    FOR t IN
        SELECT c.relname AS table_name,
               c.relrowsecurity,
               pg_catalog.pg_get_userbyid(c.relowner) AS owner_name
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

        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = t.table_name
              AND policyname = 'tenant_isolation_policy'
        ) THEN
            missing_policy := array_append(missing_policy, t.table_name);
        END IF;

        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = t.table_name
              AND policyname = 'tenant_isolation_policy'
              AND with_check IS NOT NULL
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
            missing_default := array_append(missing_default, t.table_name);
        END IF;
    END LOOP;

    IF array_length(missing_rls, 1) > 0 THEN
        RAISE EXCEPTION 'V55 FAILED: tenant-owned tables without RLS: %',
            array_to_string(missing_rls, ', ');
    END IF;

    IF array_length(missing_policy, 1) > 0 THEN
        RAISE EXCEPTION 'V55 FAILED: tenant-owned tables without tenant_isolation_policy: %',
            array_to_string(missing_policy, ', ');
    END IF;

    IF array_length(missing_with_check, 1) > 0 THEN
        RAISE EXCEPTION 'V55 FAILED: tenant-owned tables without WITH CHECK: %',
            array_to_string(missing_with_check, ', ');
    END IF;

    IF array_length(missing_default, 1) > 0 THEN
        RAISE EXCEPTION 'V55 FAILED: tenant-owned tables with a tenant_id default: %',
            array_to_string(missing_default, ', ');
    END IF;

    RAISE NOTICE 'V55: All tenant-owned tables now have fail-closed RLS with USING and WITH CHECK.';
END $$;

-- The restricted runtime role must retain access to the newly protected tables.
GRANT USAGE ON SCHEMA public TO rls_test_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rls_test_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO rls_test_user;
