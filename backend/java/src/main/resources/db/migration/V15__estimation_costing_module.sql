-- Estimation & Costing Module

-- Estimation Header
CREATE TABLE IF NOT EXISTS estimations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    estimation_number VARCHAR(40) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'QUOTATION_SENT', 'CONVERTED_TO_PO', 'CLOSED')),
    version INTEGER NOT NULL DEFAULT 1,
    created_by UUID NOT NULL REFERENCES users(id) ON DELETE SET NULL,
    approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    closed_at TIMESTAMPTZ,
    CONSTRAINT uq_estimations_tenant_number UNIQUE (tenant_id, estimation_number)
);
CREATE INDEX IF NOT EXISTS ix_estimations_tenant_status ON estimations (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_estimations_tenant_customer ON estimations (tenant_id, customer_id);
CREATE INDEX IF NOT EXISTS ix_estimations_tenant_product ON estimations (tenant_id, product_id);
CREATE INDEX IF NOT EXISTS ix_estimations_created ON estimations (created_at DESC);

-- Estimation Line Items
CREATE TABLE IF NOT EXISTS estimation_line_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    estimation_id UUID NOT NULL REFERENCES estimations(id) ON DELETE CASCADE,
    line_number INTEGER NOT NULL DEFAULT 0,
    description VARCHAR(240) NOT NULL,
    product_variant VARCHAR(80),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    width_mm NUMERIC(10, 2) NOT NULL CHECK (width_mm > 0),
    height_mm NUMERIC(10, 2) NOT NULL CHECK (height_mm > 0),
    thickness_mm NUMERIC(6, 2),
    glass_type VARCHAR(40),
    unit VARCHAR(255) NOT NULL,
    unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
    area_m2 NUMERIC(12, 3) NOT NULL CHECK (area_m2 > 0),
    waste_factor NUMERIC(5, 2) NOT NULL DEFAULT 0.05,
    waste_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    labor_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    processing_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tempering_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    lamination_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    igu_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    packing_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    transport_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    installation_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    overhead NUMERIC(12, 2) NOT NULL DEFAULT 0,
    discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    subtotal NUMERIC(12, 2) NOT NULL,
    notes TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT chk_area_calc CHECK (area_m2 = (width_mm * height_mm / 1000000.0) * quantity)
);
CREATE INDEX IF NOT EXISTS ix_estimation_line_items_est ON estimation_line_items (estimation_id);

-- Cost Templates (configurable per tenant/company)
CREATE TABLE IF NOT EXISTS cost_templates (
    feature_key VARCHAR(80) PRIMARY KEY,
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(180) NOT NULL,
    description TEXT,
    formula_text TEXT NOT NULL, -- e.g., "area_m2 * unit_price + labor_cost + processing_cost + tempering_cost + lamination_cost + igu_cost + packing_cost + transport_cost + installation_cost + overhead - discount_amount"
    tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    discount_type VARCHAR(20) NOT NULL DEFAULT 'PERCENT'
        CHECK (discount_type IN ('PERCENT', 'AMOUNT')),
    discount_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT true,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_cost_templates_tenant_active ON cost_templates (tenant_id, active) WHERE deleted_at IS NULL;

-- Quotation Versions (history of quotation revisions)
CREATE TABLE IF NOT EXISTS quotation_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    estimation_id UUID NOT NULL REFERENCES estimations(id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SENT', 'APPROVED', 'REJECTED', 'CONVERTED_TO_PO')),
    final_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (final_amount >= 0),
    discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    valid_until DATE,
    notes TEXT,
    pdf_path VARCHAR(255), -- Path to generated PDF report
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_quotation_versions_est_version UNIQUE (estimation_id, version)
);
CREATE INDEX IF NOT EXISTS ix_quotation_versions_est ON quotation_versions (estimation_id);
CREATE INDEX IF NOT EXISTS ix_quotation_versions_tenant ON quotation_versions (tenant_id);

-- Cutting Optimization Runs
CREATE TABLE IF NOT EXISTS cutting_optimization_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    estimation_id UUID REFERENCES estimations(id) ON DELETE SET NULL,
    name VARCHAR(180) NOT NULL,
    description TEXT,
    sheet_width_mm NUMERIC(10, 2) NOT NULL CHECK (sheet_width_mm > 0),
    sheet_height_mm NUMERIC(10, 2) NOT NULL CHECK (sheet_height_mm > 0),
    sheet_thickness_mm NUMERIC(6, 2) NOT NULL CHECK (sheet_thickness_mm > 0),
    glass_spec TEXT NOT NULL,
    pattern_count INTEGER NOT NULL DEFAULT 0,
    total_sheets_used INTEGER NOT NULL DEFAULT 0,
    total_waste_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    waste_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    optimization_score NUMERIC(5, 2), -- 0-100 score
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED')),
    generated_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    notes TEXT,
    generated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_cutting_opt_estimation ON cutting_optimization_runs (estimation_id);
CREATE INDEX IF NOT EXISTS ix_cutting_opt_status ON cutting_optimization_runs (status, created_at DESC);

-- Raw Material Consumption (linking optimization to inventory)
CREATE TABLE IF NOT EXISTS raw_material_consumption (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    cutting_optimization_run_id UUID REFERENCES cutting_optimization_runs(id) ON DELETE SET NULL,
    material_id UUID NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    quantity_used NUMERIC(12, 3) NOT NULL,
    sheet_waste NUMERIC(12, 3) NOT NULL DEFAULT 0,
    unit_cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
    cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    consumed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_material_consumption_run ON raw_material_consumption (cutting_optimization_run_id);
CREATE INDEX IF NOT EXISTS ix_material_consumption_mat ON raw_material_consumption (material_id);
