-- V72: Subscription Payments, Machine IoT Telemetry, and Quality CAPA Actions with strict fail-closed RLS
CREATE TABLE IF NOT EXISTS subscription_payments (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    payment_ref VARCHAR(60) NOT NULL,
    amount NUMERIC(14, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    gateway VARCHAR(40) NOT NULL DEFAULT 'STRIPE',
    status VARCHAR(30) NOT NULL DEFAULT 'CAPTURED',
    refunded_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    failure_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_sub_payments_tenant_created ON subscription_payments (tenant_id, created_at DESC);
ALTER TABLE subscription_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_payments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON subscription_payments;
CREATE POLICY tenant_isolation_policy ON subscription_payments
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE TABLE IF NOT EXISTS machine_telemetry (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    machine_id UUID NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'RUNNING',
    temperature_c NUMERIC(8, 2),
    spindle_rpm INTEGER,
    power_kw NUMERIC(8, 2),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_machine_telemetry_tenant_machine ON machine_telemetry (tenant_id, machine_id, recorded_at DESC);
ALTER TABLE machine_telemetry ENABLE ROW LEVEL SECURITY;
ALTER TABLE machine_telemetry FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON machine_telemetry;
CREATE POLICY tenant_isolation_policy ON machine_telemetry
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE TABLE IF NOT EXISTS qc_capa_actions (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    ncr_id UUID NOT NULL,
    action_type VARCHAR(30) NOT NULL DEFAULT 'CORRECTIVE',
    owner_username VARCHAR(160),
    description TEXT NOT NULL,
    due_date DATE,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    verification_notes TEXT,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_qc_capa_tenant_ncr ON qc_capa_actions (tenant_id, ncr_id, created_at DESC);
ALTER TABLE qc_capa_actions ENABLE ROW LEVEL SECURITY;
ALTER TABLE qc_capa_actions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON qc_capa_actions;
CREATE POLICY tenant_isolation_policy ON qc_capa_actions
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));
