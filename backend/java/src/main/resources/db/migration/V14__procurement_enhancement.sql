-- Procurement Enhancement: Requisitions, Quotations, GRN, Inspection, Invoices, Returns

-- Warehouses (referenced by GRN) - MUST BE CREATED FIRST
CREATE TABLE IF NOT EXISTS warehouses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(180) NOT NULL,
    address TEXT,
    contact_person VARCHAR(120),
    contact_phone VARCHAR(40),
    is_default BOOLEAN NOT NULL DEFAULT false,
    active BOOLEAN NOT NULL DEFAULT true,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_warehouses_tenant_code UNIQUE (tenant_id, code)
);
CREATE INDEX IF NOT EXISTS ix_warehouses_tenant_active ON warehouses (tenant_id, active) WHERE deleted_at IS NULL;

-- Purchase Requisitions
CREATE TABLE IF NOT EXISTS purchase_requisitions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    pr_number VARCHAR(40) NOT NULL,
    requested_by UUID NOT NULL,
    department VARCHAR(80),
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CONVERTED', 'CANCELLED')),
    priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    required_date DATE,
    notes TEXT,
    approved_by UUID,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_purchase_requisitions_tenant_number UNIQUE (tenant_id, pr_number)
);
CREATE INDEX IF NOT EXISTS ix_purchase_requisitions_tenant_status ON purchase_requisitions (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_purchase_requisitions_tenant_requested ON purchase_requisitions (tenant_id, requested_by);

-- Purchase Requisition Items
CREATE TABLE IF NOT EXISTS purchase_requisition_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    requisition_id UUID NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
    material_code VARCHAR(60) NOT NULL,
    description VARCHAR(240) NOT NULL,
    unit_of_measure VARCHAR(20) NOT NULL DEFAULT 'SQM',
    requested_qty NUMERIC(12, 3) NOT NULL CHECK (requested_qty > 0),
    estimated_unit_price NUMERIC(12, 2) CHECK (estimated_unit_price >= 0),
    notes TEXT,
    line_number INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_purchase_requisition_items_req ON purchase_requisition_items (requisition_id);

-- Supplier Quotations
CREATE TABLE IF NOT EXISTS supplier_quotations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    quotation_number VARCHAR(40) NOT NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    requisition_id UUID REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED'
        CHECK (status IN ('RECEIVED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'EXPIRED')),
    currency_code VARCHAR(10) NOT NULL DEFAULT 'USD',
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    valid_until DATE NOT NULL,
    terms_conditions TEXT,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_supplier_quotations_tenant_number UNIQUE (tenant_id, quotation_number)
);
CREATE INDEX IF NOT EXISTS ix_supplier_quotations_tenant_status ON supplier_quotations (tenant_id, status, received_at DESC);
CREATE INDEX IF NOT EXISTS ix_supplier_quotations_tenant_supplier ON supplier_quotations (tenant_id, supplier_id);

-- Supplier Quotation Items
CREATE TABLE IF NOT EXISTS supplier_quotation_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    quotation_id UUID NOT NULL REFERENCES supplier_quotations(id) ON DELETE CASCADE,
    material_code VARCHAR(60) NOT NULL,
    description VARCHAR(240) NOT NULL,
    unit_of_measure VARCHAR(20) NOT NULL DEFAULT 'SQM',
    quoted_qty NUMERIC(12, 3) NOT NULL CHECK (quoted_qty > 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    lead_time_days INTEGER,
    line_number INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_supplier_quotation_items_quot ON supplier_quotation_items (quotation_id);

-- Goods Receipt Notes (GRN)
CREATE TABLE IF NOT EXISTS goods_receipt_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    grn_number VARCHAR(40) NOT NULL,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE SET NULL,
    received_by UUID NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED'
        CHECK (status IN ('RECEIVED', 'INSPECTION_PENDING', 'INSPECTION_COMPLETE', 'DISPUTED', 'CLOSED')),
    carrier VARCHAR(80),
    delivery_note_ref VARCHAR(80),
    notes TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_goods_receipt_notes_tenant_number UNIQUE (tenant_id, grn_number)
);
CREATE INDEX IF NOT EXISTS ix_goods_receipt_notes_tenant_status ON goods_receipt_notes (tenant_id, status, received_at DESC);
CREATE INDEX IF NOT EXISTS ix_goods_receipt_notes_tenant_po ON goods_receipt_notes (tenant_id, purchase_order_id);

-- GRN Items
CREATE TABLE IF NOT EXISTS grn_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    grn_id UUID NOT NULL REFERENCES goods_receipt_notes(id) ON DELETE CASCADE,
    purchase_order_item_id UUID NOT NULL REFERENCES purchase_order_items(id) ON DELETE RESTRICT,
    material_code VARCHAR(60) NOT NULL,
    received_qty NUMERIC(12, 3) NOT NULL CHECK (received_qty > 0),
    accepted_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (accepted_qty >= 0),
    rejected_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
    unit_of_measure VARCHAR(20) NOT NULL DEFAULT 'SQM',
    batch_no VARCHAR(40),
    notes TEXT
);
CREATE INDEX IF NOT EXISTS ix_grn_items_grn ON grn_items (grn_id);
CREATE INDEX IF NOT EXISTS ix_grn_items_po_item ON grn_items (purchase_order_item_id);

-- Incoming Inspections
CREATE TABLE IF NOT EXISTS incoming_inspections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    inspection_number VARCHAR(40) NOT NULL,
    grn_id UUID NOT NULL REFERENCES goods_receipt_notes(id) ON DELETE RESTRICT,
    grn_item_id UUID NOT NULL REFERENCES grn_items(id) ON DELETE RESTRICT,
    inspected_by UUID NOT NULL,
    inspected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'IN_PROGRESS', 'PASSED', 'FAILED', 'CONDITIONAL')),
    sampled_qty NUMERIC(12, 3) NOT NULL CHECK (sampled_qty > 0),
    passed_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (passed_qty >= 0),
    failed_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (failed_qty >= 0),
    defect_codes TEXT,
    remarks TEXT,
    requires_rework BOOLEAN NOT NULL DEFAULT false,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_incoming_inspections_tenant_number UNIQUE (tenant_id, inspection_number)
);
CREATE INDEX IF NOT EXISTS ix_incoming_inspections_tenant_status ON incoming_inspections (tenant_id, status, inspected_at DESC);
CREATE INDEX IF NOT EXISTS ix_incoming_inspections_grn ON incoming_inspections (grn_id);

-- Supplier Invoices
CREATE TABLE IF NOT EXISTS supplier_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    invoice_number VARCHAR(40) NOT NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
    grn_id UUID REFERENCES goods_receipt_notes(id) ON DELETE SET NULL,
    invoice_date DATE NOT NULL,
    due_date DATE,
    currency_code VARCHAR(10) NOT NULL DEFAULT 'USD',
    total_amount NUMERIC(14, 2) NOT NULL CHECK (total_amount >= 0),
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'MATCHED', 'DISPUTED', 'APPROVED', 'PAID', 'CANCELLED')),
    match_status VARCHAR(20) NOT NULL DEFAULT 'UNMATCHED'
        CHECK (match_status IN ('UNMATCHED', 'TWO_WAY_MATCH', 'THREE_WAY_MATCH', 'EXCEPTION')),
    notes TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_supplier_invoices_tenant_number UNIQUE (tenant_id, invoice_number)
);
CREATE INDEX IF NOT EXISTS ix_supplier_invoices_tenant_status ON supplier_invoices (tenant_id, status, invoice_date DESC);
CREATE INDEX IF NOT EXISTS ix_supplier_invoices_tenant_supplier ON supplier_invoices (tenant_id, supplier_id);
CREATE INDEX IF NOT EXISTS ix_supplier_invoices_po ON supplier_invoices (purchase_order_id);
CREATE INDEX IF NOT EXISTS ix_supplier_invoices_grn ON supplier_invoices (grn_id);

-- Purchase Returns
CREATE TABLE IF NOT EXISTS purchase_returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    return_number VARCHAR(40) NOT NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    grn_id UUID REFERENCES goods_receipt_notes(id) ON DELETE SET NULL,
    purchase_order_id UUID REFERENCES purchase_orders(id) ON DELETE SET NULL,
    return_type VARCHAR(20) NOT NULL
        CHECK (return_type IN ('QUALITY', 'WRONG_ITEM', 'EXCESS_QTY', 'DAMAGED', 'OTHER')),
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'IN_TRANSIT', 'RECEIVED_BY_SUPPLIER', 'CREDIT_NOTED', 'CLOSED')),
    return_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_credit_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (expected_credit_amount >= 0),
    actual_credit_amount NUMERIC(14, 2),
    carrier VARCHAR(80),
    tracking_number VARCHAR(80),
    notes TEXT,
    created_by UUID NOT NULL,
    approved_by UUID,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_purchase_returns_tenant_number UNIQUE (tenant_id, return_number)
);
CREATE INDEX IF NOT EXISTS ix_purchase_returns_tenant_status ON purchase_returns (tenant_id, status, return_date DESC);
CREATE INDEX IF NOT EXISTS ix_purchase_returns_tenant_supplier ON purchase_returns (tenant_id, supplier_id);

-- Purchase Return Items
CREATE TABLE IF NOT EXISTS purchase_return_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    return_id UUID NOT NULL REFERENCES purchase_returns(id) ON DELETE CASCADE,
    grn_item_id UUID REFERENCES grn_items(id) ON DELETE SET NULL,
    po_item_id UUID REFERENCES purchase_order_items(id) ON DELETE SET NULL,
    material_code VARCHAR(60) NOT NULL,
    description VARCHAR(240) NOT NULL,
    unit_of_measure VARCHAR(20) NOT NULL DEFAULT 'SQM',
    return_qty NUMERIC(12, 3) NOT NULL CHECK (return_qty > 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0),
    reason_code VARCHAR(40),
    reason_description TEXT,
    line_number INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_purchase_return_items_return ON purchase_return_items (return_id);
