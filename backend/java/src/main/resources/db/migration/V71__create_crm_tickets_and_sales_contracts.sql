-- V71: CRM Support Tickets & Sales Contracts (with E-Signature) with strict fail-closed RLS
CREATE TABLE IF NOT EXISTS crm_support_tickets (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    ticket_no VARCHAR(40) NOT NULL,
    customer_id UUID,
    subject VARCHAR(200) NOT NULL,
    description TEXT,
    priority VARCHAR(20) NOT NULL DEFAULT 'MEDIUM',
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    assigned_to VARCHAR(160),
    resolution_notes TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_crm_tickets_tenant_created
    ON crm_support_tickets (tenant_id, created_at DESC);

ALTER TABLE crm_support_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_support_tickets FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON crm_support_tickets;
CREATE POLICY tenant_isolation_policy ON crm_support_tickets
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE TABLE IF NOT EXISTS sales_contracts (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    contract_no VARCHAR(40) NOT NULL,
    customer_id UUID NOT NULL,
    quotation_id UUID,
    sales_order_id UUID,
    title VARCHAR(200) NOT NULL,
    total_value NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    currency_code VARCHAR(10) NOT NULL DEFAULT 'AED',
    start_date DATE,
    end_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    signed_by VARCHAR(160),
    signature_hash VARCHAR(128),
    signed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sales_contracts_tenant_created
    ON sales_contracts (tenant_id, created_at DESC);

ALTER TABLE sales_contracts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sales_contracts FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON sales_contracts;
CREATE POLICY tenant_isolation_policy ON sales_contracts
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));
