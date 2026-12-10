-- V32: Glass Remnants Lifecycle, Maker-Checker Stock Adjustment Requests, and Inventory Ledger Reconciliation
-- Enforces strict tenant isolation with fail-closed PostgreSQL RLS on all new tables.

CREATE TABLE IF NOT EXISTS glass_remnants (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    remnant_code VARCHAR(64) NOT NULL,
    qr_payload VARCHAR(255) NOT NULL,
    parent_material_id UUID REFERENCES raw_materials(id) ON DELETE SET NULL,
    glass_type VARCHAR(120) NOT NULL,
    thickness_mm NUMERIC(6, 2) NOT NULL CHECK (thickness_mm > 0),
    width_mm NUMERIC(10, 2) NOT NULL CHECK (width_mm > 0),
    height_mm NUMERIC(10, 2) NOT NULL CHECK (height_mm > 0),
    area_m2 NUMERIC(12, 4) NOT NULL CHECK (area_m2 > 0),
    status VARCHAR(32) NOT NULL DEFAULT 'IDENTIFIED'
        CHECK (status IN ('IDENTIFIED', 'REGISTERED', 'RESERVED', 'REUSED', 'SCRAPPED')),
    source_pattern_id UUID,
    source_job_card_id UUID,
    source_sheet_index INTEGER,
    warehouse_id UUID,
    rack_code VARCHAR(60),
    location VARCHAR(80) NOT NULL DEFAULT 'REMNANT-ZONE',
    batch_no VARCHAR(80),
    reserved_for_order_id UUID,
    reserved_for_job_id UUID,
    reserved_by VARCHAR(120),
    reserved_at TIMESTAMPTZ,
    reused_in_order_id UUID,
    reused_in_job_id UUID,
    reused_area_m2 NUMERIC(12, 4),
    reused_at TIMESTAMPTZ,
    scrapped_reason TEXT,
    unit_cost_per_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0,
    estimated_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
    notes TEXT,
    created_by VARCHAR(120) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_glass_remnants_tenant_code UNIQUE (tenant_id, remnant_code)
);

CREATE INDEX IF NOT EXISTS idx_glass_remnants_tenant_status ON glass_remnants (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_glass_remnants_tenant_spec ON glass_remnants (tenant_id, glass_type, thickness_mm, status);
CREATE INDEX IF NOT EXISTS idx_glass_remnants_tenant_rack ON glass_remnants (tenant_id, rack_code);

CREATE TABLE IF NOT EXISTS glass_remnant_events (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    remnant_id UUID NOT NULL REFERENCES glass_remnants(id) ON DELETE CASCADE,
    event_type VARCHAR(40) NOT NULL,
    from_status VARCHAR(32),
    to_status VARCHAR(32) NOT NULL,
    actor_username VARCHAR(120) NOT NULL,
    reference_no VARCHAR(80),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_glass_remnant_events_remnant ON glass_remnant_events (tenant_id, remnant_id, created_at DESC);

CREATE TABLE IF NOT EXISTS stock_adjustment_requests (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    request_no VARCHAR(64) NOT NULL,
    material_id UUID NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
    location VARCHAR(80) NOT NULL DEFAULT 'MAIN',
    batch_no VARCHAR(80),
    current_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    target_qty NUMERIC(12, 3) NOT NULL CHECK (target_qty >= 0),
    delta_qty NUMERIC(12, 3) NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
    requested_by VARCHAR(120) NOT NULL,
    approved_by VARCHAR(120),
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_stock_adj_req_tenant_no UNIQUE (tenant_id, request_no)
);

CREATE INDEX IF NOT EXISTS idx_stock_adj_req_tenant_status ON stock_adjustment_requests (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS inventory_reconciliation_runs (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    run_no VARCHAR(64) NOT NULL,
    total_skus INTEGER NOT NULL DEFAULT 0,
    matched_skus INTEGER NOT NULL DEFAULT 0,
    variance_skus INTEGER NOT NULL DEFAULT 0,
    total_variance_qty NUMERIC(14, 3) NOT NULL DEFAULT 0,
    performed_by VARCHAR(120) NOT NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_inv_recon_tenant_no UNIQUE (tenant_id, run_no)
);

CREATE INDEX IF NOT EXISTS idx_inv_recon_tenant_created ON inventory_reconciliation_runs (tenant_id, created_at DESC);

-- Fail-closed PostgreSQL Row-Level Security policies matching V31
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'glass_remnants',
        'glass_remnant_events',
        'stock_adjustment_requests',
        'inventory_reconciliation_runs'
    ]
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS strict_tenant_isolation ON public.%I', tbl);
        EXECUTE format(
            'CREATE POLICY strict_tenant_isolation ON public.%I USING (current_setting(''app.current_tenant_id'', true) IS NOT NULL AND current_setting(''app.current_tenant_id'', true) <> '''' AND tenant_id = current_setting(''app.current_tenant_id'', true)::uuid) WITH CHECK (current_setting(''app.current_tenant_id'', true) IS NOT NULL AND current_setting(''app.current_tenant_id'', true) <> '''' AND tenant_id = current_setting(''app.current_tenant_id'', true)::uuid)',
            tbl
        );
    END LOOP;
END $$;
