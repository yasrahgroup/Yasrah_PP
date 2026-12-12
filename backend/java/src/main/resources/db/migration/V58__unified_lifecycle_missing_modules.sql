-- Explicit CRM opportunities
CREATE TABLE IF NOT EXISTS crm_opportunities (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    opportunity_no VARCHAR(40) NOT NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    lead_id UUID REFERENCES crm_leads(id) ON DELETE SET NULL,
    name VARCHAR(220) NOT NULL,
    stage VARCHAR(30) NOT NULL DEFAULT 'QUALIFICATION'
        CHECK (stage IN ('QUALIFICATION', 'DISCOVERY', 'PROPOSAL', 'NEGOTIATION', 'WON', 'LOST', 'CANCELLED')),
    probability NUMERIC(5, 2) NOT NULL DEFAULT 0
        CHECK (probability >= 0 AND probability <= 100),
    expected_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
    expected_close_date DATE,
    owner_name VARCHAR(160),
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    converted_sales_order_id UUID REFERENCES sales_orders(id) ON DELETE SET NULL,
    lost_reason TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_crm_opportunities_tenant_no UNIQUE (tenant_id, opportunity_no)
);
CREATE INDEX IF NOT EXISTS ix_crm_opportunities_tenant_stage ON crm_opportunities (tenant_id, stage, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_crm_opportunities_customer ON crm_opportunities (tenant_id, customer_id);

-- Immutable BOQ identity and versioned BOQ items
CREATE TABLE IF NOT EXISTS boq_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    boq_no VARCHAR(40) NOT NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    estimation_id UUID REFERENCES estimation_records(id) ON DELETE SET NULL,
    quotation_id UUID REFERENCES quotations(id) ON DELETE SET NULL,
    design_id UUID,
    design_version_id UUID,
    revision_no INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'SUPERSEDED', 'REJECTED')),
    total_area_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    approved_by VARCHAR(160),
    approved_at TIMESTAMPTZ,
    superseded_by UUID REFERENCES boq_records(id) ON DELETE SET NULL,
    notes TEXT,
    created_by VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_boq_records_tenant_no UNIQUE (tenant_id, boq_no)
);
CREATE INDEX IF NOT EXISTS ix_boq_records_project_revision ON boq_records (tenant_id, project_id, revision_no DESC);

CREATE TABLE IF NOT EXISTS boq_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    boq_id UUID NOT NULL REFERENCES boq_records(id) ON DELETE CASCADE,
    line_no INTEGER NOT NULL,
    item_code VARCHAR(80),
    description VARCHAR(240) NOT NULL,
    glass_type VARCHAR(80),
    thickness_mm NUMERIC(6, 2),
    width_mm NUMERIC(10, 2),
    height_mm NUMERIC(10, 2),
    quantity NUMERIC(12, 3) NOT NULL DEFAULT 1,
    area_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0,
    wastage_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    unit_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    line_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_boq_items_line UNIQUE (boq_id, line_no)
);
CREATE INDEX IF NOT EXISTS ix_boq_items_boq ON boq_items (tenant_id, boq_id);

-- Warranty and after-sales identities
CREATE TABLE IF NOT EXISTS project_warranties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    warranty_no VARCHAR(40) NOT NULL,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    warranty_type VARCHAR(60) NOT NULL DEFAULT 'STANDARD',
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED', 'EXPIRED', 'VOID')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    terms TEXT,
    activated_by VARCHAR(160),
    activated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_project_warranties_tenant_no UNIQUE (tenant_id, warranty_no),
    CONSTRAINT chk_project_warranties_dates CHECK (end_date >= start_date)
);
CREATE INDEX IF NOT EXISTS ix_project_warranties_project ON project_warranties (tenant_id, project_id);

CREATE TABLE IF NOT EXISTS after_sales_service_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    ticket_no VARCHAR(40) NOT NULL,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    warranty_id UUID REFERENCES project_warranties(id) ON DELETE SET NULL,
    category VARCHAR(60) NOT NULL DEFAULT 'GENERAL',
    priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL'
        CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN'
        CHECK (status IN ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'PENDING_CUSTOMER', 'RESOLVED', 'CLOSED', 'CANCELLED')),
    subject VARCHAR(220) NOT NULL,
    description TEXT,
    assigned_to VARCHAR(160),
    scheduled_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    resolution TEXT,
    created_by VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_service_tickets_tenant_no UNIQUE (tenant_id, ticket_no)
);
CREATE INDEX IF NOT EXISTS ix_service_tickets_project_status ON after_sales_service_tickets (tenant_id, project_id, status);

-- Project 360 traceability references. Module-owned lifecycle records remain in their modules.
CREATE TABLE IF NOT EXISTS project_lifecycle_references (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    reference_type VARCHAR(40) NOT NULL,
    reference_id UUID NOT NULL,
    reference_number VARCHAR(80),
    status VARCHAR(40),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    metadata_json TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_project_lifecycle_reference UNIQUE (tenant_id, project_id, reference_type, reference_id)
);
CREATE INDEX IF NOT EXISTS ix_project_lifecycle_references_project ON project_lifecycle_references (tenant_id, project_id, occurred_at DESC);

-- Tenant-scoped transactional integration outbox
CREATE TABLE IF NOT EXISTS integration_outbox_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    event_id UUID NOT NULL UNIQUE,
    event_type VARCHAR(160) NOT NULL,
    aggregate_type VARCHAR(80) NOT NULL,
    aggregate_id UUID NOT NULL,
    correlation_id VARCHAR(128),
    payload TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED', 'DEAD_LETTER')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    published_at TIMESTAMPTZ,
    last_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_integration_outbox_due ON integration_outbox_events (tenant_id, status, next_attempt_at);
CREATE INDEX IF NOT EXISTS ix_integration_outbox_aggregate ON integration_outbox_events (tenant_id, aggregate_type, aggregate_id);

-- Tenant RLS for every new lifecycle table (STRICT: USING + WITH CHECK via rls_tenant_isolation_check)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'crm_opportunities',
        'boq_records',
        'boq_items',
        'project_warranties',
        'after_sales_service_tickets',
        'project_lifecycle_references',
        'integration_outbox_events'
    ]
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id DROP DEFAULT', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            tbl
        );
        -- Automatic RLS audit trail
        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            tbl
        );
    END LOOP;
END $$;
