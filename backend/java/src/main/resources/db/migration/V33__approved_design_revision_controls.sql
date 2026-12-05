CREATE TABLE IF NOT EXISTS engineering_design_revisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    design_id UUID NOT NULL,
    revision_no INTEGER NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'SUPERSEDED')),
    specification_json TEXT NOT NULL,
    change_reason TEXT,
    impact_analysis_json TEXT,
    created_by VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    approved_by VARCHAR(160),
    approved_at TIMESTAMPTZ,
    CONSTRAINT uq_engineering_design_revision UNIQUE (tenant_id, design_id, revision_no)
);
CREATE INDEX IF NOT EXISTS ix_engineering_design_revisions_status
    ON engineering_design_revisions (tenant_id, design_id, status, revision_no DESC);

ALTER TABLE production_orders ADD COLUMN IF NOT EXISTS design_revision_id UUID
    REFERENCES engineering_design_revisions(id) ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS ix_production_orders_design_revision
    ON production_orders (design_revision_id);

ALTER TABLE engineering_design_revisions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON engineering_design_revisions;
CREATE POLICY tenant_isolation_policy ON engineering_design_revisions USING (
    NULLIF(current_setting('app.current_tenant_id', true), '') IS NULL
    OR tenant_id = NULLIF(current_setting('app.current_tenant_id', true), '')::uuid
);
