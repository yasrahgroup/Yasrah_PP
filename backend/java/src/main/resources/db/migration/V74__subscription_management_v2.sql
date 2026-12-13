-- V74: Commercial Subscription Management V2 — Complete Billing, Versioning,
--      Invoicing, Payment Gateways, Recurring Billing, Dunning, Metering,
--      Coupons, Tax, Notifications, Billing Profiles, and Financial Audit.
--
-- Non-destructive, idempotent, forward-only migration.
-- Preserves all existing subscription_plans, tenant_subscriptions,
-- subscription_payments, and tenant_subscription_history rows.
--
-- Rollback strategy: All new columns are additive/nullable or carry safe defaults,
-- and all new tables are self-contained under the subscription_* namespace.
-- Pre-deployment backup of subscription_* and tenant_subscriptions tables is
-- required prior to applying in production.

-- =====================================================================
-- 1. Extend subscription_plans & introduce immutable plan versions
-- =====================================================================

ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS display_name VARCHAR(160);
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS category VARCHAR(60) NOT NULL DEFAULT 'STANDARD';
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS visibility VARCHAR(20) NOT NULL DEFAULT 'PUBLIC';
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 100;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS recommended BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS effective_date TIMESTAMPTZ;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS pricing_model VARCHAR(30) NOT NULL DEFAULT 'FIXED';
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS billing_interval_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS setup_fee NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS introductory_price NUMERIC(12, 2);
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS introductory_cycles INTEGER DEFAULT 0;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS scheduled_price NUMERIC(12, 2);
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS scheduled_price_effective_at TIMESTAMPTZ;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS published_at TIMESTAMPTZ;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE subscription_plans ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_billing_cycle_check;
ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_billing_cycle_check
    CHECK (billing_cycle IN ('FREE', 'MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL', 'MULTI_YEAR', 'CUSTOM', 'ONE_TIME'));

ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_status_check;
ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_status_check
    CHECK (status IN ('DRAFT', 'PUBLISHED', 'ACTIVE', 'INACTIVE', 'ARCHIVED'));

ALTER TABLE subscription_plans DROP CONSTRAINT IF EXISTS subscription_plans_visibility_check;
ALTER TABLE subscription_plans ADD CONSTRAINT subscription_plans_visibility_check
    CHECK (visibility IN ('PUBLIC', 'PRIVATE'));

UPDATE subscription_plans
SET display_name = COALESCE(display_name, name),
    published_at = COALESCE(published_at, created_at),
    effective_date = COALESCE(effective_date, created_at)
WHERE display_name IS NULL OR published_at IS NULL;

-- Immutable published plan versions so edits never silently alter active subscriber contracts
CREATE TABLE IF NOT EXISTS subscription_plan_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL CHECK (version_number >= 1),
    status VARCHAR(20) NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('DRAFT', 'PUBLISHED', 'SUPERSEDED', 'ARCHIVED')),
    name VARCHAR(120) NOT NULL,
    display_name VARCHAR(160),
    billing_cycle VARCHAR(20) NOT NULL,
    billing_interval_count INTEGER NOT NULL DEFAULT 1,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    price NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (price >= 0),
    setup_fee NUMERIC(12, 2) NOT NULL DEFAULT 0.00 CHECK (setup_fee >= 0),
    introductory_price NUMERIC(12, 2),
    introductory_cycles INTEGER NOT NULL DEFAULT 0,
    pricing_model VARCHAR(30) NOT NULL DEFAULT 'FIXED',
    trial_eligible BOOLEAN NOT NULL DEFAULT false,
    trial_days INTEGER NOT NULL DEFAULT 0,
    features_snapshot_json TEXT NOT NULL DEFAULT '[]',
    quotas_snapshot_json TEXT NOT NULL DEFAULT '[]',
    change_summary VARCHAR(500),
    published_by UUID,
    published_by_username VARCHAR(120),
    published_at TIMESTAMPTZ,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (plan_id, version_number)
);

CREATE INDEX IF NOT EXISTS ix_plan_versions_plan_status ON subscription_plan_versions (plan_id, status);

-- Backfill immutable v1 snapshots for existing plans
INSERT INTO subscription_plan_versions (
    plan_id, version_number, status, name, display_name, billing_cycle, billing_interval_count,
    currency, price, setup_fee, pricing_model, trial_eligible, trial_days,
    features_snapshot_json, quotas_snapshot_json, change_summary, published_by_username, published_at, effective_from
)
SELECT
    p.id,
    p.version,
    'PUBLISHED',
    p.name,
    COALESCE(p.display_name, p.name),
    p.billing_cycle,
    COALESCE(p.billing_interval_count, 1),
    p.currency,
    p.price,
    COALESCE(p.setup_fee, 0.00),
    COALESCE(p.pricing_model, 'FIXED'),
    p.trial_eligible,
    p.trial_days,
    COALESCE((SELECT json_agg(f.feature_key ORDER BY f.feature_key)::text FROM subscription_plan_features f WHERE f.plan_id = p.id), '[]'),
    COALESCE((SELECT json_agg(json_build_object('quota_code', q.quota_code, 'quota_limit', q.quota_limit, 'description', q.description) ORDER BY q.quota_code)::text FROM subscription_plan_quotas q WHERE q.plan_id = p.id), '[]'),
    'Initial baseline version backfilled by V74',
    'system-migration',
    COALESCE(p.published_at, p.created_at),
    COALESCE(p.effective_date, p.created_at)
FROM subscription_plans p
WHERE NOT EXISTS (
    SELECT 1 FROM subscription_plan_versions v
    WHERE v.plan_id = p.id AND v.version_number = p.version
);

-- Extend subscription_plan_quotas with warning thresholds, enforcement & overage policies
ALTER TABLE subscription_plan_quotas ADD COLUMN IF NOT EXISTS warning_threshold_pct INTEGER NOT NULL DEFAULT 80;
ALTER TABLE subscription_plan_quotas ADD COLUMN IF NOT EXISTS enforcement_policy VARCHAR(20) NOT NULL DEFAULT 'HARD_BLOCK';
ALTER TABLE subscription_plan_quotas ADD COLUMN IF NOT EXISTS overage_unit_price NUMERIC(12, 4);
ALTER TABLE subscription_plan_quotas ADD COLUMN IF NOT EXISTS reset_period VARCHAR(20) NOT NULL DEFAULT 'NONE';

ALTER TABLE subscription_plan_quotas DROP CONSTRAINT IF EXISTS subscription_plan_quotas_enforcement_check;
ALTER TABLE subscription_plan_quotas ADD CONSTRAINT subscription_plan_quotas_enforcement_check
    CHECK (enforcement_policy IN ('HARD_BLOCK', 'SOFT_WARN', 'OVERAGE_BILL'));

-- =====================================================================
-- 2. Extend tenant_subscriptions for full commercial lifecycle
-- =====================================================================

ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS plan_version_id UUID REFERENCES subscription_plan_versions(id) ON DELETE RESTRICT;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS plan_version_number INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS billing_interval_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS scheduled_plan_code VARCHAR(40);
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS scheduled_plan_version_id UUID REFERENCES subscription_plan_versions(id) ON DELETE SET NULL;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS scheduled_plan_effective_at TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS grace_period_ends_at TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS applied_coupon_code VARCHAR(60);
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS tax_rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0.000;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS tax_inclusive BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS access_termination_policy VARCHAR(30) NOT NULL DEFAULT 'END_OF_PERIOD';
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS data_retention_days INTEGER NOT NULL DEFAULT 90;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS trial_extension_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS last_billed_period_key VARCHAR(64);
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS version_lock BIGINT NOT NULL DEFAULT 0;

ALTER TABLE tenant_subscriptions DROP CONSTRAINT IF EXISTS tenant_subscriptions_status_check;
ALTER TABLE tenant_subscriptions ADD CONSTRAINT tenant_subscriptions_status_check
    CHECK (status IN (
        'DRAFT', 'PENDING_ACTIVATION', 'TRIAL', 'ACTIVE', 'PAST_DUE',
        'SUSPENDED', 'CANCELLATION_SCHEDULED', 'CANCELLED', 'EXPIRED'
    ));

UPDATE tenant_subscriptions ts
SET plan_version_id = v.id,
    plan_version_number = v.version_number
FROM subscription_plan_versions v
WHERE ts.plan_version_id IS NULL
  AND ts.plan_id = v.plan_id
  AND v.version_number = (
      SELECT MAX(v2.version_number) FROM subscription_plan_versions v2 WHERE v2.plan_id = ts.plan_id
  );

-- =====================================================================
-- 3. Customer Billing Profiles (separate from tenant auth identity)
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscription_billing_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL UNIQUE REFERENCES tenants(id) ON DELETE CASCADE,
    legal_business_name VARCHAR(200) NOT NULL,
    billing_contact_name VARCHAR(160),
    billing_email VARCHAR(200) NOT NULL,
    billing_phone VARCHAR(50),
    address_line1 VARCHAR(255),
    address_line2 VARCHAR(255),
    city VARCHAR(100),
    state_province VARCHAR(100),
    postal_code VARCHAR(30),
    country_code VARCHAR(10) NOT NULL DEFAULT 'AE',
    tax_registration_number VARCHAR(80),
    tax_exempt BOOLEAN NOT NULL DEFAULT false,
    tax_exemption_reason VARCHAR(255),
    preferred_currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    invoice_delivery_mode VARCHAR(30) NOT NULL DEFAULT 'EMAIL_AND_PORTAL',
    payment_method_ref VARCHAR(160),
    payment_method_brand VARCHAR(40),
    payment_method_last4 VARCHAR(8),
    payment_method_exp VARCHAR(12),
    billing_preferences_json TEXT NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 4. Configurable Tax & Compliance Framework
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscription_tax_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tax_code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(140) NOT NULL,
    jurisdiction_country VARCHAR(10) NOT NULL,
    jurisdiction_state VARCHAR(40),
    category VARCHAR(40) NOT NULL DEFAULT 'SAAS_SUBSCRIPTION',
    rate_pct NUMERIC(6, 3) NOT NULL DEFAULT 0.000 CHECK (rate_pct >= 0 AND rate_pct <= 100),
    inclusive BOOLEAN NOT NULL DEFAULT false,
    components_json TEXT NOT NULL DEFAULT '[]',
    registration_number VARCHAR(80),
    active BOOLEAN NOT NULL DEFAULT true,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT now(),
    effective_until TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO subscription_tax_configs (tax_code, name, jurisdiction_country, category, rate_pct, inclusive, components_json, active)
VALUES
    ('AE-VAT-5', 'UAE Standard VAT (5%)', 'AE', 'SAAS_SUBSCRIPTION', 5.000, false, '[{"name":"UAE VAT","rate_pct":5.0}]', true),
    ('SA-VAT-15', 'Saudi Arabia VAT (15%)', 'SA', 'SAAS_SUBSCRIPTION', 15.000, false, '[{"name":"KSA VAT","rate_pct":15.0}]', true),
    ('IN-GST-18', 'India GST (18% CGST+SGST)', 'IN', 'SAAS_SUBSCRIPTION', 18.000, false, '[{"name":"CGST","rate_pct":9.0},{"name":"SGST","rate_pct":9.0}]', true),
    ('ZERO-EXEMPT', 'Zero-Rated / Tax Exempt', 'GLOBAL', 'EXEMPT', 0.000, false, '[]', true)
ON CONFLICT (tax_code) DO NOTHING;

-- =====================================================================
-- 5. Coupons & Discounts
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscription_coupons (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(60) NOT NULL UNIQUE,
    name VARCHAR(140) NOT NULL,
    description VARCHAR(500),
    discount_type VARCHAR(20) NOT NULL CHECK (discount_type IN ('PERCENTAGE', 'FIXED_AMOUNT')),
    discount_value NUMERIC(12, 2) NOT NULL CHECK (discount_value > 0),
    currency VARCHAR(10),
    applies_to VARCHAR(30) NOT NULL DEFAULT 'FIRST_INVOICE'
        CHECK (applies_to IN ('FIRST_INVOICE', 'RECURRING', 'TIME_LIMITED', 'RENEWAL')),
    duration_months INTEGER,
    applicable_plan_codes_json TEXT NOT NULL DEFAULT '[]',
    restricted_tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    max_redemptions INTEGER,
    current_redemptions INTEGER NOT NULL DEFAULT 0,
    min_purchase_amount NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    stackable BOOLEAN NOT NULL DEFAULT false,
    valid_from TIMESTAMPTZ NOT NULL DEFAULT now(),
    valid_until TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'PAUSED', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_coupon_redemptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    coupon_id UUID NOT NULL REFERENCES subscription_coupons(id) ON DELETE RESTRICT,
    coupon_code VARCHAR(60) NOT NULL,
    invoice_id UUID,
    discount_amount NUMERIC(12, 2) NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    redeemed_by UUID,
    redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, coupon_id, invoice_id)
);

-- =====================================================================
-- 6. Immutable Invoices, Invoice Lines, and Credit Notes
-- =====================================================================

CREATE SEQUENCE IF NOT EXISTS subscription_invoice_seq START 10001;

CREATE TABLE IF NOT EXISTS subscription_invoices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    invoice_number VARCHAR(60) NOT NULL UNIQUE,
    invoice_type VARCHAR(30) NOT NULL DEFAULT 'RECURRING'
        CHECK (invoice_type IN ('INITIAL', 'RECURRING', 'RENEWAL', 'UPGRADE', 'DOWNGRADE_CREDIT', 'ADJUSTMENT', 'OVERAGE')),
    status VARCHAR(25) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'FINALIZED', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID', 'UNCOLLECTIBLE')),
    plan_code VARCHAR(40),
    plan_version_number INTEGER,
    billing_period_start TIMESTAMPTZ,
    billing_period_end TIMESTAMPTZ,
    issue_date TIMESTAMPTZ NOT NULL DEFAULT now(),
    due_date TIMESTAMPTZ NOT NULL,
    finalized_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,
    voided_at TIMESTAMPTZ,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    subtotal NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    discount_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    tax_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    total_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    amount_paid NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    amount_due NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    coupon_code VARCHAR(60),
    tax_code VARCHAR(40),
    tax_breakdown_json TEXT NOT NULL DEFAULT '[]',
    billing_snapshot_json TEXT NOT NULL DEFAULT '{}',
    idempotency_key VARCHAR(160),
    notes TEXT,
    version_lock BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_sub_invoices_tenant_idempotency
    ON subscription_invoices (tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_sub_invoices_tenant_status ON subscription_invoices (tenant_id, status, due_date);

CREATE TABLE IF NOT EXISTS subscription_invoice_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES subscription_invoices(id) ON DELETE CASCADE,
    line_type VARCHAR(30) NOT NULL DEFAULT 'SUBSCRIPTION',
    description VARCHAR(300) NOT NULL,
    quantity NUMERIC(12, 4) NOT NULL DEFAULT 1,
    unit_price NUMERIC(14, 4) NOT NULL DEFAULT 0,
    discount_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    tax_amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    line_total NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    period_start TIMESTAMPTZ,
    period_end TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_credit_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES subscription_invoices(id) ON DELETE RESTRICT,
    credit_note_number VARCHAR(60) NOT NULL UNIQUE,
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    reason VARCHAR(500) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED', 'APPLIED', 'VOID')),
    issued_by UUID,
    issued_by_username VARCHAR(120),
    issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 7. Payments, Refunds, Gateways, and Webhooks
-- =====================================================================

ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS invoice_id UUID REFERENCES subscription_invoices(id) ON DELETE SET NULL;
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS payment_method VARCHAR(40) NOT NULL DEFAULT 'BANK_TRANSFER';
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS payment_source VARCHAR(30) NOT NULL DEFAULT 'MANUAL_RECORDED';
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS gateway_tx_ref VARCHAR(160);
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS reconciliation_status VARCHAR(30) NOT NULL DEFAULT 'PENDING';
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS reconciled_at TIMESTAMPTZ;
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS failure_category VARCHAR(40);
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(160);
ALTER TABLE subscription_payments ADD COLUMN IF NOT EXISTS metadata_json TEXT NOT NULL DEFAULT '{}';

CREATE UNIQUE INDEX IF NOT EXISTS ux_sub_payments_tenant_idempotency
    ON subscription_payments (tenant_id, idempotency_key) WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS subscription_refunds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    payment_id UUID NOT NULL REFERENCES subscription_payments(id) ON DELETE RESTRICT,
    invoice_id UUID REFERENCES subscription_invoices(id) ON DELETE SET NULL,
    refund_ref VARCHAR(80) NOT NULL UNIQUE,
    gateway VARCHAR(40) NOT NULL,
    gateway_refund_ref VARCHAR(160),
    amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    status VARCHAR(25) NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED')),
    reason VARCHAR(500),
    initiated_by UUID,
    initiated_by_username VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_gateway_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(40) NOT NULL UNIQUE,
    display_name VARCHAR(120) NOT NULL,
    mode VARCHAR(20) NOT NULL DEFAULT 'SANDBOX' CHECK (mode IN ('SANDBOX', 'PRODUCTION')),
    enabled BOOLEAN NOT NULL DEFAULT false,
    supported_currencies_json TEXT NOT NULL DEFAULT '["AED","USD","EUR","SAR","INR"]',
    supported_intervals_json TEXT NOT NULL DEFAULT '["MONTHLY","QUARTERLY","HALF_YEARLY","ANNUAL"]',
    public_key_hint VARCHAR(80),
    secret_env_var VARCHAR(120),
    webhook_secret_env_var VARCHAR(120),
    webhook_endpoint_path VARCHAR(200),
    last_tested_at TIMESTAMPTZ,
    last_test_status VARCHAR(30),
    config_metadata_json TEXT NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO subscription_gateway_configs (provider, display_name, mode, enabled, supported_currencies_json, supported_intervals_json, secret_env_var, webhook_secret_env_var, webhook_endpoint_path)
VALUES
    ('STRIPE', 'Stripe Billing Gateway', 'SANDBOX', true, '["AED","USD","EUR","GBP","SAR"]', '["MONTHLY","QUARTERLY","HALF_YEARLY","ANNUAL"]', 'STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', '/api/v1/subscriptions/webhooks/stripe'),
    ('RAZORPAY', 'Razorpay Subscriptions Gateway', 'SANDBOX', false, '["INR","AED","USD"]', '["MONTHLY","QUARTERLY","ANNUAL"]', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET', '/api/v1/subscriptions/webhooks/razorpay')
ON CONFLICT (provider) DO NOTHING;

CREATE TABLE IF NOT EXISTS subscription_gateway_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    provider VARCHAR(40) NOT NULL,
    operation VARCHAR(40) NOT NULL,
    external_tx_id VARCHAR(160),
    session_id VARCHAR(160),
    invoice_id UUID REFERENCES subscription_invoices(id) ON DELETE SET NULL,
    payment_id UUID REFERENCES subscription_payments(id) ON DELETE SET NULL,
    amount NUMERIC(14, 2) NOT NULL DEFAULT 0.00,
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    status VARCHAR(30) NOT NULL,
    idempotency_key VARCHAR(160),
    error_code VARCHAR(80),
    error_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider VARCHAR(40) NOT NULL,
    external_event_id VARCHAR(160) NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    signature_verified BOOLEAN NOT NULL DEFAULT false,
    processing_status VARCHAR(30) NOT NULL DEFAULT 'RECEIVED'
        CHECK (processing_status IN ('RECEIVED', 'PROCESSED', 'IGNORED_DUPLICATE', 'FAILED', 'REJECTED_SIGNATURE')),
    payload_hash VARCHAR(128) NOT NULL,
    error_message VARCHAR(500),
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at TIMESTAMPTZ,
    UNIQUE (provider, external_event_id)
);

-- =====================================================================
-- 8. Recurring Billing Attempts & Dunning Policies / Attempts
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscription_billing_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    billing_period_key VARCHAR(80) NOT NULL,
    invoice_id UUID REFERENCES subscription_invoices(id) ON DELETE SET NULL,
    payment_id UUID REFERENCES subscription_payments(id) ON DELETE SET NULL,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    status VARCHAR(30) NOT NULL CHECK (status IN ('STARTED', 'INVOICED', 'SUCCEEDED', 'FAILED', 'SKIPPED')),
    failure_category VARCHAR(40),
    failure_reason VARCHAR(500),
    scheduled_for TIMESTAMPTZ NOT NULL DEFAULT now(),
    executed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, billing_period_key, attempt_number)
);

CREATE TABLE IF NOT EXISTS subscription_dunning_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    policy_code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    retry_intervals_days_json TEXT NOT NULL DEFAULT '[1,3,7]',
    max_retries INTEGER NOT NULL DEFAULT 3,
    grace_period_days INTEGER NOT NULL DEFAULT 7,
    final_action VARCHAR(30) NOT NULL DEFAULT 'SUSPEND' CHECK (final_action IN ('SUSPEND', 'CANCEL', 'EXPIRE')),
    stop_on_permanent_failure BOOLEAN NOT NULL DEFAULT true,
    active BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO subscription_dunning_policies (policy_code, name, retry_intervals_days_json, max_retries, grace_period_days, final_action, stop_on_permanent_failure, active)
VALUES ('DEFAULT', 'Standard SaaS Recovery Policy', '[1,3,7]', 3, 7, 'SUSPEND', true, true)
ON CONFLICT (policy_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS subscription_dunning_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    invoice_id UUID NOT NULL REFERENCES subscription_invoices(id) ON DELETE CASCADE,
    payment_id UUID REFERENCES subscription_payments(id) ON DELETE SET NULL,
    attempt_number INTEGER NOT NULL DEFAULT 1,
    failure_category VARCHAR(40) NOT NULL DEFAULT 'GATEWAY_DECLINE',
    failure_reason VARCHAR(500),
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED'
        CHECK (status IN ('SCHEDULED', 'RETRIED_SUCCESS', 'RETRIED_FAILED', 'CANCELLED', 'EXHAUSTED')),
    next_retry_at TIMESTAMPTZ,
    executed_at TIMESTAMPTZ,
    communication_sent BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- =====================================================================
-- 9. Usage Metering Events, Notifications, Settings & Audit Events
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscription_usage_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    quota_code VARCHAR(60) NOT NULL,
    quantity BIGINT NOT NULL CHECK (quantity > 0),
    period_key VARCHAR(40) NOT NULL,
    idempotency_key VARCHAR(160) NOT NULL,
    source_module VARCHAR(80),
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS subscription_notification_configs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_code VARCHAR(60) NOT NULL UNIQUE,
    name VARCHAR(140) NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT true,
    recipient_rule VARCHAR(60) NOT NULL DEFAULT 'BILLING_CONTACT',
    reminder_offset_days INTEGER NOT NULL DEFAULT 0,
    subject_template VARCHAR(255) NOT NULL,
    body_template TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO subscription_notification_configs (event_code, name, enabled, recipient_rule, reminder_offset_days, subject_template, body_template)
VALUES
    ('SUBSCRIPTION_PROVISIONED', 'Subscription Provisioned', true, 'BILLING_CONTACT', 0, 'Welcome to Yasrah — Subscription Active', 'Your {{plan_name}} subscription is now active.'),
    ('TRIAL_STARTED', 'Trial Started', true, 'BILLING_CONTACT', 0, 'Your Yasrah Trial Has Started', 'Your trial ends on {{trial_end}}.'),
    ('TRIAL_NEARING_EXPIRY', 'Trial Nearing Expiry', true, 'BILLING_CONTACT', 3, 'Your Yasrah Trial Expires in 3 Days', 'Add a payment method before {{trial_end}} to continue uninterrupted access.'),
    ('TRIAL_EXPIRED', 'Trial Expired', true, 'BILLING_CONTACT', 0, 'Your Yasrah Trial Has Expired', 'Your trial period has ended.'),
    ('PAYMENT_SUCCESSFUL', 'Payment Successful', true, 'BILLING_CONTACT', 0, 'Payment Receipt {{payment_ref}}', 'Payment of {{currency}} {{amount}} received.'),
    ('PAYMENT_FAILED', 'Payment Failed', true, 'BILLING_AND_ADMIN', 0, 'Action Required: Payment Failed', 'We could not process payment for invoice {{invoice_number}}.'),
    ('INVOICE_GENERATED', 'Invoice Generated', true, 'BILLING_CONTACT', 0, 'New Invoice {{invoice_number}}', 'Invoice {{invoice_number}} for {{currency}} {{total}} is ready.'),
    ('INVOICE_DUE', 'Invoice Due Soon', true, 'BILLING_CONTACT', 3, 'Reminder: Invoice {{invoice_number}} Due', 'Invoice {{invoice_number}} is due on {{due_date}}.'),
    ('INVOICE_OVERDUE', 'Invoice Overdue', true, 'BILLING_AND_ADMIN', 1, 'Overdue Notice: Invoice {{invoice_number}}', 'Invoice {{invoice_number}} is past due.'),
    ('RENEWAL_APPROACHING', 'Renewal Approaching', true, 'BILLING_CONTACT', 7, 'Upcoming Subscription Renewal', 'Your subscription renews on {{renewal_date}}.'),
    ('RENEWAL_SUCCESSFUL', 'Renewal Successful', true, 'BILLING_CONTACT', 0, 'Subscription Renewed', 'Your subscription has been renewed for the next period.'),
    ('RENEWAL_FAILED', 'Renewal Failed', true, 'BILLING_AND_ADMIN', 0, 'Subscription Renewal Failed', 'Automatic renewal failed. Recovery retry scheduled.'),
    ('SUBSCRIPTION_UPGRADED', 'Subscription Upgraded', true, 'BILLING_CONTACT', 0, 'Plan Upgraded to {{plan_name}}', 'Your new entitlements are active immediately.'),
    ('SUBSCRIPTION_DOWNGRADED', 'Subscription Downgraded', true, 'BILLING_CONTACT', 0, 'Plan Downgrade Confirmed', 'Plan change to {{plan_name}} has been recorded.'),
    ('SUBSCRIPTION_SUSPENDED', 'Subscription Suspended', true, 'BILLING_AND_ADMIN', 0, 'Subscription Suspended', 'Access has been suspended due to billing status.'),
    ('SUBSCRIPTION_REACTIVATED', 'Subscription Reactivated', true, 'BILLING_CONTACT', 0, 'Subscription Reactivated', 'Your Yasrah workspace access has been restored.'),
    ('SUBSCRIPTION_CANCELLED', 'Subscription Cancelled', true, 'BILLING_AND_ADMIN', 0, 'Subscription Cancellation Confirmed', 'Your subscription cancellation has been processed.'),
    ('REFUND_PROCESSED', 'Refund Processed', true, 'BILLING_CONTACT', 0, 'Refund Confirmation {{refund_ref}}', 'A refund of {{currency}} {{amount}} has been processed.'),
    ('QUOTA_NEARING_LIMIT', 'Quota Nearing Limit', true, 'TENANT_ADMIN', 0, 'Usage Warning: {{quota_code}} at {{pct}}%', 'Your workspace is approaching its configured quota limit.'),
    ('QUOTA_EXCEEDED', 'Quota Exceeded', true, 'TENANT_ADMIN', 0, 'Quota Limit Reached: {{quota_code}}', 'Upgrade your plan to unlock additional capacity.')
ON CONFLICT (event_code) DO NOTHING;

CREATE TABLE IF NOT EXISTS subscription_notification_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    event_code VARCHAR(60) NOT NULL,
    dedup_key VARCHAR(160) NOT NULL,
    recipient_email VARCHAR(200) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    status VARCHAR(25) NOT NULL DEFAULT 'SENT' CHECK (status IN ('QUEUED', 'SENT', 'FAILED', 'RETRIED')),
    attempt_count INTEGER NOT NULL DEFAULT 1,
    error_message VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (tenant_id, dedup_key)
);

CREATE TABLE IF NOT EXISTS subscription_billing_settings (
    id VARCHAR(40) PRIMARY KEY DEFAULT 'DEFAULT',
    invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV',
    credit_note_prefix VARCHAR(20) NOT NULL DEFAULT 'CN',
    default_currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    default_payment_terms_days INTEGER NOT NULL DEFAULT 14,
    default_trial_days INTEGER NOT NULL DEFAULT 14,
    trial_expiry_policy VARCHAR(30) NOT NULL DEFAULT 'EXPIRE'
        CHECK (trial_expiry_policy IN ('CONVERT_IF_AUTHORIZED', 'EXPIRE', 'SUSPEND', 'GRACE_PERIOD')),
    prevent_repeat_trials BOOLEAN NOT NULL DEFAULT true,
    billing_grace_days INTEGER NOT NULL DEFAULT 7,
    billing_timezone VARCHAR(60) NOT NULL DEFAULT 'UTC',
    auto_finalize_invoices BOOLEAN NOT NULL DEFAULT true,
    allow_tenant_self_upgrade BOOLEAN NOT NULL DEFAULT true,
    allow_tenant_self_downgrade BOOLEAN NOT NULL DEFAULT true,
    allow_tenant_self_cancel BOOLEAN NOT NULL DEFAULT true,
    legal_entity_name VARCHAR(200) NOT NULL DEFAULT 'Yasrah Enterprise Technologies LLC',
    legal_entity_address VARCHAR(400) NOT NULL DEFAULT 'Dubai Industrial City, Dubai, UAE',
    legal_tax_id VARCHAR(80) NOT NULL DEFAULT 'TRN-100492817400003',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO subscription_billing_settings (id) VALUES ('DEFAULT') ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS subscription_audit_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    actor_id UUID,
    actor_username VARCHAR(120) NOT NULL,
    actor_role VARCHAR(60),
    operation VARCHAR(80) NOT NULL,
    entity_type VARCHAR(60) NOT NULL,
    entity_id VARCHAR(120),
    before_json TEXT,
    after_json TEXT,
    reason VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_sub_audit_tenant_created ON subscription_audit_events (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_sub_audit_operation ON subscription_audit_events (operation, created_at DESC);

-- =====================================================================
-- 10. Fail-Closed RLS Coverage on All New Tenant-Scoped Tables (G3.1)
-- =====================================================================

DO $$
DECLARE
    t RECORD;
BEGIN
    IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'rls_tenant_isolation_check') THEN
        FOR t IN
            SELECT c.relname AS table_name
            FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relkind = 'r'
              AND c.relname LIKE 'subscription_%'
              AND c.relname <> 'subscription_audit_events'
              AND EXISTS (
                  SELECT 1 FROM information_schema.columns col
                  WHERE col.table_schema = 'public'
                    AND col.table_name = c.relname
                    AND col.column_name = 'tenant_id'
              )
        LOOP
            EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t.table_name);
            EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t.table_name);
            EXECUTE format('ALTER TABLE %I ALTER COLUMN tenant_id DROP DEFAULT', t.table_name);
            EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', t.table_name);
            EXECUTE format(
                'CREATE POLICY tenant_isolation_policy ON %I
                 USING (rls_tenant_isolation_check(tenant_id))
                 WITH CHECK (rls_tenant_isolation_check(tenant_id))',
                t.table_name
            );
            IF EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'log_rls_access_auto') THEN
                EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', t.table_name);
                EXECUTE format(
                    'CREATE TRIGGER trg_rls_audit
                     AFTER INSERT OR UPDATE OR DELETE ON %I
                     FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
                    t.table_name
                );
            END IF;
        END LOOP;
    END IF;
END $$;
