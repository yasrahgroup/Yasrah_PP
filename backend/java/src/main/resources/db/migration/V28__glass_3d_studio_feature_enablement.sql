-- Add Glass 3D Studio feature to the Centralized Feature Registry
-- This makes the module independently switchable through the Platform Super Admin's Feature Enablement Module

INSERT INTO platform_features (
    feature_key,
    name,
    description,
    parent_module,
    category,
    is_module,
    default_available,
    dependencies_json,
    api_permissions_json,
    ui_navigation_json,
    status,
    metadata_json,
    sort_order
) VALUES (
    'GLASS_3D_STUDIO',
    'Glass 3D Studio',
    'Interactive 3D glass product visualization, design customization, structural diagrams, and architectural visualization module',
    'GLASS_3D_STUDIO',
    'ADDON',
    true,
    true,
    '["SALES", "ESTIMATION", "PRODUCTION"]',
    '["glass3d:view", "glass3d:create", "glass3d:edit", "glass3d:upload", "glass3d:approve", "glass3d:publish", "glass3d:export", "glass3d:manage-templates", "glass3d:settings"]',
    '["/glass3d/catalogue", "/glass3d/design-studio", "/glass3d/structural", "/glass3d/configurator", "/glass3d/library"]',
    'ACTIVE',
    '{"version": "1.0.0", "type": "add-on", "requires": ["SALES", "ESTIMATION"]}',
    100
) ON CONFLICT (feature_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    parent_module = EXCLUDED.parent_module,
    category = EXCLUDED.category,
    is_module = EXCLUDED.is_module,
    default_available = EXCLUDED.default_available,
    dependencies_json = EXCLUDED.dependencies_json,
    api_permissions_json = EXCLUDED.api_permissions_json,
    ui_navigation_json = EXCLUDED.ui_navigation_json,
    status = EXCLUDED.status,
    metadata_json = EXCLUDED.metadata_json,
    sort_order = EXCLUDED.sort_order,
    updated_at = now();

-- Enable the feature for the default tenant
INSERT INTO tenant_features (
    tenant_id,
    feature_key,
    enabled,
    availability_status,
    config_json,
    effective_from,
    updated_at
) VALUES (
    '00000000-0000-0000-0000-000000000001',
    'GLASS_3D_STUDIO',
    true,
    'ACTIVE',
    '{"max_models": 1000, "max_file_size_mb": 100, "allowed_formats": ["glb", "gltf"]}',
    now(),
    now()
) ON CONFLICT (tenant_id, feature_key) DO UPDATE SET
    enabled = EXCLUDED.enabled,
    availability_status = EXCLUDED.availability_status,
    config_json = EXCLUDED.config_json,
    effective_from = EXCLUDED.effective_from,
    updated_at = now();
