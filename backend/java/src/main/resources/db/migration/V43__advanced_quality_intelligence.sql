-- V43: Advanced Quality Intelligence (NCR Reports & SPC Inspection Measurements)

-- 1. Non-Conformance Reports (NCR)
CREATE TABLE IF NOT EXISTS ncr_reports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    ncr_number VARCHAR(60) NOT NULL,
    job_card_id UUID NOT NULL REFERENCES job_cards(id) ON DELETE CASCADE,
    passport_id UUID REFERENCES glass_passports(id) ON DELETE SET NULL,
    defect_category_id UUID REFERENCES qc_defect_categories(id) ON DELETE SET NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'MAJOR' CHECK (severity IN ('MINOR', 'MAJOR', 'CRITICAL')),
    root_cause TEXT,
    containment_action TEXT,
    disposition VARCHAR(20) NOT NULL DEFAULT 'REWORK' CHECK (disposition IN ('REWORK', 'SCRAP', 'CONCESSION')),
    scrap_quantity_sqm NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (scrap_quantity_sqm >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CONTAINMENT', 'CLOSED')),
    assigned_to_user_id UUID,
    closed_at TIMESTAMPTZ,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ncr_reports_tenant_number UNIQUE (tenant_id, ncr_number)
);
CREATE INDEX IF NOT EXISTS ix_ncr_reports_tenant_status
    ON ncr_reports (tenant_id, status, job_card_id);
CREATE INDEX IF NOT EXISTS ix_ncr_reports_tenant_defect
    ON ncr_reports (tenant_id, defect_category_id);

-- 2. Template-Driven QC Inspection Measurements & SPC Points
CREATE TABLE IF NOT EXISTS qc_inspection_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    inspection_id UUID REFERENCES qc_inspections(id) ON DELETE CASCADE,
    template_id UUID REFERENCES qc_inspection_templates(id) ON DELETE SET NULL,
    job_card_id UUID NOT NULL REFERENCES job_cards(id) ON DELETE CASCADE,
    passport_id UUID REFERENCES glass_passports(id) ON DELETE SET NULL,
    parameter_name VARCHAR(120) NOT NULL,
    measured_value NUMERIC(14, 4) NOT NULL,
    lower_spec_limit NUMERIC(14, 4),
    upper_spec_limit NUMERIC(14, 4),
    passed BOOLEAN NOT NULL,
    inspected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_qc_inspection_results_tenant_param
    ON qc_inspection_results (tenant_id, parameter_name, inspected_at);
CREATE INDEX IF NOT EXISTS ix_qc_inspection_results_tenant_job
    ON qc_inspection_results (tenant_id, job_card_id);

-- 3. Fail-Closed RLS & Audit Triggers for all V43 Tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'ncr_reports',
        'qc_inspection_results'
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
