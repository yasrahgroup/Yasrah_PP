-- V25: Seed standard enterprise and platform demo users for all 20 personas
-- Ensures all users are provisioned with password123 ($2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi)

-- 0. Ensure role check constraint allows all standard roles
ALTER TABLE users DROP CONSTRAINT IF EXISTS ck_user_role;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN (
    'PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN',
    'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'DEPARTMENT_MANAGER', 'SUPERVISOR', 'EXECUTIVE',
    'ADMIN', 'MANAGER',
    'SALES_MANAGER', 'SALES_EXECUTIVE', 'ESTIMATOR', 'PROCUREMENT_MANAGER', 'STORE_MANAGER',
    'PRODUCTION_MANAGER', 'PRODUCTION_SUPERVISOR', 'PRODUCTION_OPERATOR', 'OPERATOR',
    'CUTTING_OPERATOR', 'GRINDING_OPERATOR', 'TEMPERING_OPERATOR', 'IGU_ASSEMBLY_OPERATOR', 'ASSEMBLY_OPERATOR',
    'QUALITY_MANAGER', 'QC_INSPECTOR', 'QC', 'PACKING_OPERATOR', 'PACKING',
    'DISPATCH_MANAGER', 'ACCOUNTANT', 'FINANCE_MANAGER', 'AUDITOR', 'VIEWER'
));

-- 1. Ensure default tenant exists
INSERT INTO tenants (id, slug, name, status, subscription_tier)
VALUES ('00000000-0000-0000-0000-000000000001', 'default', 'Default Glass ERP Tenant', 'ACTIVE', 'ENTERPRISE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO company_settings (tenant_id, company_name, timezone, currency_code)
VALUES ('00000000-0000-0000-0000-000000000001', 'Glass ERP Plant', 'Asia/Dubai', 'USD')
ON CONFLICT (tenant_id) DO NOTHING;

-- 1. Seed Platform Super Admin users (tenant_id is NULL for platform roles)
INSERT INTO users (
    id,
    tenant_id,
    username,
    email,
    password_hash,
    full_name,
    role,
    active,
    account_status,
    created_at,
    updated_at
) VALUES 
(
    '00000000-0000-0000-0000-000000000099',
    NULL,
    'superadmin',
    'superadmin@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Platform Super Admin',
    'PLATFORM_SUPER_ADMIN',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000098',
    NULL,
    'admin',
    'admin@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'System Administrator',
    'PLATFORM_SUPER_ADMIN',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000097',
    NULL,
    'support',
    'support@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Platform Support Specialist',
    'PLATFORM_SUPPORT',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
)
ON CONFLICT (username) DO UPDATE 
SET role = EXCLUDED.role, 
    tenant_id = NULL, 
    password_hash = '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    active = TRUE, 
    account_status = 'ACTIVE';

-- 2. Seed company executive, manager, and operator personas for 'default' tenant
INSERT INTO users (
    id,
    tenant_id,
    username,
    email,
    password_hash,
    full_name,
    role,
    active,
    account_status,
    created_at,
    updated_at
) VALUES 
-- Executive & Plant Management
(
    '00000000-0000-0000-0000-000000000005',
    '00000000-0000-0000-0000-000000000001',
    'owner',
    'owner@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Tariq Al-Mansoor',
    'COMPANY_OWNER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000006',
    '00000000-0000-0000-0000-000000000001',
    'companyadmin',
    'companyadmin@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Sarah Jenkins',
    'COMPANY_ADMIN',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000010',
    '00000000-0000-0000-0000-000000000001',
    'ahmed',
    'ahmed@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Ahmed Khan',
    'PRODUCTION_MANAGER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
-- Commercial & Sales
(
    '00000000-0000-0000-0000-000000000020',
    '00000000-0000-0000-0000-000000000001',
    'sales',
    'sales@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Khalid Mansoor',
    'SALES_MANAGER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000021',
    '00000000-0000-0000-0000-000000000001',
    'estimator',
    'estimator@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Zainab Ali',
    'ESTIMATOR',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
-- Supply Chain & Procurement
(
    '00000000-0000-0000-0000-000000000025',
    '00000000-0000-0000-0000-000000000001',
    'procurement',
    'procurement@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Faisal Al-Zaabi',
    'PROCUREMENT_MANAGER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000026',
    '00000000-0000-0000-0000-000000000001',
    'warehouse',
    'warehouse@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Bilal Siddiqui',
    'STORE_MANAGER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
-- Shop-Floor Operators (Steps 3 to 6)
(
    '00000000-0000-0000-0000-000000000011',
    '00000000-0000-0000-0000-000000000001',
    'rashid',
    'rashid@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Rashid (OP-001)',
    'CUTTING_OPERATOR',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000014',
    '00000000-0000-0000-0000-000000000001',
    'joseph',
    'joseph@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Joseph (OP-002)',
    'GRINDING_OPERATOR',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000015',
    '00000000-0000-0000-0000-000000000001',
    'arun',
    'arun@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Arun (OP-003)',
    'TEMPERING_OPERATOR',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000016',
    '00000000-0000-0000-0000-000000000001',
    'imran',
    'imran@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Imran (OP-004)',
    'ASSEMBLY_OPERATOR',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
-- Quality & Inspection (Steps 7 & 9)
(
    '00000000-0000-0000-0000-000000000012',
    '00000000-0000-0000-0000-000000000001',
    'mohammed',
    'mohammed@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Mohammed (OP-005)',
    'QC',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000017',
    '00000000-0000-0000-0000-000000000001',
    'qcmgr',
    'qcmgr@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Dr. Hassan Qasimi',
    'QUALITY_MANAGER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
-- Packing, Dispatch & Logistics (Steps 8 & 10)
(
    '00000000-0000-0000-0000-000000000013',
    '00000000-0000-0000-0000-000000000001',
    'suresh',
    'suresh@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Suresh (OP-006)',
    'PACKING',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000028',
    '00000000-0000-0000-0000-000000000001',
    'dispatch',
    'dispatch@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Nasser Al-Nuaimi',
    'DISPATCH_MANAGER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
-- Finance & Compliance
(
    '00000000-0000-0000-0000-000000000030',
    '00000000-0000-0000-0000-000000000001',
    'finance',
    'finance@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Fatima Al-Marzooqi',
    'FINANCE_MANAGER',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
),
(
    '00000000-0000-0000-0000-000000000031',
    '00000000-0000-0000-0000-000000000001',
    'auditor',
    'auditor@yasrah.local',
    '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    'Kareem Audit',
    'AUDITOR',
    TRUE,
    'ACTIVE',
    NOW(),
    NOW()
)
ON CONFLICT (username) DO UPDATE 
SET full_name = EXCLUDED.full_name,
    role = EXCLUDED.role,
    password_hash = '$2a$12$y87RsIysP6Xi6sxScTWHNOo.Un0R0gkaZvwZ9VteQf/payzn6qAgi',
    active = TRUE, 
    account_status = 'ACTIVE';
