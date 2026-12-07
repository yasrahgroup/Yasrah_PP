-- Security Architecture: Expanded Role Hierarchy & PostgreSQL Row-Level Security (RLS) defense-in-depth.

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN (
    'PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT',
    'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'MANAGER',
    'SALES_MANAGER', 'SALES_EXECUTIVE', 'PROCUREMENT_MANAGER', 'STORE_MANAGER',
    'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR',
    'QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PACKING_OPERATOR', 'PACKING',
    'DISPATCH_MANAGER', 'ACCOUNTANT', 'FINANCE_MANAGER', 'AUDITOR', 'VIEWER'
));

-- Defense-in-depth PostgreSQL Row-Level Security (RLS) for multi-tenant tables.
-- When app.current_tenant_id is set on the session/transaction, rows are restricted to that tenant.
-- When unset (e.g. migrations or platform maintenance), policy falls back to permitting access.
-- FORCE ROW LEVEL SECURITY ensures RLS is enforced even for table owners/superusers.
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'customers', 'projects', 'products', 'work_centers',
        'production_orders', 'job_cards', 'raw_materials',
        'qc_inspections', 'notifications'
    ]
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I USING (
                NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NULL
                OR tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
            )',
            tbl
        );
    END LOOP;
END $$;
