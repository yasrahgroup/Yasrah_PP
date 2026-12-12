-- V69: Fix permissive RLS policies on ALL tenant-owned tables created after V55
-- V55 applied strict fail-closed RLS (USING + WITH CHECK via rls_tenant_isolation_check)
-- to all tenant-owned tables existing at that time.
-- Subsequent migrations (V56-V67) created new tables but some used permissive policies
-- (USING only, no WITH CHECK) or no RLS at all.
-- This migration dynamically discovers ALL tenant-owned tables and applies strict fail-closed RLS.

DO $$
DECLARE
    t RECORD;
    fixed_count INT := 0;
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
        -- Ensure RLS is enabled and forced
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.table_name);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t.table_name);

        -- Remove tenant_id default so it can never silently place a row into the primary tenant
        EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id DROP DEFAULT', t.table_name);

        -- Drop any existing policy and create strict fail-closed policy with USING + WITH CHECK
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', t.table_name);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            t.table_name
        );

        -- Ensure automatic RLS audit trail
        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', t.table_name);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            t.table_name
        );

        -- Grant to rls_test_user
        EXECUTE format('GRANT ALL PRIVILEGES ON %I TO rls_test_user', t.table_name);

        fixed_count := fixed_count + 1;
        RAISE NOTICE 'V69: Fixed RLS policy on % to strict fail-closed', t.table_name;
    END LOOP;

    RAISE NOTICE 'V69: Completed fixing permissive RLS policies on % tenant-owned tables', fixed_count;
END $$;

-- Grant privileges to rls_test_user for all tables in schema
GRANT USAGE ON SCHEMA public TO rls_test_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rls_test_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO rls_test_user;