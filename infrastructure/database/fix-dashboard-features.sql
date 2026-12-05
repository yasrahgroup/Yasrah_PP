-- Fix for Dashboard and CRM Feature Enablement
-- This script ensures the default tenant has all necessary features enabled

-- Ensure default tenant exists
INSERT INTO tenants (id, slug, name, status, subscription_tier, is_demo, config_version, capabilities_json, created_at, updated_at)
VALUES (
    '00000000-0000-0000-0000-000000000001'::uuid,
    'default',
    'Default Glass ERP Tenant',
    'ACTIVE',
    'ENTERPRISE',
    false,
    1,
    '{}',
    NOW(),
    NOW()
) ON CONFLICT (id) DO UPDATE SET
    status = 'ACTIVE',
    subscription_tier = 'ENTERPRISE',
    is_demo = false,
    updated_at = NOW();

-- Enable core features for default tenant
-- Modules
INSERT INTO tenant_features (tenant_id, feature_key, enabled, availability_status, effective_from, effective_until, created_at, updated_at)
VALUES
    ('00000000-0000-0000-0000-000000000001'::uuid, 'CRM', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'SALES', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ESTIMATION', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PROCUREMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'INVENTORY', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PRODUCTION', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'QUALITY', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PACKING', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'DISPATCH', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'FINANCE', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'REPORTS', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ORGANIZATION', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'GLASS_3D_STUDIO', true, 'ACTIVE', NOW(), NULL, NOW(), NOW())
ON CONFLICT (tenant_id, feature_key) DO UPDATE SET
    enabled = true,
    availability_status = 'ACTIVE',
    updated_at = NOW();

-- Enable sub-features for default tenant
INSERT INTO tenant_features (tenant_id, feature_key, enabled, availability_status, effective_from, effective_until, created_at, updated_at)
VALUES
    -- CRM sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'CRM.CUSTOMER_MANAGEMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'CRM.LEAD_MANAGEMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'CRM.FOLLOW_UP', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Sales sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'SALES.ENQUIRY_MANAGEMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'SALES.QUOTATION', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'SALES.QUOTATION_APPROVAL', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Estimation sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ESTIMATION.GLASS_AREA_CALCULATION', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ESTIMATION.GLASS_AREA_CALCULATION.OPTIMIZER', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ESTIMATION.CUTTING_COST', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Procurement sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PROCUREMENT.SUPPLIER_MANAGEMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PROCUREMENT.PURCHASE_ORDER', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PROCUREMENT.GOODS_RECEIPT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Inventory sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'INVENTORY.STOCK_MANAGEMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'INVENTORY.STOCK_RESERVATION', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Production sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PRODUCTION.WORK_ORDER', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PRODUCTION.JOB_CARD', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PRODUCTION.QR_SCANNING', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PRODUCTION.QR_SCANNING.OFFLINE_MODE', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PRODUCTION.SHIFT_HANDOVER', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PRODUCTION.WORK_CENTER_DOWNTIME', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Quality sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'QUALITY.INSPECTION', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'QUALITY.INSPECTION.CERTIFICATES', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'QUALITY.REWORK', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Packing & Dispatch sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'PACKING.RACK_MANAGEMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'DISPATCH.DELIVERY', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Finance sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'FINANCE.CUSTOMER_INVOICE', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Reports sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'REPORTS.PRODUCTION_DASHBOARD', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'REPORTS.AUDIT_LOGS', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Organization sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ORGANIZATION.MASTER_DATA', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ORGANIZATION.USER_MANAGEMENT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'ORGANIZATION.SETTINGS', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),

    -- Glass 3D Studio sub-features
    ('00000000-0000-0000-0000-000000000001'::uuid, 'GLASS_3D_STUDIO.DESIGN_STUDIO', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'GLASS_3D_STUDIO.CONFIGURATOR', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'GLASS_3D_STUDIO.MODEL_LIBRARY', true, 'ACTIVE', NOW(), NULL, NOW(), NOW()),
    ('00000000-0000-0000-0000-000000000001'::uuid, 'GLASS_3D_STUDIO.EXPORT', true, 'ACTIVE', NOW(), NULL, NOW(), NOW())
ON CONFLICT (tenant_id, feature_key) DO UPDATE SET
    enabled = true,
    availability_status = 'ACTIVE',
    updated_at = NOW();

-- Update tenant config version to trigger cache refresh
UPDATE tenants SET config_version = config_version + 1, updated_at = NOW() WHERE id = '00000000-0000-0000-0000-000000000001'::uuid;