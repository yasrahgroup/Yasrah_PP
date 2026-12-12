-- V68: Fix after_sales_service_tickets RLS policy to use strict fail-closed with USING + WITH CHECK
-- V58 created this table with a permissive policy (USING only, no WITH CHECK).
-- V55 runs before V58, so V58's permissive policy overrode V55's strict policy.
-- This migration re-applies the correct strict fail-closed policy.

DO $$
DECLARE
    tbl TEXT := 'after_sales_service_tickets';
BEGIN
    -- Ensure RLS is enabled and forced
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);

    -- Remove tenant_id default so it can never silently place a row into the primary tenant
    EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id DROP DEFAULT', tbl);

    -- Drop the permissive policy and create strict fail-closed policy with USING + WITH CHECK
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
    EXECUTE format(
        'CREATE POLICY tenant_isolation_policy ON %I
         USING (rls_tenant_isolation_check(tenant_id))
         WITH CHECK (rls_tenant_isolation_check(tenant_id))',
        tbl
    );

    -- Ensure automatic RLS audit trail
    EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', tbl);
    EXECUTE format(
        'CREATE TRIGGER trg_rls_audit
         AFTER INSERT OR UPDATE OR DELETE ON %I
         FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
        tbl
    );

    RAISE NOTICE 'V68: Fixed after_sales_service_tickets RLS policy to strict fail-closed with USING + WITH CHECK';
END $$;

-- Grant privileges to rls_test_user
GRANT USAGE ON SCHEMA public TO rls_test_user;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO rls_test_user;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO rls_test_user;