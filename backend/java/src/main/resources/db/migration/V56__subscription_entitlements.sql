-- V56: Subscription entitlement & commercial billing data model.
--
-- Introduces a central plan catalogue (plans -> plan features -> plan quotas),
-- extends tenant_subscriptions into a full lifecycle record, adds subscription
-- history and quota reservation audit records, and reconciles existing tenants
-- onto explicit plan-based subscriptions (no implicit unlimited grants for NEW
-- tenants; existing tenants keep their current tier mapped to a real plan).

-- =====================================================================
-- 1. Plan catalogue
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscription_plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(500),
    billing_cycle VARCHAR(20) NOT NULL DEFAULT 'MONTHLY'
        CHECK (billing_cycle IN ('MONTHLY', 'QUARTERLY', 'ANNUAL')),
    currency VARCHAR(10) NOT NULL DEFAULT 'AED',
    price NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (price >= 0),
    trial_eligible BOOLEAN NOT NULL DEFAULT false,
    trial_days INTEGER NOT NULL DEFAULT 0 CHECK (trial_days >= 0),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    version INTEGER NOT NULL DEFAULT 1 CHECK (version >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS subscription_plan_features (
    plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE CASCADE,
    feature_key VARCHAR(120) NOT NULL REFERENCES platform_features(feature_key) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (plan_id, feature_key)
);

CREATE TABLE IF NOT EXISTS subscription_plan_quotas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id UUID NOT NULL REFERENCES subscription_plans(id) ON DELETE CASCADE,
    quota_code VARCHAR(60) NOT NULL,
    quota_limit BIGINT CHECK (quota_limit IS NULL OR quota_limit >= 0),
    description VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (plan_id, quota_code)
);

-- =====================================================================
-- 2. Extend tenant_subscriptions into a lifecycle subscription record.
--    plan_id is the authoritative plan reference; plan_code is kept as a
--    denormalised display/back-compat column.
-- =====================================================================

ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS plan_id UUID
    REFERENCES subscription_plans(id) ON DELETE RESTRICT;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS start_date TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS trial_end TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS billing_period_start TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS billing_period_end TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS renewal_date TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS price_amount NUMERIC(12, 2);
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS changed_by UUID;
ALTER TABLE tenant_subscriptions ADD COLUMN IF NOT EXISTS change_reason VARCHAR(500);

ALTER TABLE tenant_subscriptions DROP CONSTRAINT IF EXISTS tenant_subscriptions_status_check;
ALTER TABLE tenant_subscriptions ADD CONSTRAINT tenant_subscriptions_status_check
    CHECK (status IN ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'EXPIRED', 'CANCELLED'));

CREATE INDEX IF NOT EXISTS ix_tenant_subscriptions_plan_id ON tenant_subscriptions (plan_id);
CREATE INDEX IF NOT EXISTS ix_tenant_subscriptions_status ON tenant_subscriptions (status);

-- =====================================================================
-- 3. Subscription history (explicit audit of every lifecycle transition)
-- =====================================================================

CREATE TABLE IF NOT EXISTS tenant_subscription_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    plan_id UUID REFERENCES subscription_plans(id) ON DELETE SET NULL,
    from_status VARCHAR(30),
    to_status VARCHAR(30) NOT NULL,
    from_plan_code VARCHAR(40),
    to_plan_code VARCHAR(40),
    changed_by UUID,
    changed_by_username VARCHAR(120),
    reason VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_tenant_subscription_history_tenant
    ON tenant_subscription_history (tenant_id, created_at DESC);

-- =====================================================================
-- 4. Quota reservation / consumption audit records.
--    Enforcement serializes on the tenant_subscriptions row lock; these rows
--    provide idempotency and an auditable consumption trail.
-- =====================================================================

CREATE TABLE IF NOT EXISTS subscription_quota_reservations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    quota_code VARCHAR(60) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'RESERVED'
        CHECK (status IN ('RESERVED', 'CONSUMED', 'RELEASED')),
    idempotency_key VARCHAR(160),
    resource_type VARCHAR(80),
    resource_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS ux_quota_reservation_idempotency
    ON subscription_quota_reservations (tenant_id, quota_code, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_quota_reservations_tenant_quota
    ON subscription_quota_reservations (tenant_id, quota_code, status);

-- =====================================================================
-- 5. Fail-closed RLS for the new tenant-owned tables (same policy as V55).
-- =====================================================================

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['tenant_subscription_history', 'subscription_quota_reservations'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', t);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            t
        );
        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', t);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            t
        );
    END LOOP;
END $$;

-- =====================================================================
-- 6. Seed the plan catalogue.
-- =====================================================================

INSERT INTO subscription_plans (plan_code, name, description, billing_cycle, currency, price, trial_eligible, trial_days, status, version)
VALUES
    ('STARTER',      'Starter',      'Entry plan for small glass businesses',            'MONTHLY',  'AED',  499.00,  true,  14, 'ACTIVE', 1),
    ('PROFESSIONAL', 'Professional', 'Growth plan with engineering, procurement and quality', 'MONTHLY', 'AED', 1499.00, true, 14, 'ACTIVE', 1),
    ('BUSINESS',     'Business',     'Full ERP suite with advanced planning and 3D studio','MONTHLY', 'AED', 3499.00, false, 0, 'ACTIVE', 1),
    ('ENTERPRISE',   'Enterprise',   'Unlimited usage with all Domain B intelligence features','ANNUAL', 'AED', 0.00,    false, 0, 'ACTIVE', 1)
ON CONFLICT (plan_code) DO NOTHING;

-- Plan -> feature mappings (feature keys mirror FeatureRegistryCatalog).
INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, f.feature_key
FROM subscription_plans p
JOIN platform_features f ON f.feature_key IN (
    'CRM', 'CRM.CUSTOMER_MANAGEMENT', 'CRM.LEAD_MANAGEMENT', 'CRM.FOLLOW_UP',
    'SALES', 'SALES.ENQUIRY_MANAGEMENT', 'SALES.QUOTATION',
    'ORGANIZATION', 'ORGANIZATION.MASTER_DATA', 'ORGANIZATION.USER_MANAGEMENT', 'ORGANIZATION.SETTINGS',
    'REPORTS', 'REPORTS.PRODUCTION_DASHBOARD', 'REPORTS.AUDIT_LOGS'
)
WHERE p.plan_code = 'STARTER'
ON CONFLICT DO NOTHING;

INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, f.feature_key
FROM subscription_plans p
JOIN platform_features f ON f.feature_key IN (
    'ESTIMATION', 'ESTIMATION.GLASS_AREA_CALCULATION', 'ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER',
    'ESTIMATION.CUTTING_COST',
    'PROCUREMENT', 'PROCUREMENT.SUPPLIER_MANAGEMENT', 'PROCUREMENT.PURCHASE_ORDER', 'PROCUREMENT.GOODS_RECEIPT',
    'INVENTORY', 'INVENTORY.STOCK_MANAGEMENT', 'INVENTORY.STOCK_RESERVATION',
    'PRODUCTION', 'PRODUCTION.WORK_ORDER', 'PRODUCTION.JOB_CARD', 'PRODUCTION.QR_SCANNING',
    'QUALITY', 'QUALITY.INSPECTION',
    'PACKING', 'PACKING.RACK_MANAGEMENT',
    'DISPATCH', 'DISPATCH.DELIVERY',
    'FINANCE', 'FINANCE.CUSTOMER_INVOICE',
    'SALES.QUOTATION_APPROVAL'
)
WHERE p.plan_code = 'PROFESSIONAL'
ON CONFLICT DO NOTHING;

INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, f.feature_key
FROM subscription_plans p
JOIN platform_features f ON f.feature_key IN (
    'PRODUCTION.QR_SCANNING.OFFLINE_MODE',
    'PRODUCTION.SHIFT_HANDOVER', 'PRODUCTION.WORK_CENTER_DOWNTIME',
    'QUALITY.INSPECTION.CERTIFICATES', 'QUALITY.REWORK',
    'GLASS_3D_STUDIO', 'GLASS_3D_STUDIO.DESIGN_STUDIO', 'GLASS_3D_STUDIO.CONFIGURATOR',
    'GLASS_3D_STUDIO.MODEL_LIBRARY', 'GLASS_3D_STUDIO.EXPORT'
)
WHERE p.plan_code = 'BUSINESS'
ON CONFLICT DO NOTHING;

-- ENTERPRISE receives every registered feature.
INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, f.feature_key
FROM subscription_plans p
JOIN platform_features f ON true
WHERE p.plan_code = 'ENTERPRISE'
ON CONFLICT DO NOTHING;

-- Plan -> quota mappings. NULL quota_limit = unlimited (not metered).
INSERT INTO subscription_plan_quotas (plan_id, quota_code, quota_limit, description)
SELECT p.id, q.quota_code, q.quota_limit, q.description
FROM subscription_plans p
JOIN (VALUES
    ('USERS',                  5::bigint,    'Maximum active company users'),
    ('CRM_LEADS',            100::bigint,    'Maximum CRM leads'),
    ('CRM_OPPORTUNITIES',     50::bigint,    'Maximum CRM opportunities'),
    ('CRM_CUSTOMERS',         25::bigint,    'Maximum CRM customers'),
    ('SALES_QUOTATIONS',      50::bigint,    'Maximum sales quotations'),
    ('SALES_ORDERS',          25::bigint,    'Maximum sales orders'),
    ('FINANCE_INVOICES',      25::bigint,    'Maximum customer invoices'),
    ('INVENTORY_SKUS',        50::bigint,    'Maximum raw material SKUs'),
    ('INVENTORY_WAREHOUSES',   1::bigint,    'Maximum warehouses'),
    ('PRODUCTION_ACTIVE_JOBS',10::bigint,    'Maximum concurrently active job cards')
) AS q(quota_code, quota_limit, description) ON true
WHERE p.plan_code = 'STARTER'
ON CONFLICT (plan_id, quota_code) DO NOTHING;

INSERT INTO subscription_plan_quotas (plan_id, quota_code, quota_limit, description)
SELECT p.id, q.quota_code, q.quota_limit, q.description
FROM subscription_plans p
JOIN (VALUES
    ('USERS',                  25::bigint,   'Maximum active company users'),
    ('CRM_LEADS',            1000::bigint,   'Maximum CRM leads'),
    ('CRM_OPPORTUNITIES',    500::bigint,    'Maximum CRM opportunities'),
    ('CRM_CUSTOMERS',        250::bigint,    'Maximum CRM customers'),
    ('SALES_QUOTATIONS',     500::bigint,    'Maximum sales quotations'),
    ('SALES_ORDERS',         250::bigint,    'Maximum sales orders'),
    ('FINANCE_INVOICES',     250::bigint,    'Maximum customer invoices'),
    ('INVENTORY_SKUS',       500::bigint,    'Maximum raw material SKUs'),
    ('INVENTORY_WAREHOUSES',   3::bigint,    'Maximum warehouses'),
    ('PRODUCTION_ACTIVE_JOBS', 25::bigint,   'Maximum concurrently active job cards')
) AS q(quota_code, quota_limit, description) ON true
WHERE p.plan_code = 'PROFESSIONAL'
ON CONFLICT (plan_id, quota_code) DO NOTHING;

INSERT INTO subscription_plan_quotas (plan_id, quota_code, quota_limit, description)
SELECT p.id, q.quota_code, q.quota_limit, q.description
FROM subscription_plans p
JOIN (VALUES
    ('USERS',                  100::bigint,  'Maximum active company users'),
    ('CRM_LEADS',            5000::bigint,   'Maximum CRM leads'),
    ('CRM_OPPORTUNITIES',   2500::bigint,    'Maximum CRM opportunities'),
    ('CRM_CUSTOMERS',       1000::bigint,    'Maximum CRM customers'),
    ('SALES_QUOTATIONS',    2500::bigint,    'Maximum sales quotations'),
    ('SALES_ORDERS',        1000::bigint,    'Maximum sales orders'),
    ('FINANCE_INVOICES',    1000::bigint,    'Maximum customer invoices'),
    ('INVENTORY_SKUS',      2000::bigint,    'Maximum raw material SKUs'),
    ('INVENTORY_WAREHOUSES',  10::bigint,    'Maximum warehouses'),
    ('PRODUCTION_ACTIVE_JOBS', 50::bigint,   'Maximum concurrently active job cards')
) AS q(quota_code, quota_limit, description) ON true
WHERE p.plan_code = 'BUSINESS'
ON CONFLICT (plan_id, quota_code) DO NOTHING;

-- ENTERPRISE: all quotas configured but unlimited (NULL limit).
INSERT INTO subscription_plan_quotas (plan_id, quota_code, quota_limit, description)
SELECT p.id, q.quota_code, NULL::bigint, q.description
FROM subscription_plans p
JOIN (VALUES
    ('USERS',                  'Maximum active company users'),
    ('CRM_LEADS',              'Maximum CRM leads'),
    ('CRM_OPPORTUNITIES',      'Maximum CRM opportunities'),
    ('CRM_CUSTOMERS',          'Maximum CRM customers'),
    ('SALES_QUOTATIONS',       'Maximum sales quotations'),
    ('SALES_ORDERS',           'Maximum sales orders'),
    ('FINANCE_INVOICES',       'Maximum customer invoices'),
    ('INVENTORY_SKUS',         'Maximum raw material SKUs'),
    ('INVENTORY_WAREHOUSES',   'Maximum warehouses'),
    ('PRODUCTION_ACTIVE_JOBS', 'Maximum concurrently active job cards')
) AS q(quota_code, description) ON true
WHERE p.plan_code = 'ENTERPRISE'
ON CONFLICT (plan_id, quota_code) DO NOTHING;

-- =====================================================================
-- 7. Reconcile existing tenants onto explicit plan-based subscriptions.
--    Tenants already carry subscription_tier; map it to a catalogue plan.
--    Tenants with no subscription row receive one for their existing tier —
--    this preserves current access explicitly instead of silently granting
--    entitlements at request time. New tenants always get an explicit plan
--    chosen at onboarding.
-- =====================================================================

UPDATE tenant_subscriptions ts
SET plan_id = p.id
FROM subscription_plans p
WHERE ts.plan_id IS NULL
  AND upper(ts.plan_code) = p.plan_code;

INSERT INTO tenant_subscriptions (
    tenant_id, plan_code, plan_id, status, max_users, valid_until,
    billing_cycle, monthly_price, currency, auto_renew,
    start_date, billing_period_start, billing_period_end, renewal_date,
    created_at, updated_at
)
SELECT
    t.id,
    COALESCE(p.plan_code, 'ENTERPRISE'),
    p.id,
    'ACTIVE',
    COALESCE((
        SELECT q.quota_limit FROM subscription_plan_quotas q
        WHERE q.plan_id = p.id AND q.quota_code = 'USERS'
    ), 250),
    NULL,
    COALESCE(p.billing_cycle, 'MONTHLY'),
    COALESCE(p.price, 0),
    COALESCE(p.currency, 'AED'),
    false,
    now(),
    now(),
    now() + CASE COALESCE(p.billing_cycle, 'MONTHLY')
        WHEN 'ANNUAL' THEN interval '1 year'
        WHEN 'QUARTERLY' THEN interval '3 months'
        ELSE interval '1 month'
    END,
    now() + CASE COALESCE(p.billing_cycle, 'MONTHLY')
        WHEN 'ANNUAL' THEN interval '1 year'
        WHEN 'QUARTERLY' THEN interval '3 months'
        ELSE interval '1 month'
    END,
    now(),
    now()
FROM tenants t
LEFT JOIN subscription_plans p ON p.plan_code = upper(t.subscription_tier)
WHERE NOT EXISTS (SELECT 1 FROM tenant_subscriptions ts WHERE ts.tenant_id = t.id)
ON CONFLICT (tenant_id) DO NOTHING;

-- Keep the legacy max_users column roughly in sync for existing rows that
-- already had a subscription but no plan quota yet.
UPDATE tenant_subscriptions ts
SET max_users = COALESCE((
        SELECT q.quota_limit FROM subscription_plan_quotas q
        WHERE q.plan_id = ts.plan_id AND q.quota_code = 'USERS'
    ), ts.max_users)
WHERE ts.plan_id IS NOT NULL;

-- Record the reconciliation in history for auditability.
INSERT INTO tenant_subscription_history (tenant_id, plan_id, from_status, to_status, to_plan_code, reason, created_at)
SELECT ts.tenant_id, ts.plan_id, NULL, ts.status, ts.plan_code,
       'V56 subscription reconciliation: explicit plan assigned from tenant tier', now()
FROM tenant_subscriptions ts
WHERE NOT EXISTS (
    SELECT 1 FROM tenant_subscription_history h
    WHERE h.tenant_id = ts.tenant_id AND h.reason LIKE 'V56 subscription reconciliation%'
);
