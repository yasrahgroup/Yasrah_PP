export type ModulePermission =
  | 'dashboard:view'
  | 'organization:manage'
  | 'crm:manage'
  | 'sales:read'
  | 'sales:write'
  | 'procurement:manage'
  | 'inventory:read'
  | 'inventory:write'
  | 'glass-engineering:manage'
  | 'production:execute'
  | 'production:cutting'
  | 'production:grinding'
  | 'production:tempering'
  | 'production:assembly'
  | 'projects:manage'
  | 'quality:inspect'
  | 'finance:read'
  | 'reporting:view'
  | 'glass3d:view'
  | 'glass3d:create'
  | 'glass3d:edit'
  | 'glass3d:upload'
  | 'glass3d:approve'
  | 'glass3d:publish'
  | 'glass3d:export'
  | 'glass3d:manage-templates'
  | 'glass3d:settings'
  | 'site-survey:manage'
  // Platform-level permissions (match backend Permission enum)
  | 'platform:companies:manage'
  | 'platform:users:manage'
  | 'platform:roles:manage'
  | 'platform:features:manage'
  | 'platform:audit:view'
  | 'platform:system:view'
  | 'platform:super-admin';

const ALL_COMPANY_PERMISSIONS: ModulePermission[] = [
  'dashboard:view', 'organization:manage', 'crm:manage', 'sales:read', 'sales:write',
  'procurement:manage', 'inventory:read', 'inventory:write', 'glass-engineering:manage',
  'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly',
  'projects:manage', 'quality:inspect', 'finance:read', 'reporting:view',
  'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:upload', 'glass3d:approve',
  'glass3d:publish', 'glass3d:export', 'glass3d:manage-templates', 'glass3d:settings',
  'site-survey:manage',
];

const PLATFORM_SUPER_ADMIN_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:companies:manage',
  'platform:users:manage',
  'platform:roles:manage',
  'platform:features:manage',
  'platform:audit:view',
  'platform:system:view',
  'platform:super-admin',
];

const PLATFORM_ADMIN_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:companies:manage',
  'platform:users:manage',
  'platform:roles:manage',
  'platform:features:manage',
  'platform:audit:view',
  'platform:system:view',
];

const PLATFORM_SUPPORT_ADMIN_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:audit:view',
  'platform:system:view',
];

const PLATFORM_SUPPORT_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:system:view',
];

export const ROLE_PERMISSION_MAP: Record<string, ModulePermission[]> = {
  PLATFORM_SUPER_ADMIN: PLATFORM_SUPER_ADMIN_PERMISSIONS,
  PLATFORM_ADMIN: PLATFORM_ADMIN_PERMISSIONS,
  PLATFORM_SUPPORT: PLATFORM_SUPPORT_PERMISSIONS,
  PLATFORM_SUPPORT_ADMIN: PLATFORM_SUPPORT_ADMIN_PERMISSIONS,
  COMPANY_OWNER: ALL_COMPANY_PERMISSIONS,
  COMPANY_SUPER_ADMIN: ALL_COMPANY_PERMISSIONS,
  COMPANY_ADMIN: ALL_COMPANY_PERMISSIONS,
  ADMIN: ALL_COMPANY_PERMISSIONS,
  MANAGER: ALL_COMPANY_PERMISSIONS,
  DEPARTMENT_MANAGER: ALL_COMPANY_PERMISSIONS,
  SUPERVISOR: ['dashboard:view', 'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly', 'inventory:read', 'quality:inspect'],
  EXECUTIVE: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write', 'reporting:view', 'glass3d:view', 'glass3d:export'],
  SALES_MANAGER: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write', 'reporting:view', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export', 'site-survey:manage'],
  SALES_EXECUTIVE: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export', 'site-survey:manage'],
  ESTIMATOR: ['dashboard:view', 'glass-engineering:manage', 'sales:read', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export', 'site-survey:manage'],
  PROCUREMENT_MANAGER: ['dashboard:view', 'procurement:manage', 'inventory:read', 'reporting:view'],
  STORE_MANAGER: ['dashboard:view', 'inventory:read', 'inventory:write'],
  PRODUCTION_MANAGER: [
    'dashboard:view',
    'glass-engineering:manage',
    'projects:manage',
    'production:execute',
    'production:cutting',
    'production:grinding',
    'production:tempering',
    'production:assembly',
    'inventory:read',
    'quality:inspect',
    'reporting:view',
    'glass3d:view',
    'glass3d:create',
    'glass3d:edit',
    'glass3d:upload',
    'glass3d:approve',
    'glass3d:publish',
    'glass3d:export',
    'glass3d:manage-templates',
    'glass3d:settings',
  ],
  PRODUCTION_SUPERVISOR: [
    'dashboard:view',
    'production:execute',
    'production:cutting',
    'production:grinding',
    'production:tempering',
    'production:assembly',
    'inventory:read',
    'glass3d:view',
    'glass3d:export',
  ],
  PRODUCTION_OPERATOR: ['dashboard:view', 'inventory:read', 'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly'],
  OPERATOR: ['dashboard:view', 'inventory:read', 'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly'],

  // Station-Specific Operator Roles (Strict Granular Access)
  CUTTING_OPERATOR: ['dashboard:view', 'production:cutting'],
  GRINDING_OPERATOR: ['dashboard:view', 'production:grinding'],
  TEMPERING_OPERATOR: ['dashboard:view', 'production:tempering'],
  IGU_ASSEMBLY_OPERATOR: ['dashboard:view', 'production:assembly'],
  ASSEMBLY_OPERATOR: ['dashboard:view', 'production:assembly'],

  // Quality & Inspection
  QC_INSPECTOR: ['dashboard:view', 'quality:inspect', 'glass3d:view', 'glass3d:export'],
  QC: ['dashboard:view', 'quality:inspect', 'glass3d:view', 'glass3d:export'],
  QUALITY_MANAGER: ['dashboard:view', 'quality:inspect', 'reporting:view', 'glass3d:view', 'glass3d:export'],

  // Packing & Dispatch
  PACKING_OPERATOR: ['dashboard:view', 'sales:read', 'inventory:read', 'inventory:write'],
  PACKING: ['dashboard:view', 'sales:read', 'inventory:read', 'inventory:write'],
  DISPATCH_MANAGER: ['dashboard:view', 'sales:read', 'sales:write', 'inventory:read', 'inventory:write', 'reporting:view'],

  // Finance & Audit
  ACCOUNTANT: ['dashboard:view', 'sales:read', 'finance:read', 'reporting:view'],
  FINANCE_MANAGER: ['dashboard:view', 'sales:read', 'finance:read', 'reporting:view'],
  AUDITOR: ['dashboard:view', 'sales:read', 'inventory:read', 'finance:read', 'reporting:view'],
  VIEWER: ['dashboard:view', 'reporting:view'],
};

/**
 * Maps frontend module permissions to backend permission codes (any-of match).
 * Codes are checked against the effective permission set returned by
 * /api/v1/authz/permissions (both dot-codes and enum names are accepted).
 * Module permissions absent from this map have no backend equivalent
 * (e.g. station-scoped production permissions) and fall back to the role map.
 */
export const MODULE_PERMISSION_BACKEND_CODES: Partial<Record<ModulePermission, string[]>> = {
  'organization:manage': ['ORGANIZATION.MANAGE', 'ORGANIZATION_MANAGE'],
  'crm:manage': ['CRM.MANAGE'],
  'sales:read': ['SALES.READ'],
  'sales:write': ['SALES.WRITE'],
  'procurement:manage': ['PROCUREMENT.READ', 'PROCUREMENT.WRITE'],
  'inventory:read': ['INVENTORY.READ'],
  'inventory:write': ['INVENTORY.WRITE'],
  'glass-engineering:manage': ['GLASS_ENGINEERING.MANAGE'],
  'production:execute': ['PRODUCTION.EXECUTE'],
  'projects:manage': ['PROJECTS.MANAGE', 'PROJECTS.VIEW', 'PROJECTS.WRITE'],
  'quality:inspect': ['QUALITY.INSPECT', 'QUALITY_INSPECT'],
  'finance:read': ['FINANCE.READ'],
  'reporting:view': ['REPORTING.VIEW'],
  'glass3d:view': ['GLASS3D.VIEW'],
  'glass3d:create': ['GLASS3D.MANAGE'],
  'glass3d:edit': ['GLASS3D.MANAGE'],
  'glass3d:upload': ['GLASS3D.MANAGE'],
  'glass3d:approve': ['GLASS3D.MANAGE'],
  'glass3d:publish': ['GLASS3D.MANAGE'],
  'glass3d:export': ['GLASS3D.VIEW', 'GLASS3D.MANAGE'],
  'glass3d:manage-templates': ['GLASS3D.MANAGE'],
  'glass3d:settings': ['GLASS3D.MANAGE'],
  'platform:companies:manage': ['PLATFORM.COMPANY.MANAGE'],
  'platform:users:manage': ['PLATFORM.USER.MANAGE'],
  'platform:roles:manage': ['PLATFORM.ROLE.MANAGE'],
  'platform:features:manage': ['PLATFORM.FEATURE_CONFIGURATION.MANAGE'],
  'platform:audit:view': ['PLATFORM.AUDIT_LOG.VIEW', 'AUDIT.VIEW'],
  'platform:system:view': ['PLATFORM.MONITORING.VIEW'],
};

export function backendCodesForModulePermission(permission: ModulePermission): string[] | undefined {
  return MODULE_PERMISSION_BACKEND_CODES[permission];
}

// Roles are resolved exclusively from the authenticated user's backend-assigned role.
// Username-based role inference has been removed: authorization decisions must never
// depend on the username string.
export function resolveUserEffectiveRole(role?: string | null, _username?: string | null): string | null {
  return role ? role.toUpperCase() : null;
}

export function getUserPermissions(role?: string | null, username?: string | null): ModulePermission[] {
  const effectiveRole = resolveUserEffectiveRole(role, username);
  if (!effectiveRole) return [];
  return ROLE_PERMISSION_MAP[effectiveRole] ?? [];
}

export function hasModulePermission(
  role: string | undefined | null,
  permission: ModulePermission,
  username?: string | null
): boolean {
  const perms = getUserPermissions(role, username);
  if (perms.includes(permission)) return true;

  // Station permissions are satisfied if the user has overarching production:execute
  const stationPermissions: ModulePermission[] = [
    'production:cutting',
    'production:grinding',
    'production:tempering',
    'production:assembly',
  ];
  if (stationPermissions.includes(permission) && perms.includes('production:execute')) {
    return true;
  }

  return false;
}
