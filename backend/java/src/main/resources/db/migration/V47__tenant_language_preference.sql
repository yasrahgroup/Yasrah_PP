ALTER TABLE company_settings
    ADD COLUMN IF NOT EXISTS language VARCHAR(2) NOT NULL DEFAULT 'en';

ALTER TABLE company_settings
    DROP CONSTRAINT IF EXISTS company_settings_language_check;

ALTER TABLE company_settings
    ADD CONSTRAINT company_settings_language_check CHECK (language IN ('en', 'ar'));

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
    'LANGUAGE_ENABLED',
    'Tenant Multilingual Support',
    'Controls tenant-wide English and Arabic language selection with RTL/LTR rendering',
    'PLATFORM',
    'PLATFORM',
    false,
    false,
    '[]',
    '["COMPANY.ADMIN", "/api/v1/tenants/language"]',
    '["/settings?tab=language"]',
    'ACTIVE',
    '{"languages":["en","ar"],"default":"en"}',
    10
) ON CONFLICT (feature_key) DO UPDATE SET
    name = EXCLUDED.name,
    description = EXCLUDED.description,
    status = EXCLUDED.status,
    metadata_json = EXCLUDED.metadata_json;
