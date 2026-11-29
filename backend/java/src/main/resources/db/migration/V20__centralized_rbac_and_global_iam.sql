-- Centralized RBAC, Multi-Role Assignment, Department Segregation, MFA & Global IAM

ALTER TABLE users ADD COLUMN IF NOT EXISTS email VARCHAR(180);
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(40);
ALTER TABLE users ADD COLUMN IF NOT EXISTS department VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS branch VARCHAR(100);
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS mfa_secret VARCHAR(128);
ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;
ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN (
    'PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN',
    'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'DEPARTMENT_MANAGER', 'SUPERVISOR', 'EXECUTIVE',
    'ADMIN', 'MANAGER',
    'SALES_MANAGER', 'SALES_EXECUTIVE', 'PROCUREMENT_MANAGER', 'STORE_MANAGER',
    'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR',
    'QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PACKING_OPERATOR', 'PACKING',
    'DISPATCH_MANAGER', 'ACCOUNTANT', 'FINANCE_MANAGER', 'AUDITOR', 'VIEWER'
));

CREATE INDEX IF NOT EXISTS ix_users_email ON users (email);
CREATE INDEX IF NOT EXISTS ix_users_account_status ON users (account_status);
CREATE INDEX IF NOT EXISTS ix_users_department ON users (department);

CREATE TABLE IF NOT EXISTS departments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(120) NOT NULL,
    branch VARCHAR(100),
    manager_user_id UUID,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_departments_tenant_code UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS ix_departments_tenant_id ON departments (tenant_id);

CREATE TABLE IF NOT EXISTS rbac_roles (
    id UUID PRIMARY KEY,
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    code VARCHAR(80) NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(255),
    scope VARCHAR(20) NOT NULL CHECK (scope IN ('PLATFORM', 'COMPANY')),
    hierarchy_level INTEGER NOT NULL DEFAULT 100,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_rbac_roles_platform_code ON rbac_roles (code) WHERE tenant_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS uq_rbac_roles_tenant_code ON rbac_roles (tenant_id, code) WHERE tenant_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_rbac_roles_tenant_id ON rbac_roles (tenant_id);

CREATE TABLE IF NOT EXISTS rbac_role_permissions (
    id UUID PRIMARY KEY,
    role_id UUID NOT NULL REFERENCES rbac_roles(id) ON DELETE CASCADE,
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    module_key VARCHAR(60) NOT NULL,
    action VARCHAR(30) NOT NULL CHECK (action IN ('VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'REJECT', 'EXPORT', 'PRINT', 'ASSIGN', 'CONFIGURE')),
    effect VARCHAR(10) NOT NULL DEFAULT 'ALLOW' CHECK (effect IN ('ALLOW', 'DENY')),
    data_scope VARCHAR(20) NOT NULL DEFAULT 'COMPANY' CHECK (data_scope IN ('OWN', 'ASSIGNED', 'DEPARTMENT', 'BRANCH', 'COMPANY')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_rbac_role_perm UNIQUE (role_id, module_key, action)
);

CREATE INDEX IF NOT EXISTS ix_rbac_role_permissions_role_id ON rbac_role_permissions (role_id);
CREATE INDEX IF NOT EXISTS ix_rbac_role_permissions_tenant_id ON rbac_role_permissions (tenant_id);

CREATE TABLE IF NOT EXISTS rbac_user_roles (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES rbac_roles(id) ON DELETE CASCADE,
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
    assigned_by UUID,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT uq_rbac_user_role UNIQUE (user_id, role_id)
);

CREATE INDEX IF NOT EXISTS ix_rbac_user_roles_user_id ON rbac_user_roles (user_id);
CREATE INDEX IF NOT EXISTS ix_rbac_user_roles_tenant_id ON rbac_user_roles (tenant_id);

CREATE TABLE IF NOT EXISTS rbac_user_permission_overrides (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    module_key VARCHAR(60) NOT NULL,
    action VARCHAR(30) NOT NULL CHECK (action IN ('VIEW', 'CREATE', 'EDIT', 'DELETE', 'APPROVE', 'REJECT', 'EXPORT', 'PRINT', 'ASSIGN', 'CONFIGURE')),
    effect VARCHAR(10) NOT NULL CHECK (effect IN ('ALLOW', 'DENY')),
    data_scope VARCHAR(20) NOT NULL DEFAULT 'OWN' CHECK (data_scope IN ('OWN', 'ASSIGNED', 'DEPARTMENT', 'BRANCH', 'COMPANY')),
    reason VARCHAR(255),
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_rbac_user_override UNIQUE (user_id, module_key, action)
);

CREATE INDEX IF NOT EXISTS ix_rbac_user_overrides_user_id ON rbac_user_permission_overrides (user_id);

CREATE TABLE IF NOT EXISTS rbac_role_assignment_history (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL,
    tenant_id UUID,
    role_id UUID,
    role_code VARCHAR(80) NOT NULL,
    action_type VARCHAR(30) NOT NULL,
    actor_user_id UUID,
    actor_username VARCHAR(80),
    reason VARCHAR(255),
    details_json TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_rbac_history_user_id ON rbac_role_assignment_history (user_id);
CREATE INDEX IF NOT EXISTS ix_rbac_history_tenant_id ON rbac_role_assignment_history (tenant_id);

-- Row-Level Security (RLS) for tenant-scoped RBAC tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'departments',
        'rbac_roles',
        'rbac_role_permissions',
        'rbac_user_roles',
        'rbac_user_permission_overrides',
        'rbac_role_assignment_history'
    ]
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
