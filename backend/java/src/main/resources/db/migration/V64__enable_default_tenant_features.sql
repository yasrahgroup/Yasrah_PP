-- V64: Enable all registered platform features for the default ENTERPRISE tenant
-- Ensures fresh databases have the default tenant's core modules enabled (matching ENTERPRISE tier)
INSERT INTO tenant_features (tenant_id, feature_key, enabled, availability_status, effective_from, effective_until, updated_at)
SELECT '00000000-0000-0000-0000-000000000001'::uuid, pf.feature_key, true, 'ACTIVE', NOW(), NULL, NOW()
FROM platform_features pf
ON CONFLICT (tenant_id, feature_key) DO UPDATE SET
    enabled = true,
    availability_status = 'ACTIVE',
    updated_at = NOW();
