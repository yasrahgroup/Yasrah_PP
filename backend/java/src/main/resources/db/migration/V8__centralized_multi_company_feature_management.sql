-- Centralized Multi-Company Feature Management, Platform Super Admin, and Company Super Admin schema.

-- 1. Extend users table for multi-company roles, tenant assignment, and company-level role/permission overrides.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('PLATFORM_SUPER_ADMIN', 'COMPANY_SUPER_ADMIN', 'ADMIN', 'MANAGER', 'OPERATOR', 'QC', 'PACKING', 'AUDITOR'));

ALTER TABLE users ALTER COLUMN tenant_id DROP NOT NULL;
ALTER TABLE users ADD COLUMN IF NOT EXISTS company_role_id UUID;
ALTER TABLE users ADD COLUMN IF NOT EXISTS custom_permissions_json TEXT;

-- 2. Extend tenants table for company lifecycle, demo mode, config versioning, and capabilities.
ALTER TABLE tenants DROP CONSTRAINT IF EXISTS tenants_status_check;
ALTER TABLE tenants ADD CONSTRAINT tenants_status_check
    CHECK (status IN ('ACTIVE', 'SUSPENDED', 'TRIAL', 'DEACTIVATED'));

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS config_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS capabilities_json TEXT;
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS contact_email VARCHAR(180);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS updated_by UUID;

-- 3. Extend platform_features as the Centralized Feature Registry.
ALTER TABLE platform_features ALTER COLUMN feature_key TYPE VARCHAR(120);
ALTER TABLE platform_features ALTER COLUMN description TYPE VARCHAR(500);
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS name VARCHAR(160);
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS parent_module VARCHAR(60);
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS parent_feature_key VARCHAR(120);
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS category VARCHAR(60) DEFAULT 'CORE';
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS is_module BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS default_available BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS dependencies_json TEXT DEFAULT '[]';
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS api_permissions_json TEXT DEFAULT '[]';
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS ui_navigation_json TEXT DEFAULT '[]';
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS metadata_json TEXT DEFAULT '{}';
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
ALTER TABLE platform_features ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE platform_features SET name = feature_key WHERE name IS NULL;
UPDATE platform_features SET parent_module = 'PLATFORM' WHERE parent_module IS NULL;

-- 4. Extend tenant_features for hierarchical enablement, availability status, config, and effective dates.
ALTER TABLE tenant_features ALTER COLUMN feature_key TYPE VARCHAR(120);
ALTER TABLE tenant_features ADD COLUMN IF NOT EXISTS availability_status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE tenant_features ADD COLUMN IF NOT EXISTS config_json TEXT;
ALTER TABLE tenant_features ADD COLUMN IF NOT EXISTS effective_from TIMESTAMPTZ;
ALTER TABLE tenant_features ADD COLUMN IF NOT EXISTS effective_until TIMESTAMPTZ;
ALTER TABLE tenant_features ADD COLUMN IF NOT EXISTS updated_by UUID;
ALTER TABLE tenant_features ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 5. Feature configuration change history.
CREATE TABLE IF NOT EXISTS feature_config_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    config_version INTEGER NOT NULL,
    feature_key VARCHAR(120) NOT NULL,
    action VARCHAR(40) NOT NULL,
    previous_enabled BOOLEAN,
    new_enabled BOOLEAN,
    previous_config_json TEXT,
    new_config_json TEXT,
    changed_by_user_id UUID,
    changed_by_username VARCHAR(80),
    reason VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_feature_config_history_tenant ON feature_config_history (tenant_id, created_at DESC);

-- 6. Company-level custom roles for Company Super Admin.
CREATE TABLE IF NOT EXISTS company_roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(80) NOT NULL,
    description VARCHAR(255),
    permissions_json TEXT NOT NULL DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_company_role_name UNIQUE (tenant_id, name)
);
CREATE INDEX IF NOT EXISTS ix_company_roles_tenant ON company_roles (tenant_id);

-- 7. Explicit, audited cross-company access grants for Platform Super Admin.
CREATE TABLE IF NOT EXISTS cross_company_access_grants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    admin_user_id UUID NOT NULL,
    admin_username VARCHAR(80) NOT NULL,
    target_tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    reason VARCHAR(500) NOT NULL,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at TIMESTAMPTZ NOT NULL,
    revoked_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_cross_company_grants_admin ON cross_company_access_grants (admin_user_id, target_tenant_id);
