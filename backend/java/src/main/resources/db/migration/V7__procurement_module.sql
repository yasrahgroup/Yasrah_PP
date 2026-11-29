-- Procurement module tables: suppliers, purchase_orders, purchase_order_items
-- Enforces shared-schema multi-tenancy (tenant_id), referential integrity, and tenant-aware indexes.

CREATE TABLE IF NOT EXISTS suppliers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(180) NOT NULL,
    contact_email VARCHAR(160),
    phone VARCHAR(40),
    payment_terms VARCHAR(60) DEFAULT 'NET_30',
    active BOOLEAN NOT NULL DEFAULT true,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_suppliers_tenant_code UNIQUE (tenant_id, code)
);
CREATE INDEX IF NOT EXISTS ix_suppliers_tenant_active ON suppliers (tenant_id, active) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS purchase_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    po_number VARCHAR(40) NOT NULL,
    supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
    branch_code VARCHAR(40) NOT NULL DEFAULT 'MAIN',
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'RECEIVED', 'CANCELLED')),
    currency_code VARCHAR(10) NOT NULL DEFAULT 'USD',
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
    expected_delivery_date DATE,
    notes TEXT,
    created_by UUID,
    approved_by UUID,
    version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_purchase_orders_tenant_number UNIQUE (tenant_id, po_number)
);
CREATE INDEX IF NOT EXISTS ix_purchase_orders_tenant_status ON purchase_orders (tenant_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_purchase_orders_tenant_supplier ON purchase_orders (tenant_id, supplier_id);

CREATE TABLE IF NOT EXISTS purchase_order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
    material_code VARCHAR(60) NOT NULL,
    description VARCHAR(240) NOT NULL,
    unit_of_measure VARCHAR(20) NOT NULL DEFAULT 'SQM',
    ordered_qty NUMERIC(12, 3) NOT NULL CHECK (ordered_qty > 0),
    received_qty NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
    unit_price NUMERIC(12, 2) NOT NULL CHECK (unit_price >= 0)
);
CREATE INDEX IF NOT EXISTS ix_purchase_order_items_po ON purchase_order_items (purchase_order_id);
CREATE INDEX IF NOT EXISTS ix_purchase_order_items_tenant ON purchase_order_items (tenant_id);
