-- RBAC hardening: extended permission actions, branch master data and user branch assignments

-- 1. Widen the allowed permission action vocabulary (backward compatible: existing values retained)
ALTER TABLE rbac_role_permissions DROP CONSTRAINT IF EXISTS rbac_role_permissions_action_check;
ALTER TABLE rbac_role_permissions ADD CONSTRAINT rbac_role_permissions_action_check
    CHECK (action IN ('VIEW','CREATE','EDIT','UPDATE','DELETE','APPROVE','REJECT','EXECUTE','COMPLETE','CANCEL','EXPORT','PRINT','ASSIGN','CONFIGURE','MANAGE'));

ALTER TABLE rbac_user_permission_overrides DROP CONSTRAINT IF EXISTS rbac_user_permission_overrides_action_check;
ALTER TABLE rbac_user_permission_overrides ADD CONSTRAINT rbac_user_permission_overrides_action_check
    CHECK (action IN ('VIEW','CREATE','EDIT','UPDATE','DELETE','APPROVE','REJECT','EXECUTE','COMPLETE','CANCEL','EXPORT','PRINT','ASSIGN','CONFIGURE','MANAGE'));

-- 2. Branch master data (tenant-scoped organizational branch)
CREATE TABLE IF NOT EXISTS branches (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(120) NOT NULL,
    address VARCHAR(255),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_branches_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS ix_branches_tenant_id ON branches (tenant_id);

-- 3. User-to-branch assignments for branch-level data scoping
CREATE TABLE IF NOT EXISTS user_branch_assignments (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    branch_id UUID NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    assigned_by UUID,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_user_branch_assignment UNIQUE (user_id, branch_id)
);

CREATE INDEX IF NOT EXISTS ix_user_branch_assignments_user_id ON user_branch_assignments (user_id);
CREATE INDEX IF NOT EXISTS ix_user_branch_assignments_branch_id ON user_branch_assignments (branch_id);
CREATE INDEX IF NOT EXISTS ix_user_branch_assignments_tenant_id ON user_branch_assignments (tenant_id);

-- 4. Row-Level Security for the new tenant-scoped tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['branches', 'user_branch_assignments']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I USING (
                NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NULL
                OR tenant_id IS NULL
                OR tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
            )',
            tbl
        );
    END LOOP;
END $$;
