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
  | 'site-survey:manage';

const ALL_COMPANY_PERMISSIONS: ModulePermission[] = [
  'dashboard:view', 'organization:manage', 'crm:manage', 'sales:read', 'sales:write',
  'procurement:manage', 'inventory:read', 'inventory:write', 'glass-engineering:manage',
  'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly',
  'projects:manage', 'quality:inspect', 'finance:read', 'reporting:view',
  'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:upload', 'glass3d:approve',
  'glass3d:publish', 'glass3d:export', 'glass3d:manage-templates', 'glass3d:settings',
  'site-survey:manage',
];

export const ROLE_PERMISSION_MAP: Record<string, ModulePermission[]> = {
  PLATFORM_SUPER_ADMIN: ['dashboard:view'],
  PLATFORM_ADMIN: ['dashboard:view'],
  PLATFORM_SUPPORT: ['dashboard:view'],
  PLATFORM_SUPPORT_ADMIN: ['dashboard:view'],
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

// Username-based fallback to guarantee strict persona enforcement for standard seeded demo users
const USERNAME_ROLE_FALLBACK: Record<string, string> = {
  joseph: 'GRINDING_OPERATOR',
  rashid: 'CUTTING_OPERATOR',
  arun: 'TEMPERING_OPERATOR',
  imran: 'ASSEMBLY_OPERATOR',
  mohammed: 'QC_INSPECTOR',
  suresh: 'PACKING_OPERATOR',
  ahmed: 'PRODUCTION_MANAGER',
  sales: 'SALES_MANAGER',
  estimator: 'ESTIMATOR',
  procurement: 'PROCUREMENT_MANAGER',
  warehouse: 'STORE_MANAGER',
  finance: 'FINANCE_MANAGER',
  auditor: 'AUDITOR',
  dispatch: 'DISPATCH_MANAGER',
  qcmgr: 'QUALITY_MANAGER',
};

export function resolveUserEffectiveRole(role?: string | null, username?: string | null): string | null {
  if (username && USERNAME_ROLE_FALLBACK[username.toLowerCase()]) {
    return USERNAME_ROLE_FALLBACK[username.toLowerCase()];
  }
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
