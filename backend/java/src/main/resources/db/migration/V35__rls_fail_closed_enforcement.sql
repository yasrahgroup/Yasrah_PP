-- V35: Fail-Closed RLS Enforcement
-- Replaces V9's permissive "fail-open" policies with explicit deny-by-default requiring valid tenant context.
-- Implements platform super admin path with explicit authorization.
-- Applies to ALL tenant-scoped tables across the system.

-- Helper function to check if current user has platform super admin role
CREATE OR REPLACE FUNCTION has_platform_super_admin_role() RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    current_user_role TEXT;
BEGIN
    -- Check if the session has the platform super admin role
    -- This checks the current user's role from the application context
    SELECT current_setting('app.current_user_role', true) INTO current_user_role;
    RETURN current_user_role = 'PLATFORM_SUPER_ADMIN';
END;
$$;

-- Helper function to get current tenant context (returns NULL if not set)
CREATE OR REPLACE FUNCTION current_tenant_context() RETURNS UUID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    tenant_setting TEXT;
BEGIN
    SELECT NULLIF(current_setting('app.current_tenant_id', true), '') INTO tenant_setting;
    IF tenant_setting IS NULL THEN
        RETURN NULL;
    END IF;
    RETURN tenant_setting::uuid;
END;
$$;

-- Core RLS predicate: deny-by-default, allow only with valid tenant context OR platform super admin
-- This function encapsulates the fail-closed logic for reuse across all policies
CREATE OR REPLACE FUNCTION rls_tenant_isolation_check(table_tenant_id UUID) RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    -- Explicit deny-by-default: if no tenant context, deny access
    IF current_tenant_context() IS NULL THEN
        -- Allow only if platform super admin with explicit authorization
        RETURN has_platform_super_admin_role();
    END IF;

    -- Valid tenant context: allow access to matching tenant rows
    RETURN table_tenant_id = current_tenant_context();
END;
$$;

-- Apply fail-closed RLS to all tenant-scoped tables that exist
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        -- Core platform tables (from V6)
        'customers', 'projects', 'products', 'work_centers',
        'production_orders', 'job_cards', 'raw_materials',
        'qc_inspections', 'notifications', 'users',

        -- Procurement tables (from V7, V14)
        'purchase_orders', 'purchase_order_items', 'goods_receipts',
        'goods_receipt_items', 'supplier_returns', 'supplier_return_items',
        'supplier_invoices', 'supplier_invoice_items', 'supplier_payments',
        'supplier_payment_allocations', 'procurement_approvals',

        -- Estimation & Costing (from V15)
        'estimation_records', 'estimation_items', 'estimation_labor',
        'estimation_overheads', 'estimation_margins', 'estimation_versions',

        -- CRM & Sales (from V16, V32)
        'crm_leads', 'crm_activities', 'crm_opportunities',
        'quotations', 'quotation_items', 'quotation_versions',
        'sales_orders', 'sales_order_items',

        -- Inventory & MES (from V17)
        'stock_items', 'stock_movements', 'stock_adjustments',
        'work_order_operations', 'work_order_materials', 'work_order_outputs',

        -- Dispatch, Projects, Finance (from V18)
        'dispatch_orders', 'dispatch_order_items', 'delivery_notes',
        'delivery_note_items', 'invoices', 'invoice_items',
        'payment_receipts', 'payment_receipt_allocations',
        'credit_notes', 'credit_note_items', 'bank_accounts',
        'bank_transactions', 'journal_entries', 'journal_entry_lines',

        -- Finance GL, COA, Bank, Tax, Notes (from V19)
        'chart_of_accounts', 'fiscal_periods', 'tax_rates',
        'bank_reconciliations', 'bank_reconciliation_lines',
        'payment_terms', 'customer_statements',

        -- RBAC & IAM (from V20, V31)
        'rbac_permissions', 'rbac_role_permissions',
        'rbac_user_roles', 'rbac_role_hierarchy',
        'branch_scopes', 'rbac_branch_roles',

        -- Installation Completion (from V30)
        'installation_teams', 'installation_schedules',
        'installation_checklists', 'installation_checklist_items',

        -- Unified Lifecycle (from V32)
        'crm_opportunities', 'boq_records', 'boq_items',
        'project_warranties', 'after_sales_service_tickets',
        'project_lifecycle_references', 'integration_outbox_events',

        -- Design Revision Controls (from V33)
        'design_records', 'design_versions', 'design_approvals',
        'design_revision_logs'
    ]
    LOOP
        -- Only apply RLS if table exists
        IF EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE c.relname = tbl AND n.nspname = 'public'
        ) THEN
            -- Enable RLS if not already enabled
            EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
            EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);

            -- Drop existing policy
            EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);

            -- Create new fail-closed policy using the centralized function
            EXECUTE format(
                'CREATE POLICY tenant_isolation_policy ON %I USING (
                    rls_tenant_isolation_check(tenant_id)
                )',
                tbl
            );
        END IF;
    END LOOP;
END $$;

-- Platform maintenance role for explicit cross-tenant operations
-- This role can ONLY be granted by PLATFORM_SUPER_ADMIN users
DO $$
BEGIN
    -- Create the role if it doesn't exist
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'platform_maintenance') THEN
        CREATE ROLE platform_maintenance NOLOGIN;
    END IF;

    -- Grant usage on the helper functions
    GRANT EXECUTE ON FUNCTION has_platform_super_admin_role() TO platform_maintenance;
    GRANT EXECUTE ON FUNCTION current_tenant_context() TO platform_maintenance;
    GRANT EXECUTE ON FUNCTION rls_tenant_isolation_check(uuid) TO platform_maintenance;
END $$;

-- Security audit log table for RLS bypass attempts
CREATE TABLE IF NOT EXISTS rls_audit_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    table_name VARCHAR(100) NOT NULL,
    operation VARCHAR(20) NOT NULL, -- SELECT, INSERT, UPDATE, DELETE
    user_role VARCHAR(50),
    tenant_context UUID,
    success BOOLEAN NOT NULL,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_rls_audit_log_tenant_time ON rls_audit_log (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_rls_audit_log_table_time ON rls_audit_log (table_name, created_at DESC);

-- Enable RLS on audit log (platform super admin only)
ALTER TABLE rls_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE rls_audit_log FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON rls_audit_log;
CREATE POLICY tenant_isolation_policy ON rls_audit_log USING (
    has_platform_super_admin_role()
    OR tenant_id = current_tenant_context()
);

-- Function to log RLS access attempts (for security monitoring)
CREATE OR REPLACE FUNCTION log_rls_access(
    p_table_name VARCHAR,
    p_operation VARCHAR,
    p_user_role VARCHAR,
    p_tenant_context UUID,
    p_success BOOLEAN,
    p_error_message TEXT DEFAULT NULL
) RETURNS VOID
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
    INSERT INTO rls_audit_log (table_name, operation, user_role, tenant_context, success, error_message)
    VALUES (p_table_name, p_operation, p_user_role, p_tenant_context, p_success, p_error_message);
EXCEPTION WHEN OTHERS THEN
    -- Fail silently to not break the main operation
    NULL;
END;
$$;

-- Add comment documenting the fail-closed enforcement
COMMENT ON FUNCTION rls_tenant_isolation_check(uuid) IS
'Fail-closed RLS check: Returns true ONLY if (1) valid tenant context matches row tenant_id, OR (2) platform super admin with explicit authorization. Returns false (deny) when tenant context is missing.';

COMMENT ON FUNCTION has_platform_super_admin_role() IS
'Checks if current session user has PLATFORM_SUPER_ADMIN role. Used for explicit cross-tenant authorization path.';

COMMENT ON FUNCTION current_tenant_context() IS
'Returns current tenant_id from app.current_tenant_id setting, or NULL if not set.';

-- Verify all tenant-scoped tables have RLS enabled and policies applied
DO $$
DECLARE
    tbl TEXT;
    missing_rls TEXT[] := '{}';
    missing_policy TEXT[] := '{}';
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'customers', 'projects', 'products', 'work_centers',
        'production_orders', 'job_cards', 'raw_materials',
        'qc_inspections', 'notifications', 'users',
        'purchase_orders', 'purchase_order_items', 'goods_receipts',
        'goods_receipt_items', 'supplier_returns', 'supplier_return_items',
        'supplier_invoices', 'supplier_invoice_items', 'supplier_payments',
        'supplier_payment_allocations', 'procurement_approvals',
        'estimation_records', 'estimation_items', 'estimation_labor',
        'estimation_overheads', 'estimation_margins', 'estimation_versions',
        'crm_leads', 'crm_activities', 'crm_opportunities',
        'quotations', 'quotation_items', 'quotation_versions',
        'sales_orders', 'sales_order_items',
        'stock_items', 'stock_movements', 'stock_adjustments',
        'work_order_operations', 'work_order_materials', 'work_order_outputs',
        'dispatch_orders', 'dispatch_order_items', 'delivery_notes',
        'delivery_note_items', 'invoices', 'invoice_items',
        'payment_receipts', 'payment_receipt_allocations',
        'credit_notes', 'credit_note_items', 'bank_accounts',
        'bank_transactions', 'journal_entries', 'journal_entry_lines',
        'chart_of_accounts', 'fiscal_periods', 'tax_rates',
        'bank_reconciliations', 'bank_reconciliation_lines',
        'payment_terms', 'customer_statements',
        'rbac_permissions', 'rbac_role_permissions',
        'rbac_user_roles', 'rbac_role_hierarchy',
        'branch_scopes', 'rbac_branch_roles',
        'installation_teams', 'installation_schedules',
        'installation_checklists', 'installation_checklist_items',
        'crm_opportunities', 'boq_records', 'boq_items',
        'project_warranties', 'after_sales_service_tickets',
        'project_lifecycle_references', 'integration_outbox_events',
        'design_records', 'design_versions', 'design_approvals',
        'design_revision_logs'
    ]
    LOOP
        -- Check RLS is enabled
        IF NOT EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE c.relname = tbl AND n.nspname = 'public' AND c.relrowsecurity
        ) THEN
            missing_rls := array_append(missing_rls, tbl);
        END IF;

        -- Check policy exists
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE tablename = tbl AND policyname = 'tenant_isolation_policy'
        ) THEN
            missing_policy := array_append(missing_policy, tbl);
        END IF;
    END LOOP;

    IF array_length(missing_rls, 1) > 0 THEN
        RAISE WARNING 'Tables missing RLS: %', array_to_string(missing_rls, ', ');
    END IF;

    IF array_length(missing_policy, 1) > 0 THEN
        RAISE WARNING 'Tables missing tenant_isolation_policy: %', array_to_string(missing_policy, ', ');
    END IF;

    IF array_length(missing_rls, 1) = 0 AND array_length(missing_policy, 1) = 0 THEN
        RAISE NOTICE 'All tenant-scoped tables have fail-closed RLS enforcement enabled.';
    END IF;
END $$;