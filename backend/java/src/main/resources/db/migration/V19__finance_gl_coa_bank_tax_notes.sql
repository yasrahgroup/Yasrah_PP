-- V19: Complete Finance & Accounts (Chart of Accounts, General Ledger, Journal Entries,
--      Bank Reconciliation, Credit/Debit Notes, VAT Returns, AP Payments, Country-Configurable Tax)

-- 1. Country-configurable tax fields on finance_settings, invoices, expenses, supplier_invoices
ALTER TABLE finance_settings ADD COLUMN IF NOT EXISTS country_code VARCHAR(10) NOT NULL DEFAULT 'AE';
ALTER TABLE finance_settings ADD COLUMN IF NOT EXISTS tax_code VARCHAR(40) NOT NULL DEFAULT 'VAT_5';

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS country_code VARCHAR(10) NOT NULL DEFAULT 'AE';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS tax_code VARCHAR(40) NOT NULL DEFAULT 'VAT_5';
ALTER TABLE invoices DROP CONSTRAINT IF EXISTS invoices_tax_treatment_check;
ALTER TABLE invoices ADD CONSTRAINT invoices_tax_treatment_check
    CHECK (tax_treatment IN ('STANDARD', 'STANDARD_5', 'ZERO_RATED', 'EXEMPT', 'REVERSE_CHARGE'));

ALTER TABLE expenses ADD COLUMN IF NOT EXISTS country_code VARCHAR(10) NOT NULL DEFAULT 'AE';
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS tax_code VARCHAR(40) NOT NULL DEFAULT 'VAT_5';

ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS paid_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS tax_code VARCHAR(40);
ALTER TABLE supplier_invoices ADD COLUMN IF NOT EXISTS country_code VARCHAR(10);

-- Seed additional country tax configurations for multi-country configurability
INSERT INTO tax_configurations (tenant_id, tax_code, tax_name, country_code, rate_percent, is_default, active)
VALUES
    ('00000000-0000-0000-0000-000000000001', 'KSA_VAT_15', 'Saudi Arabia Standard VAT (15%)', 'SA', 15.00, false, true),
    ('00000000-0000-0000-0000-000000000001', 'UK_VAT_20', 'United Kingdom Standard VAT (20%)', 'GB', 20.00, false, true),
    ('00000000-0000-0000-0000-000000000001', 'IN_GST_18', 'India GST Standard (18%)', 'IN', 18.00, false, true),
    ('00000000-0000-0000-0000-000000000001', 'ZERO_0', 'Zero-Rated / Tax Exempt (0%)', 'GLOBAL', 0.00, false, true)
ON CONFLICT (tenant_id, tax_code) DO NOTHING;

-- 2. Chart of Accounts
CREATE TABLE IF NOT EXISTS chart_of_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    account_code VARCHAR(30) NOT NULL,
    name VARCHAR(160) NOT NULL,
    account_type VARCHAR(20) NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
    sub_type VARCHAR(40),
    parent_id UUID REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    is_system BOOLEAN NOT NULL DEFAULT false,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_coa_tenant_code UNIQUE (tenant_id, account_code)
);
CREATE INDEX IF NOT EXISTS ix_coa_tenant_type ON chart_of_accounts (tenant_id, account_type);

-- 3. Journal Entries & Lines (General Ledger)
CREATE TABLE IF NOT EXISTS journal_entries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    entry_no VARCHAR(50) NOT NULL,
    entry_date DATE NOT NULL,
    reference_type VARCHAR(40),
    reference_id UUID,
    description TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'POSTED' CHECK (status IN ('DRAFT', 'POSTED', 'REVERSED')),
    total_debit NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    total_credit NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_journal_entries_tenant_no UNIQUE (tenant_id, entry_no)
);
CREATE INDEX IF NOT EXISTS ix_journal_entries_tenant_date ON journal_entries (tenant_id, entry_date DESC);

CREATE TABLE IF NOT EXISTS journal_entry_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    journal_entry_id UUID NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    account_id UUID NOT NULL REFERENCES chart_of_accounts(id) ON DELETE RESTRICT,
    description VARCHAR(255),
    debit NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    credit NUMERIC(14, 2) NOT NULL DEFAULT 0.00
);
CREATE INDEX IF NOT EXISTS ix_journal_entry_lines_entry ON journal_entry_lines (journal_entry_id);
CREATE INDEX IF NOT EXISTS ix_journal_entry_lines_account ON journal_entry_lines (tenant_id, account_id);

-- 4. Bank Accounts & Bank Reconciliation
CREATE TABLE IF NOT EXISTS bank_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    account_name VARCHAR(160) NOT NULL,
    bank_name VARCHAR(160) NOT NULL,
    account_number VARCHAR(80) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    gl_account_id UUID REFERENCES chart_of_accounts(id) ON DELETE SET NULL,
    current_balance NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_bank_accounts_tenant ON bank_accounts (tenant_id, active);

CREATE TABLE IF NOT EXISTS bank_statement_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    bank_account_id UUID NOT NULL REFERENCES bank_accounts(id) ON DELETE CASCADE,
    statement_date DATE NOT NULL,
    description VARCHAR(255) NOT NULL,
    reference_no VARCHAR(100),
    amount NUMERIC(14, 2) NOT NULL,
    line_type VARCHAR(20) NOT NULL CHECK (line_type IN ('DEBIT', 'CREDIT')),
    reconciled BOOLEAN NOT NULL DEFAULT false,
    matched_journal_line_id UUID REFERENCES journal_entry_lines(id) ON DELETE SET NULL,
    reconciled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_bank_stmt_lines_account ON bank_statement_lines (tenant_id, bank_account_id, reconciled);

-- 5. Credit & Debit Notes
CREATE TABLE IF NOT EXISTS credit_debit_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    note_no VARCHAR(50) NOT NULL,
    note_type VARCHAR(20) NOT NULL CHECK (note_type IN ('CREDIT_NOTE', 'DEBIT_NOTE')),
    party_type VARCHAR(20) NOT NULL CHECK (party_type IN ('CUSTOMER', 'SUPPLIER')),
    party_id UUID NOT NULL,
    party_name VARCHAR(180),
    invoice_id UUID,
    issue_date DATE NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    tax_code VARCHAR(40),
    tax_rate NUMERIC(5, 2) NOT NULL DEFAULT 0.00,
    subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    reason TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ISSUED', 'APPLIED', 'CANCELLED')),
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_credit_debit_notes_tenant_no UNIQUE (tenant_id, note_no)
);
CREATE INDEX IF NOT EXISTS ix_credit_debit_notes_tenant ON credit_debit_notes (tenant_id, note_type, status);

-- 6. VAT Returns (Filed History)
CREATE TABLE IF NOT EXISTS vat_returns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    return_no VARCHAR(50) NOT NULL,
    period_from DATE NOT NULL,
    period_to DATE NOT NULL,
    country_code VARCHAR(10) NOT NULL DEFAULT 'AE',
    tax_code VARCHAR(40) NOT NULL DEFAULT 'VAT_5',
    total_sales NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    output_vat NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    total_purchases NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    input_vat NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    net_vat_payable NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'FILED', 'PAID')),
    filed_at TIMESTAMPTZ,
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_vat_returns_tenant_no UNIQUE (tenant_id, return_no)
);
CREATE INDEX IF NOT EXISTS ix_vat_returns_tenant ON vat_returns (tenant_id, period_to DESC);

-- 7. Accounts Payable Payments
CREATE TABLE IF NOT EXISTS ap_payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    payment_no VARCHAR(50) NOT NULL,
    supplier_invoice_id UUID NOT NULL REFERENCES supplier_invoices(id) ON DELETE CASCADE,
    amount NUMERIC(14, 2) NOT NULL,
    payment_date DATE NOT NULL,
    payment_method VARCHAR(30) NOT NULL DEFAULT 'BANK_TRANSFER' CHECK (payment_method IN ('BANK_TRANSFER', 'CHEQUE', 'CASH', 'CARD')),
    reference_no VARCHAR(100),
    notes TEXT,
    recorded_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_ap_payments_tenant_no UNIQUE (tenant_id, payment_no)
);
CREATE INDEX IF NOT EXISTS ix_ap_payments_invoice ON ap_payments (tenant_id, supplier_invoice_id);
