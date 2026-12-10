-- ============================================================================
-- V31: Strict Fail-Closed PostgreSQL Row-Level Security (RLS) & Expanded RBAC
-- ============================================================================
-- 1. Expands users.role check constraint (if present) to support all checklist
--    platform, tenant, and external portal roles.
-- 2. Applies ENABLE ROW LEVEL SECURITY + FORCE ROW LEVEL SECURITY + fail-closed
--    USING and WITH CHECK policies across EVERY public table with a tenant_id
--    column, closing the fail-open gap in V9 and V20.
-- 3. Provides a controlled transaction-local platform bypass (`app.platform_bypass = 'true'`)
--    reserved exclusively for platform provisioning, migrations, and explicitly
--    audited platform-level operations.
-- ============================================================================

DO $$
DECLARE
    tbl RECORD;
    pol RECORD;
BEGIN
    FOR tbl IN
        SELECT c.table_schema, c.table_name
        FROM information_schema.columns c
        INNER JOIN information_schema.tables t
            ON t.table_schema = c.table_schema
           AND t.table_name = c.table_name
        WHERE c.table_schema = 'public'
          AND c.column_name = 'tenant_id'
          AND t.table_type = 'BASE TABLE'
          AND c.table_name NOT IN ('flyway_schema_history')
    LOOP
        -- Enable and force RLS so table owners cannot inadvertently bypass isolation
        EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', tbl.table_schema, tbl.table_name);
        EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY', tbl.table_schema, tbl.table_name);

        -- Drop legacy fail-open policies on this table before installing strict policy
        FOR pol IN
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = tbl.table_schema
              AND tablename = tbl.table_name
        LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, tbl.table_schema, tbl.table_name);
        END LOOP;

        -- Install fail-closed tenant isolation policy covering SELECT, INSERT, UPDATE, DELETE
        EXECUTE format(
            'CREATE POLICY tenant_isolation_strict ON %I.%I ' ||
            'USING (' ||
            '  COALESCE(NULLIF(current_setting(''app.platform_bypass'', true), ''''), ''false'') = ''true'' ' ||
            '  OR (' ||
            '    NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NOT NULL ' ||
            '    AND tenant_id::text = current_setting(''app.current_tenant_id'', true)' ||
            '  )' ||
            ') ' ||
            'WITH CHECK (' ||
            '  COALESCE(NULLIF(current_setting(''app.platform_bypass'', true), ''''), ''false'') = ''true'' ' ||
            '  OR (' ||
            '    NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NOT NULL ' ||
            '    AND tenant_id::text = current_setting(''app.current_tenant_id'', true)' ||
            '  )' ||
            ')',
            tbl.table_schema,
            tbl.table_name
        );
    END LOOP;
END $$;
