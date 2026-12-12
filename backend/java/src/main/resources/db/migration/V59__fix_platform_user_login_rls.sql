-- V59: Fix platform user login RLS policy
-- Allows platform users (tenant_id IS NULL) to be queried during login when no tenant context is set
-- This is necessary because TenantFilter skips setting default tenant for /api/v1/auth/login

DO $do$
BEGIN
    -- Update rls_tenant_isolation_check to allow platform users when tenant context is NULL
    DROP FUNCTION IF EXISTS rls_tenant_isolation_check(uuid) CASCADE;

    CREATE OR REPLACE FUNCTION rls_tenant_isolation_check(table_tenant_id UUID) RETURNS BOOLEAN
    LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $fn$
    BEGIN
        -- If no tenant context, allow platform users (tenant_id IS NULL) AND platform super admins
        IF current_tenant_context() IS NULL THEN
            -- Allow platform users (tenant_id IS NULL) for login queries
            IF table_tenant_id IS NULL THEN
                RETURN TRUE;
            END IF;
            -- Allow platform super admins with explicit database role membership
            RETURN has_platform_super_admin_role();
        END IF;

        -- Valid tenant context: allow access to matching tenant rows
        RETURN table_tenant_id = current_tenant_context();
    END;
    $fn$;

    GRANT EXECUTE ON FUNCTION rls_tenant_isolation_check(uuid) TO platform_maintenance;

    -- Re-apply policy to users table specifically to ensure it picks up the new function
    IF EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relname = 'users' AND n.nspname = 'public'
    ) THEN
        EXECUTE 'DROP POLICY IF EXISTS tenant_isolation_policy ON users';
        EXECUTE 'CREATE POLICY tenant_isolation_policy ON users
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))';
    END IF;

    RAISE NOTICE 'SUCCESS: Updated rls_tenant_isolation_check to allow platform users when no tenant context';
END $do$;
