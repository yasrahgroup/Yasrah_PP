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

-- Seed the four standard plan catalogue entries.
-- These are referenced by V56 feature/quota mappings and by FeatureRegistryInitializer.
INSERT INTO subscription_plans (plan_code, name, description, billing_cycle, currency, price, trial_eligible, trial_days, status, version)
VALUES
    ('STARTER', 'Starter', 'Entry-level plan for small glass fabrication shops', 'MONTHLY', 'AED', 0.00, false, 0, 'ACTIVE', 1),
    ('PROFESSIONAL', 'Professional', 'Professional plan for growing glass manufacturing businesses', 'MONTHLY', 'AED', 99.00, false, 0, 'ACTIVE', 1),
    ('BUSINESS', 'Business', 'Business plan for established glass production facilities', 'MONTHLY', 'AED', 199.00, false, 0, 'ACTIVE', 1),
    ('ENTERPRISE', 'Enterprise', 'Enterprise plan for large-scale glass operations', 'MONTHLY', 'AED', 499.00, false, 0, 'ACTIVE', 1)
ON CONFLICT (plan_code) DO NOTHING;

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
-- 5. Plan -> feature mappings seeded at migration time.
--    These mirror FeatureRegistryCatalog feature keys and ensure the plan
--    entitlement gate works even before FeatureRegistryInitializer runs.
--    FeatureRegistryInitializer will later re-sync from platform_features
--    on application startup (idempotent ON CONFLICT DO NOTHING).
--    NOTE: We must first populate platform_features since subscription_plan_features
--    has a FK to it. FeatureRegistryInitializer will update/extend at app startup.
-- =====================================================================

-- Seed platform_features with canonical feature keys from FeatureRegistryCatalog
-- This ensures FK constraints on subscription_plan_features work during migration
INSERT INTO platform_features (
    feature_key, name, description, parent_module, parent_feature_key,
    category, is_module, default_available, dependencies_json,
    api_permissions_json, ui_navigation_json, status, metadata_json, sort_order
) VALUES
    ('CRM', 'CRM', 'Customer relationship, lead tracking, and follow-ups', 'CRM', NULL, 'CUSTOMER_ENGAGEMENT', true, true, '[]', '[]', '["/customers"]', 'ACTIVE', '{}', 10),
    ('CRM.CUSTOMER_MANAGEMENT', 'Customer Management', 'Manage customer accounts and contacts', 'CRM', NULL, 'CUSTOMER_ENGAGEMENT', false, true, '[]', '["CRM_MANAGE", "/api/v1/customers/**"]', '["/customers"]', 'ACTIVE', '{}', 11),
    ('CRM.LEAD_MANAGEMENT', 'Lead Management', 'Track prospective customer leads', 'CRM', NULL, 'CUSTOMER_ENGAGEMENT', false, true, '["CRM.CUSTOMER_MANAGEMENT"]', '["CRM_MANAGE"]', '["/customers"]', 'ACTIVE', '{}', 12),
    ('CRM.FOLLOW_UP', 'Customer Follow-up', 'Schedule and log customer follow-ups', 'CRM', NULL, 'CUSTOMER_ENGAGEMENT', false, true, '["CRM.LEAD_MANAGEMENT"]', '["CRM_MANAGE"]', '["/customers"]', 'ACTIVE', '{}', 13),
    ('SALES', 'Sales', 'Enquiries, quotations, approvals, and sales orders', 'SALES', NULL, 'COMMERCIAL', true, true, '[]', '[]', '["/sales", "/quotations", "/sales-orders", "/orders"]', 'ACTIVE', '{}', 20),
    ('SALES.ENQUIRY_MANAGEMENT', 'Enquiry Management', 'Capture and qualify sales enquiries', 'SALES', NULL, 'COMMERCIAL', false, true, '[]', '["SALES_READ", "SALES_WRITE"]', '["/sales"]', 'ACTIVE', '{}', 21),
    ('SALES.QUOTATION', 'Quotations', 'Create and manage customer quotations', 'SALES', NULL, 'COMMERCIAL', false, true, '["SALES.ENQUIRY_MANAGEMENT"]', '["SALES_WRITE", "/api/v1/orders/**"]', '["/quotations", "/sales-orders"]', 'ACTIVE', '{}', 22),
    ('SALES.QUOTATION_APPROVAL', 'Quotation Approval', 'Multi-step approval workflow for quotations', 'SALES', NULL, 'COMMERCIAL', false, true, '["SALES.QUOTATION"]', '["SALES_WRITE"]', '["/quotations"]', 'ACTIVE', '{}', 23),
    ('SITE_SURVEY', 'Site Surveys', 'Field site measurements, opening specs, and survey verification', 'SITE_SURVEY', NULL, 'COMMERCIAL', true, true, '[]', '[]', '["/site-surveys"]', 'ACTIVE', '{}', 25),
    ('ESTIMATION', 'Estimation & Glass Engineering', 'Glass area calculation, cutting optimization, and cost estimation', 'ESTIMATION', NULL, 'ENGINEERING', true, true, '[]', '[]', '["/cutting-optimization"]', 'ACTIVE', '{}', 30),
    ('ESTIMATION.GLASS_AREA_CALCULATION', 'Glass Area Calculation', 'Calculate glass dimensions, sq.m, and lites', 'ESTIMATION', NULL, 'ENGINEERING', false, true, '[]', '["GLASS_ENGINEERING_MANAGE", "/api/v1/products/**"]', '["/cutting-optimization"]', 'ACTIVE', '{}', 31),
    ('ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER', '2D Cutting Optimizer', 'Automated 2D sheet nesting and waste minimization', 'ESTIMATION', 'ESTIMATION.GLASS_AREA_CALCULATION', 'ENGINEERING', false, true, '["ESTIMATION.GLASS_AREA_CALCULATION"]', '["GLASS_ENGINEERING_MANAGE"]', '["/cutting-optimization"]', 'ACTIVE', '{}', 32),
    ('ESTIMATION.CUTTING_COST', 'Cutting Cost Estimation', 'Compute processing and cutting cost breakdowns', 'ESTIMATION', NULL, 'ENGINEERING', false, true, '["ESTIMATION.GLASS_AREA_CALCULATION"]', '["GLASS_ENGINEERING_MANAGE"]', '["/cutting-optimization"]', 'ACTIVE', '{}', 33),
    ('PROCUREMENT', 'Procurement', 'Suppliers, purchase orders, and goods receipts', 'PROCUREMENT', NULL, 'SUPPLY_CHAIN', true, true, '[]', '[]', '["/purchasing"]', 'ACTIVE', '{}', 40),
    ('PROCUREMENT.SUPPLIER_MANAGEMENT', 'Supplier Management', 'Maintain approved glass and raw material suppliers', 'PROCUREMENT', NULL, 'SUPPLY_CHAIN', false, true, '[]', '["PROCUREMENT_READ", "PROCUREMENT_WRITE", "/api/v1/procurement/**"]', '["/purchasing"]', 'ACTIVE', '{}', 41),
    ('PROCUREMENT.PURCHASE_ORDER', 'Purchase Orders', 'Create and track supplier purchase orders', 'PROCUREMENT', NULL, 'SUPPLY_CHAIN', false, true, '["PROCUREMENT.SUPPLIER_MANAGEMENT"]', '["PROCUREMENT_WRITE", "/api/v1/procurement/**"]', '["/purchasing"]', 'ACTIVE', '{}', 42),
    ('PROCUREMENT.GOODS_RECEIPT', 'Goods Receipt', 'Receive and verify incoming material deliveries', 'PROCUREMENT', NULL, 'SUPPLY_CHAIN', false, true, '["PROCUREMENT.PURCHASE_ORDER"]', '["PROCUREMENT_WRITE", "/api/v1/procurement/**"]', '["/purchasing"]', 'ACTIVE', '{}', 43),
    ('INVENTORY', 'Inventory', 'Raw glass stock management, reservations, and material issue', 'INVENTORY', NULL, 'SUPPLY_CHAIN', true, true, '[]', '[]', '["/inventory", "/materials", "/bom"]', 'ACTIVE', '{}', 50),
    ('INVENTORY.STOCK_MANAGEMENT', 'Stock Management', 'Track raw glass sheets and consumables', 'INVENTORY', NULL, 'SUPPLY_CHAIN', false, true, '[]', '["INVENTORY_READ", "INVENTORY_WRITE", "/api/v1/raw-materials/**", "/api/v1/inventory/**"]', '["/inventory", "/bom", "/materials"]', 'ACTIVE', '{}', 51),
    ('INVENTORY.STOCK_RESERVATION', 'Stock Reservation', 'Reserve raw glass stock for production orders', 'INVENTORY', NULL, 'SUPPLY_CHAIN', false, true, '["INVENTORY.STOCK_MANAGEMENT"]', '["INVENTORY_WRITE"]', '["/inventory", "/materials"]', 'ACTIVE', '{}', 52),
    ('PRODUCTION', 'Production', 'Work orders, job cards, QR scanning, shift handovers, and downtime', 'PRODUCTION', NULL, 'MANUFACTURING', true, true, '[]', '[]', '["/workflow", "/planning", "/job-cards", "/scan", "/work-centers", "/wip", "/shift-handovers", "/maintenance"]', 'ACTIVE', '{}', 60),
    ('PRODUCTION.WORK_ORDER', 'Production Work Orders', 'Release and schedule glass production orders', 'PRODUCTION', NULL, 'MANUFACTURING', false, true, '[]', '["PRODUCTION_EXECUTE", "/api/v1/orders/**"]', '["/orders", "/workflow", "/planning", "/wip"]', 'ACTIVE', '{}', 61),
    ('PRODUCTION.JOB_CARD', 'Production Job Cards', 'Generate and track shop-floor job cards', 'PRODUCTION', NULL, 'MANUFACTURING', false, true, '["PRODUCTION.WORK_ORDER"]', '["PRODUCTION_EXECUTE", "/api/v1/job-cards/**"]', '["/job-cards"]', 'ACTIVE', '{}', 62),
    ('PRODUCTION.QR_SCANNING', 'QR Floor Scanning', 'Scan job card QR codes at work centers', 'PRODUCTION', NULL, 'MANUFACTURING', false, true, '["PRODUCTION.JOB_CARD"]', '["PRODUCTION_EXECUTE", "/api/v1/scan/**"]', '["/scan", "/work-centers"]', 'ACTIVE', '{}', 63),
    ('PRODUCTION.QR_SCANNING.OFFLINE_MODE', 'Offline Mobile Sync', 'Queue QR scans offline and sync on reconnect', 'PRODUCTION', 'PRODUCTION.QR_SCANNING', 'MANUFACTURING', false, true, '["PRODUCTION.QR_SCANNING"]', '["PRODUCTION_EXECUTE", "/api/v1/sync/**"]', '["/scan"]', 'ACTIVE', '{}', 64),
    ('PRODUCTION.SHIFT_HANDOVER', 'Shift Handovers', 'Record shift handover notes between operators', 'PRODUCTION', NULL, 'MANUFACTURING', false, true, '["PRODUCTION.WORK_ORDER"]', '["PRODUCTION_EXECUTE", "/api/v1/shift-handovers/**"]', '["/shift-handovers"]', 'ACTIVE', '{}', 65),
    ('PRODUCTION.WORK_CENTER_DOWNTIME', 'Work Center Downtime', 'Track machine downtime and maintenance', 'PRODUCTION', NULL, 'MANUFACTURING', false, true, '["PRODUCTION.WORK_ORDER"]', '["PRODUCTION_EXECUTE", "/api/v1/work-center-downtimes/**"]', '["/work-centers/downtime", "/maintenance"]', 'ACTIVE', '{}', 66),
    ('QUALITY', 'Quality', 'QC inspections, quality certificates, and rework management', 'QUALITY', NULL, 'MANUFACTURING', true, true, '[]', '[]', '["/qc", "/quality-control"]', 'ACTIVE', '{}', 70),
    ('QUALITY.INSPECTION', 'QC Inspection', 'Inspect glass units for defects and release batches', 'QUALITY', NULL, 'MANUFACTURING', false, true, '[]', '["QUALITY_INSPECT", "/api/v1/qc/**"]', '["/qc", "/quality-control"]', 'ACTIVE', '{}', 71),
    ('QUALITY.INSPECTION.CERTIFICATES', 'QC Certificates', 'Generate PDF quality compliance certificates', 'QUALITY', 'QUALITY.INSPECTION', 'MANUFACTURING', false, true, '["QUALITY.INSPECTION"]', '["QUALITY_INSPECT"]', '["/qc"]', 'ACTIVE', '{}', 72),
    ('QUALITY.REWORK', 'QC Rework', 'Manage rework tickets for rejected glass units', 'QUALITY', NULL, 'MANUFACTURING', false, true, '["QUALITY.INSPECTION"]', '["QUALITY_INSPECT", "/api/v1/qc/rework/**"]', '["/qc"]', 'ACTIVE', '{}', 73),
    ('PACKING', 'Packing', 'Rack management and finished goods packing batches', 'PACKING', NULL, 'LOGISTICS', true, true, '[]', '[]', '["/packing"]', 'ACTIVE', '{}', 80),
    ('PACKING.RACK_MANAGEMENT', 'Packing & Rack Management', 'Pack QC-released glass onto shipping racks', 'PACKING', NULL, 'LOGISTICS', false, true, '["PRODUCTION.WORK_ORDER", "QUALITY.INSPECTION"]', '["INVENTORY_WRITE", "/api/v1/packing/**"]', '["/packing"]', 'ACTIVE', '{}', 81),
    ('DISPATCH', 'Dispatch', 'Delivery confirmation and dispatch tracking', 'DISPATCH', NULL, 'LOGISTICS', true, true, '[]', '[]', '["/dispatch"]', 'ACTIVE', '{}', 90),
    ('DISPATCH.DELIVERY', 'Dispatch & Delivery', 'Confirm dispatch and customer delivery', 'DISPATCH', NULL, 'LOGISTICS', false, true, '["PACKING.RACK_MANAGEMENT"]', '["SALES_WRITE"]', '["/dispatch"]', 'ACTIVE', '{}', 91),
    ('PROJECTS', 'Projects & Installation', 'Site installation, snags, handover, warranty, and after-sales', 'PROJECTS', NULL, 'LOGISTICS', true, true, '[]', '[]', '["/projects"]', 'ACTIVE', '{}', 95),
    ('FINANCE', 'Finance', 'Customer invoicing and financial summaries', 'FINANCE', NULL, 'FINANCE', true, true, '[]', '[]', '["/finance"]', 'ACTIVE', '{}', 100),
    ('FINANCE.CUSTOMER_INVOICE', 'Customer Invoicing', 'Generate and issue customer invoices', 'FINANCE', NULL, 'FINANCE', false, false, '["SALES.QUOTATION"]', '["FINANCE_READ", "/api/v1/finance/**"]', '["/finance"]', 'ACTIVE', '{"configurableDependency": "invoiceTrigger", "allowedTriggers": ["SALES_ORDER", "DELIVERY_CONFIRMATION"]}', 101),
    ('REPORTS', 'Reports & Audit', 'Production dashboards, analytics, and audit logs', 'REPORTS', NULL, 'ANALYTICS', true, true, '[]', '[]', '["/reports", "/production-reports", "/audit", "/notifications"]', 'ACTIVE', '{}', 110),
    ('REPORTS.PRODUCTION_DASHBOARD', 'Production Dashboard', 'Operational KPIs and production analytics', 'REPORTS', NULL, 'ANALYTICS', false, true, '[]', '["REPORTING_VIEW", "/api/v1/reports/**"]', '["/dashboard", "/reports", "/production-reports"]', 'ACTIVE', '{}', 111),
    ('REPORTS.AUDIT_LOGS', 'Company Audit Logs', 'View company-level security and change audit trails', 'REPORTS', NULL, 'ANALYTICS', false, true, '[]', '["AUDIT_VIEW", "/api/v1/audit/**"]', '["/audit"]', 'ACTIVE', '{}', 112),
    ('ORGANIZATION', 'Organization & Settings', 'Company users, roles, master data, and company settings', 'ORGANIZATION', NULL, 'ADMINISTRATION', true, true, '[]', '[]', '["/master-data", "/settings"]', 'ACTIVE', '{}', 120),
    ('ORGANIZATION.MASTER_DATA', 'Master Data', 'Manage products, work centers, and plant master data', 'ORGANIZATION', NULL, 'ADMINISTRATION', false, true, '[]', '["ORGANIZATION_MANAGE", "/api/v1/work-centers/**"]', '["/master-data"]', 'ACTIVE', '{}', 121),
    ('ORGANIZATION.USER_MANAGEMENT', 'User & Role Management', 'Manage company users, roles, and permissions', 'ORGANIZATION', NULL, 'ADMINISTRATION', false, true, '[]', '["COMPANY_ADMIN", "/api/v1/company/users/**", "/api/v1/company/roles/**"]', '["/settings"]', 'ACTIVE', '{}', 122),
    ('ORGANIZATION.SETTINGS', 'Company Settings', 'Configure company timezone, currency, and workflows', 'ORGANIZATION', NULL, 'ADMINISTRATION', false, true, '[]', '["COMPANY_ADMIN", "/api/v1/company/settings/**"]', '["/settings"]', 'ACTIVE', '{}', 123),
    ('GLASS_3D_STUDIO', 'Glass 3D Studio', 'Interactive 3D glass product visualization, parametric design studio, structural visualizer, and GLB/PDF export', 'GLASS_3D_STUDIO', NULL, 'ENGINEERING', true, true, '["SALES", "ESTIMATION", "PRODUCTION"]', '["glass3d:view", "glass3d:create", "glass3d:edit", "glass3d:upload", "glass3d:approve", "glass3d:publish", "glass3d:export", "glass3d:manage-templates", "glass3d:settings"]', '["/glass3d/catalogue", "/glass3d/design-studio", "/glass3d/structural", "/glass3d/configurator", "/glass3d/library", "/glass3d/realtime", "/glass3d/structural-realtime"]', 'ACTIVE', '{"version": "1.0.0", "type": "add-on", "requires": ["SALES", "ESTIMATION"]}', 130),
    ('GLASS_3D_STUDIO.DESIGN_STUDIO', '3D Design Studio', 'Parametric 3D glass modeling, shapes, curvature, and optical preview', 'GLASS_3D_STUDIO', NULL, 'ENGINEERING', false, true, '[]', '["GLASS3D_VIEW", "/api/glass3d/**"]', '["/glass3d/design-studio"]', 'ACTIVE', '{}', 131),
    ('GLASS_3D_STUDIO.CONFIGURATOR', '3D Glass Configurator', 'Save, approve, and link 3D glass configurations to ERP quotations and orders', 'GLASS_3D_STUDIO', NULL, 'ENGINEERING', false, true, '[]', '["GLASS3D_CREATE", "/api/glass3d/configurations/**"]', '["/glass3d/configurator"]', 'ACTIVE', '{}', 132),
    ('GLASS_3D_STUDIO.MODEL_LIBRARY', '3D Model Library', 'Upload, version, publish, and preview tenant-scoped GLB/glTF 3D assets', 'GLASS_3D_STUDIO', NULL, 'ENGINEERING', false, true, '[]', '["GLASS3D_UPLOAD", "/api/glass3d/models/**"]', '["/glass3d/library", "/glass3d/catalogue"]', 'ACTIVE', '{}', 133),
    ('GLASS_3D_STUDIO.EXPORT', '3D GLB & Technical Export', 'Export parametric GLB 2.0 3D models, JSON/CSV specs, and PDF engineering reports', 'GLASS_3D_STUDIO', NULL, 'ENGINEERING', false, true, '[]', '["GLASS3D_EXPORT", "/api/glass3d/export/**"]', '["/glass3d/configurator"]', 'ACTIVE', '{}', 134),
    ('GLASS_CONFIGURATOR', 'Glass Configuration Engine', 'Rule-based multi-layer glass configuration, glazing validation, and dynamic BOM/routing generation', 'ESTIMATION', NULL, 'DOMAIN_B', false, false, '["ESTIMATION"]', '["GLASS.CONFIG.MANAGE", "/api/v1/glass-configurations/**"]', '["/glass-configurator"]', 'ACTIVE', '{"increment": "M1", "domain": "B"}', 210),
    ('CUTTING_OPTIMIZATION_AI', 'AI Glass Cutting & Yield Optimization', 'Multi-order 2D nesting optimization SPI, remnant offcut tracking, and machine export adapters', 'ESTIMATION', NULL, 'DOMAIN_B', false, false, '["ESTIMATION", "INVENTORY"]', '["CUTTING.OPTIMIZE", "CUTTING.EXPORT", "/api/v1/cutting-optimizations/**"]', '["/cutting-optimization"]', 'ACTIVE', '{"increment": "M1", "domain": "B"}', 220),
    ('ADVANCED_PLANNING', 'Advanced Finite-Capacity Planning', 'Finite-capacity shift & furnace batch scheduling, bottleneck detection, and dynamic rescheduling', 'PRODUCTION', NULL, 'DOMAIN_B', false, false, '["PRODUCTION"]', '["PLANNING.SCHEDULE", "/api/v1/planning/finite-schedule/**", "/api/v1/planning/bottlenecks/**", "/api/v1/planning/reschedule/**"]', '["/planning"]', 'ACTIVE', '{"increment": "M1", "domain": "B"}', 230),
    ('DIGITAL_PASSPORT', 'Digital Glass Passport', 'End-to-end per-lite traceability passport with QR-based permission-controlled lifecycle timeline', 'PRODUCTION', NULL, 'DOMAIN_B', false, false, '["PRODUCTION"]', '["PASSPORT.VIEW", "PASSPORT.TRACE", "/api/v1/passports/**"]', '["/passports"]', 'ACTIVE', '{"increment": "M1", "domain": "B"}', 240),
    ('QUALITY_INTELLIGENCE', 'Advanced Quality Intelligence', 'Non-conformance report (NCR) workflow, defect Pareto, SPC analytics, and automatic scrap posting', 'QUALITY', NULL, 'DOMAIN_B', false, false, '["QUALITY"]', '["QUALITY.NCR.MANAGE", "/api/v1/qc/ncrs/**", "/api/v1/qc/analytics/**"]', '["/qc"]', 'ACTIVE', '{"increment": "M1", "domain": "B"}', 250),
    ('COST_INTELLIGENCE', 'Manufacturing Cost Intelligence', 'Planned-vs-actual material, furnace, labor, rework, and scrap cost ledger and variance analytics', 'FINANCE', NULL, 'DOMAIN_B', false, false, '["FINANCE"]', '["COST_INTELLIGENCE.VIEW", "/api/v1/finance/manufacturing-costs/**"]', '["/finance"]', 'ACTIVE', '{"increment": "M1", "domain": "B"}', 260),
    ('LANGUAGE_ENABLED', 'Tenant Multilingual Support', 'Controls tenant-wide English and Arabic language selection with RTL/LTR rendering', 'PLATFORM', NULL, 'PLATFORM', false, false, '[]', '["COMPANY.ADMIN", "/api/v1/tenants/language"]', '["/settings?tab=language"]', 'ACTIVE', '{"languages":["en","ar"],"default":"en"}', 10)
ON CONFLICT (feature_key) DO NOTHING;

-- STARTER plan features
INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, v.feature_key
FROM subscription_plans p
CROSS JOIN LATERAL (VALUES
    ('CRM'), ('CRM.CUSTOMER_MANAGEMENT'), ('CRM.LEAD_MANAGEMENT'), ('CRM.FOLLOW_UP'),
    ('SALES'), ('SALES.ENQUIRY_MANAGEMENT'), ('SALES.QUOTATION'),
    ('ORGANIZATION'), ('ORGANIZATION.MASTER_DATA'), ('ORGANIZATION.USER_MANAGEMENT'), ('ORGANIZATION.SETTINGS'),
    ('REPORTS'), ('REPORTS.PRODUCTION_DASHBOARD'), ('REPORTS.AUDIT_LOGS')
) AS v(feature_key)
WHERE p.plan_code = 'STARTER'
ON CONFLICT DO NOTHING;

-- PROFESSIONAL plan features
INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, v.feature_key
FROM subscription_plans p
CROSS JOIN LATERAL (VALUES
    ('ESTIMATION'), ('ESTIMATION.GLASS_AREA_CALCULATION'), ('ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER'),
    ('ESTIMATION.CUTTING_COST'),
    ('PROCUREMENT'), ('PROCUREMENT.SUPPLIER_MANAGEMENT'), ('PROCUREMENT.PURCHASE_ORDER'), ('PROCUREMENT.GOODS_RECEIPT'),
    ('INVENTORY'), ('INVENTORY.STOCK_MANAGEMENT'), ('INVENTORY.STOCK_RESERVATION'),
    ('PRODUCTION'), ('PRODUCTION.WORK_ORDER'), ('PRODUCTION.JOB_CARD'), ('PRODUCTION.QR_SCANNING'),
    ('QUALITY'), ('QUALITY.INSPECTION'),
    ('PACKING'), ('PACKING.RACK_MANAGEMENT'),
    ('DISPATCH'), ('DISPATCH.DELIVERY'),
    ('FINANCE'), ('FINANCE.CUSTOMER_INVOICE'),
    ('SALES.QUOTATION_APPROVAL')
) AS v(feature_key)
WHERE p.plan_code = 'PROFESSIONAL'
ON CONFLICT DO NOTHING;

-- BUSINESS plan features
INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, v.feature_key
FROM subscription_plans p
CROSS JOIN LATERAL (VALUES
    ('PRODUCTION.QR_SCANNING.OFFLINE_MODE'),
    ('PRODUCTION.SHIFT_HANDOVER'), ('PRODUCTION.WORK_CENTER_DOWNTIME'),
    ('QUALITY.INSPECTION.CERTIFICATES'), ('QUALITY.REWORK'),
    ('GLASS_3D_STUDIO'), ('GLASS_3D_STUDIO.DESIGN_STUDIO'), ('GLASS_3D_STUDIO.CONFIGURATOR'),
    ('GLASS_3D_STUDIO.MODEL_LIBRARY'), ('GLASS_3D_STUDIO.EXPORT')
) AS v(feature_key)
WHERE p.plan_code = 'BUSINESS'
ON CONFLICT DO NOTHING;

-- ENTERPRISE receives every registered feature (will be synced from platform_features at runtime)
-- For now, insert all known feature keys from FeatureRegistryCatalog
INSERT INTO subscription_plan_features (plan_id, feature_key)
SELECT p.id, v.feature_key
FROM subscription_plans p
CROSS JOIN LATERAL (VALUES
    ('CRM'), ('CRM.CUSTOMER_MANAGEMENT'), ('CRM.LEAD_MANAGEMENT'), ('CRM.FOLLOW_UP'),
    ('SALES'), ('SALES.ENQUIRY_MANAGEMENT'), ('SALES.QUOTATION'), ('SALES.QUOTATION_APPROVAL'),
    ('SITE_SURVEY'),
    ('ESTIMATION'), ('ESTIMATION.GLASS_AREA_CALCULATION'), ('ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER'), ('ESTIMATION.CUTTING_COST'),
    ('PROCUREMENT'), ('PROCUREMENT.SUPPLIER_MANAGEMENT'), ('PROCUREMENT.PURCHASE_ORDER'), ('PROCUREMENT.GOODS_RECEIPT'),
    ('INVENTORY'), ('INVENTORY.STOCK_MANAGEMENT'), ('INVENTORY.STOCK_RESERVATION'),
    ('PRODUCTION'), ('PRODUCTION.WORK_ORDER'), ('PRODUCTION.JOB_CARD'), ('PRODUCTION.QR_SCANNING'), ('PRODUCTION.QR_SCANNING.OFFLINE_MODE'), ('PRODUCTION.SHIFT_HANDOVER'), ('PRODUCTION.WORK_CENTER_DOWNTIME'),
    ('QUALITY'), ('QUALITY.INSPECTION'), ('QUALITY.INSPECTION.CERTIFICATES'), ('QUALITY.REWORK'),
    ('PACKING'), ('PACKING.RACK_MANAGEMENT'),
    ('DISPATCH'), ('DISPATCH.DELIVERY'),
    ('PROJECTS'),
    ('FINANCE'), ('FINANCE.CUSTOMER_INVOICE'),
    ('REPORTS'), ('REPORTS.PRODUCTION_DASHBOARD'), ('REPORTS.AUDIT_LOGS'),
    ('ORGANIZATION'), ('ORGANIZATION.MASTER_DATA'), ('ORGANIZATION.USER_MANAGEMENT'), ('ORGANIZATION.SETTINGS'),
    ('GLASS_3D_STUDIO'), ('GLASS_3D_STUDIO.DESIGN_STUDIO'), ('GLASS_3D_STUDIO.CONFIGURATOR'), ('GLASS_3D_STUDIO.MODEL_LIBRARY'), ('GLASS_3D_STUDIO.EXPORT'),
    ('GLASS_CONFIGURATOR'), ('CUTTING_OPTIMIZATION_AI'), ('ADVANCED_PLANNING'), ('DIGITAL_PASSPORT'), ('QUALITY_INTELLIGENCE'), ('COST_INTELLIGENCE'),
    ('LANGUAGE_ENABLED')
) AS v(feature_key)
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
    ('SALES_QUOTATIONS',       'Maximum sales orders'),
    ('FINANCE_INVOICES',       'Maximum customer invoices'),
    ('INVENTORY_SKUS',         'Maximum raw material SKUs'),
    ('INVENTORY_WAREHOUSES',   'Maximum warehouses'),
    ('PRODUCTION_ACTIVE_JOBS', 'Maximum concurrently active job cards'),
    ('PRODUCTION_INSIGHTS',    'Production insights and analytics')
) AS q(quota_code, description) ON true
WHERE p.plan_code = 'ENTERPRISE'
ON CONFLICT (plan_id, quota_code) DO NOTHING;

-- =====================================================================
-- 6. Reconcile existing tenants onto explicit plan-based subscriptions.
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