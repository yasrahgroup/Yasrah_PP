import { hasModulePermission, isPlatformRoleName, resolveUserEffectiveRole, type ModulePermission } from './permissions';

/**
 * Maps navigation paths to required permissions for RBAC enforcement.
 * Used by both navigation filtering and route guards.
 * DEFAULT DENY: Any route not listed here requires explicit authorization or is denied.
 */
export const PATH_PERMISSIONS: Record<string, ModulePermission> = {
  // Workspace
  '/dashboard': 'dashboard:view',
  '/ai-intelligence': 'dashboard:view',
  '/commercial-readiness': 'dashboard:view',
  '/templates': 'dashboard:view',
  '/notifications': 'dashboard:view',

  // Business Operations
  '/crm': 'crm:manage',
  '/customers': 'crm:manage',
  '/sales': 'sales:read',
  '/quotations': 'sales:read',
  '/sales-orders': 'sales:write',
  '/site-surveys': 'site-survey:manage',
  '/estimations': 'glass-engineering:manage',
  '/glass-configurations': 'glass-engineering:manage',
  '/purchasing': 'procurement:manage',
  '/purchase': 'procurement:manage',
  '/procurement': 'procurement:manage',
  '/requisitions': 'procurement:manage',
  '/supplier-quotations': 'procurement:manage',
  '/grns': 'procurement:manage',
  '/inspections': 'procurement:manage',
  '/invoices': 'procurement:manage',
  '/returns': 'procurement:manage',
  '/warehouses': 'procurement:manage',

  // Manufacturing Operations - General
  '/planning': 'production:execute',
  '/machines': 'production:execute',
  '/orders': 'production:execute',
  '/job-cards': 'production:execute',
  '/scan': 'production:execute',
  '/work-centers': 'production:execute',
  '/work-centers/downtime': 'production:execute',
  '/shift-handovers': 'production:execute',
  '/cutting-optimization': 'production:execute',
  '/cutting-optimization/stock': 'production:execute',
  '/qc': 'quality:inspect',
  '/quality-control': 'quality:inspect',
  '/packing': 'inventory:write',
  '/wip': 'production:execute',

  // Production Station-Specific Paths (Strict Granular Work Station MES)
  '/scan?station=WC-CUT-01': 'production:cutting',
  '/scan?station=WC-EDG-01': 'production:grinding',
  '/scan?station=WC-TMP-01': 'production:tempering',
  '/scan?station=WC-IGU-01': 'production:assembly',

  // Inventory & Warehouse
  '/inventory': 'inventory:read',
  '/inventory/transfers': 'inventory:write',
  '/inventory/adjustments': 'inventory:write',
  '/inventory/scrap': 'inventory:write',
  '/inventory/valuation': 'inventory:read',
  '/inventory/racks': 'inventory:read',
  '/inventory/remnants': 'inventory:read',
  '/dispatch': 'inventory:write',
  '/materials': 'inventory:write',
  '/bom': 'inventory:read',
  '/routings': 'inventory:read',

  // Quality & Maintenance
  '/maintenance': 'production:execute',

  // Glass 3D Studio
  '/glass3d/catalogue': 'glass3d:view',
  '/glass3d/design-studio': 'glass3d:create',
  '/glass3d/structural': 'glass3d:view',
  '/glass3d/configurator': 'glass3d:create',
  '/glass3d/library': 'glass3d:view',
  '/glass3d/realtime': 'glass3d:view',
  '/glass3d/structural-realtime': 'glass3d:view',

  // Insights & Administration
  '/reports': 'reporting:view',
  '/production-reports': 'reporting:view',
  '/master-data': 'organization:manage',
  '/settings': 'organization:manage',
  '/projects': 'projects:manage',
  '/finance': 'finance:read',
  '/billing': 'finance:read',
  '/audit': 'reporting:view',
};

const PLATFORM_TAB_ROLES: Record<string, string[]> = {
  companies: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN', 'PLATFORM_FINANCE_ADMIN'],
  onboarding: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'],
  features: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'],
  registry: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'],
  users: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'],
  roles: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN'],
  audit: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN', 'PLATFORM_AUDITOR'],
  health: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'],
  billing: ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_FINANCE_ADMIN'],
};

/**
 * Get required permission for a given path (handles full path, query strings, and dynamic subroutes)
 */
export function getRequiredPermission(path: string): ModulePermission | undefined {
  // 1. Direct exact match (e.g. /scan?station=WC-EDG-01 or /dashboard)
  if (PATH_PERMISSIONS[path]) return PATH_PERMISSIONS[path];

  const [pathname, search] = path.split('?');

  // 2. Query parameter match (e.g. if extra query params are present like /scan?station=WC-EDG-01&action=START)
  if (search) {
    const params = new URLSearchParams(search);
    const station = params.get('station');
    if (station) {
      const stationKey = `${pathname}?station=${station}`;
      if (PATH_PERMISSIONS[stationKey]) return PATH_PERMISSIONS[stationKey];
    }
  }

  // 3. Dynamic subpath match (e.g., /job-cards/123 -> /job-cards)
  const cleanPath = pathname.split('/').slice(0, 3).join('/');
  return PATH_PERMISSIONS[cleanPath];
}

/**
 * Check if user has permission to access a path.
 * ENFORCES DEFAULT DENY: Unknown protected routes not in PATH_PERMISSIONS are denied by default.
 */
export function canAccessPath(
  path: string,
  role?: string | null,
  username?: string | null,
  checkModulePermission?: (permission: ModulePermission) => boolean | null
): boolean {
  // Effective-permission check when available; falls back to the role map
  // for module permissions without a backend equivalent.
  const permGranted = (permission: ModulePermission): boolean => {
    const effective = checkModulePermission?.(permission);
    return effective ?? hasModulePermission(role, permission, username);
  };
  const [cleanPath, search] = path.split('?');
  const effective = resolveUserEffectiveRole(role, username);
  if (!effective) return false;

  // Platform administration paths
  if (cleanPath.startsWith('/platform-admin')) {
    if (!isPlatformRoleName(effective)) return false;
    if (search) {
      const tab = new URLSearchParams(search).get('tab');
      if (tab && PLATFORM_TAB_ROLES[tab]) {
        return PLATFORM_TAB_ROLES[tab].includes(effective);
      }
    }
    return true;
  }

  // Platform roles are strictly segregated from tenant business pages unless explicit cross-tenant context is granted server-side
  if (isPlatformRoleName(effective)) {
    return false;
  }

  // Bare /scan endpoint: Allow plant managers OR station operators with at least one station permission
  if (cleanPath === '/scan' && !search) {
    return (
      permGranted('production:execute') ||
      hasModulePermission(role, 'production:cutting', username) ||
      hasModulePermission(role, 'production:grinding', username) ||
      hasModulePermission(role, 'production:tempering', username) ||
      hasModulePermission(role, 'production:assembly', username)
    );
  }

  // Shift handovers: Allow plant managers OR station operators
  if (cleanPath === '/shift-handovers') {
    return (
      permGranted('production:execute') ||
      hasModulePermission(role, 'production:cutting', username) ||
      hasModulePermission(role, 'production:grinding', username) ||
      hasModulePermission(role, 'production:tempering', username) ||
      hasModulePermission(role, 'production:assembly', username)
    );
  }

  // Production tracking and completed job cards: allow packing operators
  if (cleanPath === '/wip' || cleanPath === '/audit') {
    if (['PACKING_OPERATOR', 'PACKING'].includes(effective)) {
      return true;
    }
  }

  // Settings tabs: restrict user/role administration strictly to authorized tenant admin roles
  if (cleanPath === '/settings' && search) {
    const tab = new URLSearchParams(search).get('tab');
    if (tab === 'roles') {
      return ['ADMIN', 'MANAGER', 'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN'].includes(effective);
    }
    if (tab === 'users') {
      return ['ADMIN', 'MANAGER', 'COMPANY_OWNER', 'COMPANY_SUPER_ADMIN', 'COMPANY_ADMIN', 'HR_MANAGER', 'DEPARTMENT_MANAGER'].includes(effective);
    }
  }

  // Customer self-service billing portal: strictly restricted to tenant owner, admin, and finance managers
  if (cleanPath === '/billing') {
    return [
      'ADMIN',
      'COMPANY_OWNER',
      'COMPANY_SUPER_ADMIN',
      'COMPANY_ADMIN',
      'TENANT_ADMIN',
      'TENANT_OWNER',
      'FINANCE_MANAGER',
      'FINANCE_ADMIN',
    ].includes(effective);
  }

  const permission = getRequiredPermission(path);
  if (!permission) {
    // DEFAULT DENY FOR UNKNOWN PROTECTED ROUTES
    // Only allow root or explicit unauthenticated public paths
    if (cleanPath === '/' || cleanPath === '/login' || cleanPath === '/health') {
      return true;
    }
    return false;
  }
  
  return permGranted(permission);
}
