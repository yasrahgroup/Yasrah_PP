-- V44: Manufacturing Cost Intelligence, Multi-Step Approval Engine & Document Storage Metadata

-- 1. Manufacturing Cost Ledgers
CREATE TABLE IF NOT EXISTS manufacturing_cost_ledgers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    production_order_id UUID NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    estimation_id UUID REFERENCES estimation_records(id) ON DELETE SET NULL,
    currency_code VARCHAR(10) NOT NULL DEFAULT 'AED',
    planned_material_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    planned_furnace_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    planned_labor_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    planned_rework_scrap_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    planned_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    actual_material_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    actual_furnace_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    actual_labor_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    actual_rework_scrap_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    actual_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    variance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    variance_percent NUMERIC(7, 2) NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'RECALCULATED', 'FINALIZED')),
    notes TEXT,
    last_calculated_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_mfg_cost_ledgers_tenant_order UNIQUE (tenant_id, production_order_id)
);
CREATE INDEX IF NOT EXISTS ix_mfg_cost_ledgers_tenant_status
    ON manufacturing_cost_ledgers (tenant_id, status, updated_at DESC);

-- 2. Manufacturing Cost Lines
CREATE TABLE IF NOT EXISTS manufacturing_cost_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    ledger_id UUID NOT NULL REFERENCES manufacturing_cost_ledgers(id) ON DELETE CASCADE,
    cost_category VARCHAR(30) NOT NULL CHECK (cost_category IN ('MATERIAL', 'FURNACE', 'LABOR', 'REWORK', 'SCRAP', 'OVERHEAD')),
    source_type VARCHAR(60),
    source_id UUID,
    description VARCHAR(240) NOT NULL,
    quantity NUMERIC(12, 3) NOT NULL DEFAULT 1,
    unit_cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
    planned_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    actual_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    variance_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_mfg_cost_lines_tenant_ledger
    ON manufacturing_cost_lines (tenant_id, ledger_id, cost_category);

-- 3. Reusable Approval Workflows
CREATE TABLE IF NOT EXISTS approval_workflows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    workflow_code VARCHAR(80) NOT NULL,
    name VARCHAR(160) NOT NULL,
    module_key VARCHAR(60) NOT NULL,
    entity_type VARCHAR(80) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_approval_workflows_tenant_code UNIQUE (tenant_id, workflow_code)
);
CREATE INDEX IF NOT EXISTS ix_approval_workflows_tenant_entity
    ON approval_workflows (tenant_id, entity_type, active);

-- 4. Approval Workflow Steps
CREATE TABLE IF NOT EXISTS approval_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    workflow_id UUID NOT NULL REFERENCES approval_workflows(id) ON DELETE CASCADE,
    step_order INTEGER NOT NULL CHECK (step_order > 0),
    step_name VARCHAR(120) NOT NULL,
    required_role VARCHAR(60),
    required_permission VARCHAR(120),
    min_amount NUMERIC(14, 2),
    max_amount NUMERIC(14, 2),
    allow_self_approval BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_approval_steps_workflow_order UNIQUE (workflow_id, step_order)
);
CREATE INDEX IF NOT EXISTS ix_approval_steps_tenant_workflow
    ON approval_steps (tenant_id, workflow_id, step_order);

-- 5. Approval Requests
CREATE TABLE IF NOT EXISTS approval_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    workflow_id UUID NOT NULL REFERENCES approval_workflows(id) ON DELETE RESTRICT,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID NOT NULL,
    current_step_order INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
    requested_by_user_id UUID,
    requested_by_username VARCHAR(120),
    amount NUMERIC(14, 2),
    payload_summary TEXT,
    last_decision_by_user_id UUID,
    last_decision_by_username VARCHAR(120),
    last_decision_comment TEXT,
    decided_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_approval_requests_tenant_entity
    ON approval_requests (tenant_id, entity_type, entity_id, status);

-- 6. Centralized Document Attachments
CREATE TABLE IF NOT EXISTS document_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    entity_type VARCHAR(80) NOT NULL,
    entity_id UUID NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    content_type VARCHAR(120) NOT NULL,
    file_size_bytes BIGINT NOT NULL CHECK (file_size_bytes >= 0),
    storage_key VARCHAR(500) NOT NULL,
    checksum_sha256 VARCHAR(64) NOT NULL,
    uploaded_by_user_id UUID,
    uploaded_by_username VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_document_attachments_tenant_entity
    ON document_attachments (tenant_id, entity_type, entity_id, created_at DESC);

-- 7. Fail-Closed RLS & Audit Triggers for all V44 Tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'manufacturing_cost_ledgers',
        'manufacturing_cost_lines',
        'approval_workflows',
        'approval_steps',
        'approval_requests',
        'document_attachments'
    ]
    LOOP
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO rls_test_user', tbl);
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);

        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            tbl
        );

        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            tbl
        );
    END LOOP;
END $$;
