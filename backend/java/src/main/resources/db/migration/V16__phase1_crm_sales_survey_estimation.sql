-- Phase 1: 7.2 CRM, 7.3 Sales Management, 7.4 Site Survey & Measurement, 7.5 Estimation & Costing (VAT 5% default)

-- ============================================================
-- 7.2 CRM & Customer Management
-- ============================================================
ALTER TABLE customers ADD COLUMN IF NOT EXISTS classification VARCHAR(40) NOT NULL DEFAULT 'STANDARD';
ALTER TABLE customers ADD COLUMN IF NOT EXISTS industry VARCHAR(80);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS trn_number VARCHAR(50);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS email VARCHAR(180);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS phone VARCHAR(50);
ALTER TABLE customers ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS credit_limit NUMERIC(14, 2) NOT NULL DEFAULT 0;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS payment_terms_days INTEGER NOT NULL DEFAULT 30;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS notes TEXT;

CREATE TABLE IF NOT EXISTS customer_contacts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    full_name VARCHAR(160) NOT NULL,
    designation VARCHAR(100),
    email VARCHAR(180),
    phone VARCHAR(50),
    is_primary BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_customer_contacts_customer ON customer_contacts (tenant_id, customer_id);

CREATE TABLE IF NOT EXISTS crm_leads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    lead_no VARCHAR(40) NOT NULL,
    company_name VARCHAR(180) NOT NULL,
    contact_name VARCHAR(160) NOT NULL,
    email VARCHAR(180),
    phone VARCHAR(50),
    source VARCHAR(60) NOT NULL DEFAULT 'DIRECT',
    classification VARCHAR(40) NOT NULL DEFAULT 'COMMERCIAL',
    status VARCHAR(30) NOT NULL DEFAULT 'NEW'
        CHECK (status IN ('NEW', 'CONTACTED', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST')),
    estimated_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
    assigned_to VARCHAR(160),
    converted_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_crm_leads_tenant_no UNIQUE (tenant_id, lead_no)
);
CREATE INDEX IF NOT EXISTS ix_crm_leads_tenant_status ON crm_leads (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS crm_enquiries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    enquiry_no VARCHAR(40) NOT NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    lead_id UUID REFERENCES crm_leads(id) ON DELETE SET NULL,
    subject VARCHAR(220) NOT NULL,
    description TEXT,
    priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    status VARCHAR(30) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'IN_PROGRESS', 'QUOTED', 'CLOSED')),
    assigned_to VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_crm_enquiries_tenant_no UNIQUE (tenant_id, enquiry_no)
);
CREATE INDEX IF NOT EXISTS ix_crm_enquiries_tenant ON crm_enquiries (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS crm_follow_ups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
    lead_id UUID REFERENCES crm_leads(id) ON DELETE CASCADE,
    enquiry_id UUID REFERENCES crm_enquiries(id) ON DELETE CASCADE,
    follow_up_type VARCHAR(30) NOT NULL DEFAULT 'CALL' CHECK (follow_up_type IN ('CALL', 'EMAIL', 'MEETING', 'SITE_VISIT')),
    scheduled_at TIMESTAMPTZ NOT NULL,
    completed_at TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'CANCELLED')),
    outcome TEXT,
    notes TEXT,
    created_by VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_crm_follow_ups_tenant ON crm_follow_ups (tenant_id, status, scheduled_at);

CREATE TABLE IF NOT EXISTS crm_communications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    customer_id UUID REFERENCES customers(id) ON DELETE CASCADE,
    lead_id UUID REFERENCES crm_leads(id) ON DELETE CASCADE,
    channel VARCHAR(30) NOT NULL DEFAULT 'EMAIL' CHECK (channel IN ('EMAIL', 'PHONE', 'WHATSAPP', 'MEETING', 'PORTAL')),
    direction VARCHAR(20) NOT NULL DEFAULT 'OUTBOUND' CHECK (direction IN ('INBOUND', 'OUTBOUND')),
    subject VARCHAR(220) NOT NULL,
    summary TEXT,
    logged_by VARCHAR(160),
    logged_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_crm_communications_customer ON crm_communications (tenant_id, customer_id, logged_at DESC);

CREATE TABLE IF NOT EXISTS crm_documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    document_type VARCHAR(60) NOT NULL DEFAULT 'TRADE_LICENSE',
    title VARCHAR(200) NOT NULL,
    file_url TEXT NOT NULL,
    uploaded_by VARCHAR(160),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_crm_documents_customer ON crm_documents (tenant_id, customer_id);

-- ============================================================
-- 7.4 Site Survey & Measurement
-- ============================================================
CREATE TABLE IF NOT EXISTS site_surveys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    survey_no VARCHAR(40) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    site_name VARCHAR(200) NOT NULL,
    site_address TEXT,
    site_contact_name VARCHAR(160),
    site_contact_phone VARCHAR(50),
    scheduled_date TIMESTAMPTZ,
    assigned_to VARCHAR(160),
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED'
        CHECK (status IN ('SCHEDULED', 'IN_PROGRESS', 'SUBMITTED', 'VERIFIED', 'APPROVED', 'REVISION_REQUIRED')),
    current_revision INTEGER NOT NULL DEFAULT 1,
    verified_by VARCHAR(160),
    verified_at TIMESTAMPTZ,
    approved_by VARCHAR(160),
    approved_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_site_surveys_tenant_no UNIQUE (tenant_id, survey_no)
);
CREATE INDEX IF NOT EXISTS ix_site_surveys_tenant ON site_surveys (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS site_survey_openings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    survey_id UUID NOT NULL REFERENCES site_surveys(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL DEFAULT 1,
    opening_code VARCHAR(60) NOT NULL,
    floor_location VARCHAR(120),
    width NUMERIC(10, 2) NOT NULL CHECK (width > 0),
    height NUMERIC(10, 2) NOT NULL CHECK (height > 0),
    unit VARCHAR(10) NOT NULL DEFAULT 'MM' CHECK (unit IN ('MM', 'CM', 'M', 'INCH', 'FT')),
    thickness_mm NUMERIC(6, 2) NOT NULL DEFAULT 10.0,
    glass_type VARCHAR(80) NOT NULL DEFAULT 'TEMPERED_CLEAR',
    glass_spec TEXT,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    area_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0,
    area_sqft NUMERIC(12, 4) NOT NULL DEFAULT 0,
    drawing_url TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_site_survey_openings_survey ON site_survey_openings (survey_id, revision);

CREATE TABLE IF NOT EXISTS site_survey_attachments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    survey_id UUID NOT NULL REFERENCES site_surveys(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL,
    file_type VARCHAR(60) NOT NULL DEFAULT 'DRAWING',
    file_url TEXT NOT NULL,
    uploaded_by VARCHAR(160),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_site_survey_attachments_survey ON site_survey_attachments (survey_id);

-- ============================================================
-- 7.5 Estimation & Costing (Configurable Tax & Costing)
-- ============================================================
CREATE TABLE IF NOT EXISTS tax_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    tax_code VARCHAR(40) NOT NULL,
    tax_name VARCHAR(120) NOT NULL,
    country_code VARCHAR(10) NOT NULL DEFAULT 'AE',
    rate_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    is_default BOOLEAN NOT NULL DEFAULT false,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_tax_config_tenant_code UNIQUE (tenant_id, tax_code)
);

INSERT INTO tax_configurations (tenant_id, tax_code, tax_name, country_code, rate_percent, is_default, active)
VALUES ('00000000-0000-0000-0000-000000000001', 'VAT_5', 'Standard VAT (5%)', 'AE', 5.00, true, true)
ON CONFLICT (tenant_id, tax_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS estimation_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    estimation_no VARCHAR(40) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    survey_id UUID REFERENCES site_surveys(id) ON DELETE SET NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'QUOTED')),
    currency_code VARCHAR(10) NOT NULL DEFAULT 'AED',
    total_area_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0,
    total_area_sqft NUMERIC(12, 4) NOT NULL DEFAULT 0,
    sheet_width_mm NUMERIC(10, 2) NOT NULL DEFAULT 3210,
    sheet_height_mm NUMERIC(10, 2) NOT NULL DEFAULT 2250,
    wastage_percent NUMERIC(5, 2) NOT NULL DEFAULT 8.00,
    yield_percent NUMERIC(5, 2) NOT NULL DEFAULT 92.00,
    material_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    labor_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    processing_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tempering_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    lamination_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    igu_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    packing_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    transport_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    installation_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    overhead_cost NUMERIC(14, 2) NOT NULL DEFAULT 0,
    margin_percent NUMERIC(5, 2) NOT NULL DEFAULT 20.00,
    discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0,
    tax_code VARCHAR(40) NOT NULL DEFAULT 'VAT_5',
    tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    final_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    formula_config_json TEXT,
    notes TEXT,
    created_by VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_estimation_records_tenant_no UNIQUE (tenant_id, estimation_no)
);
CREATE INDEX IF NOT EXISTS ix_estimation_records_tenant ON estimation_records (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS estimation_record_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    estimation_id UUID NOT NULL REFERENCES estimation_records(id) ON DELETE CASCADE,
    line_no INTEGER NOT NULL DEFAULT 1,
    description VARCHAR(240) NOT NULL,
    glass_type VARCHAR(80) NOT NULL DEFAULT 'TEMPERED_CLEAR',
    thickness_mm NUMERIC(6, 2) NOT NULL DEFAULT 10.0,
    width_mm NUMERIC(10, 2) NOT NULL CHECK (width_mm > 0),
    height_mm NUMERIC(10, 2) NOT NULL CHECK (height_mm > 0),
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    area_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0,
    area_sqft NUMERIC(12, 4) NOT NULL DEFAULT 0,
    unit_rate_per_m2 NUMERIC(12, 2) NOT NULL DEFAULT 0,
    tempering_rate_per_m2 NUMERIC(12, 2) NOT NULL DEFAULT 0,
    lamination_rate_per_m2 NUMERIC(12, 2) NOT NULL DEFAULT 0,
    igu_rate_per_m2 NUMERIC(12, 2) NOT NULL DEFAULT 0,
    processing_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    labor_cost NUMERIC(12, 2) NOT NULL DEFAULT 0,
    line_total NUMERIC(14, 2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_estimation_record_items_est ON estimation_record_items (estimation_id);

-- ============================================================
-- 7.3 Sales Management (Enquiries, Quotations, Sales Orders)
-- ============================================================
CREATE TABLE IF NOT EXISTS sales_enquiries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    enquiry_no VARCHAR(40) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    crm_enquiry_id UUID REFERENCES crm_enquiries(id) ON DELETE SET NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'NEW'
        CHECK (status IN ('NEW', 'SURVEY_PENDING', 'ESTIMATED', 'QUOTED', 'WON', 'LOST')),
    required_by_date DATE,
    product_requirements TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_sales_enquiries_tenant_no UNIQUE (tenant_id, enquiry_no)
);
CREATE INDEX IF NOT EXISTS ix_sales_enquiries_tenant ON sales_enquiries (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS quotations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    quotation_no VARCHAR(40) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    sales_enquiry_id UUID REFERENCES sales_enquiries(id) ON DELETE SET NULL,
    estimation_id UUID REFERENCES estimation_records(id) ON DELETE SET NULL,
    revision_no INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT', 'ACCEPTED', 'REJECTED', 'CONVERTED')),
    currency_code VARCHAR(10) NOT NULL DEFAULT 'AED',
    subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    valid_until DATE,
    customer_po_number VARCHAR(80),
    customer_po_date DATE,
    approved_by VARCHAR(160),
    approved_at TIMESTAMPTZ,
    notes TEXT,
    created_by VARCHAR(160),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_quotations_tenant_no UNIQUE (tenant_id, quotation_no)
);
CREATE INDEX IF NOT EXISTS ix_quotations_tenant ON quotations (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS quotation_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    quotation_id UUID NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    revision_no INTEGER NOT NULL DEFAULT 1,
    line_no INTEGER NOT NULL DEFAULT 1,
    description VARCHAR(240) NOT NULL,
    glass_type VARCHAR(80),
    thickness_mm NUMERIC(6, 2),
    width_mm NUMERIC(10, 2),
    height_mm NUMERIC(10, 2),
    area_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    unit_price NUMERIC(12, 2) NOT NULL DEFAULT 0,
    line_total NUMERIC(14, 2) NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ix_quotation_items_quote ON quotation_items (quotation_id, revision_no);

CREATE TABLE IF NOT EXISTS sales_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    sales_order_no VARCHAR(40) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    quotation_id UUID REFERENCES quotations(id) ON DELETE SET NULL,
    customer_po_number VARCHAR(80),
    status VARCHAR(30) NOT NULL DEFAULT 'CONFIRMED'
        CHECK (status IN ('DRAFT', 'CONFIRMED', 'AMENDED', 'IN_PRODUCTION', 'COMPLETED', 'CANCELLED')),
    currency_code VARCHAR(10) NOT NULL DEFAULT 'AED',
    subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    tax_percent NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0,
    delivery_date DATE,
    amendment_count INTEGER NOT NULL DEFAULT 0,
    production_order_id UUID REFERENCES production_orders(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_sales_orders_tenant_no UNIQUE (tenant_id, sales_order_no)
);
CREATE INDEX IF NOT EXISTS ix_sales_orders_tenant ON sales_orders (tenant_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS sales_order_amendments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    sales_order_id UUID NOT NULL REFERENCES sales_orders(id) ON DELETE CASCADE,
    amendment_no INTEGER NOT NULL,
    reason TEXT NOT NULL,
    previous_total NUMERIC(14, 2) NOT NULL,
    new_total NUMERIC(14, 2) NOT NULL,
    amended_by VARCHAR(160),
    amended_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_sales_order_amendments_so ON sales_order_amendments (sales_order_id);
