-- Phase 3: 7.1 Subscription Persistence, 7.12 Packing & Dispatch, 7.13 Installation & Project Management,
--          7.14 Finance & Accounts (VAT 5%), 7.15 Reporting & Analytics

-- 7.1 Subscription Persistence: Extend tenant_subscriptions
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS billing_cycle VARCHAR(20) NOT NULL DEFAULT 'ANNUAL';
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS monthly_price NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS currency VARCHAR(10) NOT NULL DEFAULT 'AED';
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS auto_renew BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

-- 7.12 Packing & Dispatch: Dispatch Notes & Dispatch Note Items
CREATE TABLE IF NOT EXISTS dispatch_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    dispatch_no VARCHAR(50) NOT NULL,
    customer_id UUID,
    project_id UUID,
    sales_order_id UUID,
    job_card_id UUID,
    vehicle_no VARCHAR(60),
    driver_name VARCHAR(120),
    driver_phone VARCHAR(40),
    delivery_address TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PACKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED')),
    total_qty INTEGER NOT NULL DEFAULT 0,
    total_area_m2 NUMERIC(12, 3) NOT NULL DEFAULT 0,
    dispatched_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    received_by VARCHAR(120),
    pod_notes TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_dispatch_notes_tenant_no UNIQUE (tenant_id, dispatch_no)
);
CREATE INDEX IF NOT EXISTS ix_dispatch_notes_tenant ON dispatch_notes (tenant_id, status);

CREATE TABLE IF NOT EXISTS dispatch_note_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    dispatch_note_id UUID NOT NULL REFERENCES dispatch_notes(id) ON DELETE CASCADE,
    packing_batch_id UUID,
    job_card_id UUID,
    rack_no VARCHAR(60),
    description VARCHAR(255) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    area_m2 NUMERIC(12, 3) NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_dispatch_note_items_note ON dispatch_note_items (dispatch_note_id);

-- 7.13 Installation & Project Management: Extend projects & add teams, tasks, snags
ALTER TABLE projects ADD COLUMN IF NOT EXISTS status VARCHAR(30) NOT NULL DEFAULT 'PLANNING';
ALTER TABLE projects ADD COLUMN IF NOT EXISTS site_address TEXT;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS project_manager VARCHAR(120);
ALTER TABLE projects ADD COLUMN IF NOT EXISTS start_date DATE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS target_date DATE;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS budget_amount NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE projects ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE TABLE IF NOT EXISTS installation_teams (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    team_code VARCHAR(40) NOT NULL,
    name VARCHAR(140) NOT NULL,
    supervisor_name VARCHAR(120),
    supervisor_phone VARCHAR(40),
    member_count INTEGER NOT NULL DEFAULT 1,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_installation_teams_tenant_code UNIQUE (tenant_id, team_code)
);

CREATE TABLE IF NOT EXISTS installation_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    team_id UUID REFERENCES installation_teams(id) ON DELETE SET NULL,
    title VARCHAR(180) NOT NULL,
    zone_or_floor VARCHAR(100),
    planned_date DATE,
    completed_date DATE,
    progress_pct INTEGER NOT NULL DEFAULT 0,
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'BLOCKED')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_installation_tasks_project ON installation_tasks (tenant_id, project_id);

CREATE TABLE IF NOT EXISTS project_snags (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    snag_no VARCHAR(40) NOT NULL,
    title VARCHAR(180) NOT NULL,
    location VARCHAR(140),
    severity VARCHAR(20) NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'VERIFIED')),
    assigned_team_id UUID REFERENCES installation_teams(id) ON DELETE SET NULL,
    reported_by VARCHAR(120),
    resolution_notes TEXT,
    resolved_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_project_snags_project ON project_snags (tenant_id, project_id);

-- 7.14 Finance & Accounts with VAT 5%
CREATE TABLE IF NOT EXISTS finance_settings (
    tenant_id UUID PRIMARY KEY REFERENCES tenants(id) ON DELETE CASCADE,
    trn_number VARCHAR(30),
    default_currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'TAX-INV-',
    payment_terms_days INTEGER NOT NULL DEFAULT 30,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    invoice_no VARCHAR(50) NOT NULL,
    customer_id UUID NOT NULL,
    customer_name VARCHAR(180),
    customer_trn VARCHAR(30),
    project_id UUID,
    sales_order_id UUID,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    tax_treatment VARCHAR(30) NOT NULL DEFAULT 'STANDARD_5' CHECK (tax_treatment IN ('STANDARD_5', 'ZERO_RATED', 'EXEMPT', 'REVERSE_CHARGE')),
    vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    vat_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED')),
    notes TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_invoices_tenant_no UNIQUE (tenant_id, invoice_no)
);
CREATE INDEX IF NOT EXISTS ix_invoices_tenant_status ON invoices (tenant_id, status);

CREATE TABLE IF NOT EXISTS invoice_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    description VARCHAR(255) NOT NULL,
    quantity NUMERIC(12, 2) NOT NULL DEFAULT 1.00,
    unit_price NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    vat_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    line_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS ix_invoice_items_invoice ON invoice_items (invoice_id);

CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    payment_no VARCHAR(50) NOT NULL,
    invoice_id UUID NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    amount NUMERIC(14, 2) NOT NULL,
    payment_date DATE NOT NULL,
    payment_method VARCHAR(30) NOT NULL DEFAULT 'BANK_TRANSFER' CHECK (payment_method IN ('BANK_TRANSFER', 'CHEQUE', 'CASH', 'CARD')),
    reference_no VARCHAR(100),
    notes TEXT,
    recorded_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_payments_tenant_no UNIQUE (tenant_id, payment_no)
);
CREATE INDEX IF NOT EXISTS ix_payments_invoice ON payments (tenant_id, invoice_id);

CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    expense_no VARCHAR(50) NOT NULL,
    category VARCHAR(60) NOT NULL,
    vendor_name VARCHAR(180) NOT NULL,
    vendor_trn VARCHAR(30),
    project_id UUID,
    expense_date DATE NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    amount_excl_vat NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    vat_rate NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    vat_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(30) NOT NULL DEFAULT 'RECORDED' CHECK (status IN ('RECORDED', 'APPROVED', 'PAID', 'CANCELLED')),
    notes TEXT,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_expenses_tenant_no UNIQUE (tenant_id, expense_no)
);
CREATE INDEX IF NOT EXISTS ix_expenses_tenant_date ON expenses (tenant_id, expense_date);

-- Ensure estimations supports soft delete column referenced by EstimationRepository
ALTER TABLE estimations ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;
