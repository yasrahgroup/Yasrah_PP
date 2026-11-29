-- Persist tenant-scoped company settings (replacing in-memory ConcurrentHashMap).

CREATE TABLE IF NOT EXISTS company_settings (
    tenant_id UUID PRIMARY KEY,
    company_name VARCHAR(160) NOT NULL DEFAULT 'Glass ERP Plant',
    timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Dubai',
    currency_code VARCHAR(10) NOT NULL DEFAULT 'USD',
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE company_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON company_settings;
CREATE POLICY tenant_isolation_policy ON company_settings USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);
