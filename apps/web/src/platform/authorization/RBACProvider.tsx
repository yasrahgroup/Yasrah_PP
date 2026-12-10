import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from '../authentication/auth-context';
import { usePermissions } from './PermissionContext';
import { useFeatures } from '../features/FeatureContext';
import { filterNavigationCategories, NAVIGATION_CATEGORIES, type NavCategory } from '../navigation/navigation';
import { canAccessPath as checkPathPermission } from './path-permissions';

export interface RBACContextValue {
  userRole: string | null;
  userId: string | null;
  tenantId: string | null;
  isPlatformRole: boolean;
  isLoading: boolean;
  permissions: Set<string>;
  features: Record<string, boolean>;
  filteredNavigation: NavCategory[];
  hasPermission: (permissionCode: string | string[] | undefined | null) => boolean;
  hasAnyPermission: (permissionCodes: string[]) => boolean;
  hasAllPermissions: (permissionCodes: string[]) => boolean;
  canAccessPath: (path: string) => boolean;
  canAccessModule: (moduleKey: string) => boolean;
  refreshPermissions: () => Promise<void>;
}

const RBACContext = createContext<RBACContextValue | null>(null);

export function RBACProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const {
    userPermissions,
    userRole,
    userId,
    tenantId,
    isPlatformRole,
    isPlatformSuperAdmin,
    isLoading,
    hasAnyPermission,
    hasAllPermissions,
    refreshPermissions,
  } = usePermissions();
  const { features: enabledFeatures, isFeatureEnabled } = useFeatures();

  const canAccessPath = (path: string): boolean => {
    if (isLoading) return false;
    return checkPathPermission(path, userRole, user?.username);
  };

  const canAccessModule = (moduleKey: string): boolean => {
    if (isLoading) return false;
    const normalized = moduleKey.toUpperCase();
    if (!isFeatureEnabled(normalized)) return false;
    if (isPlatformSuperAdmin && normalized.startsWith('PLATFORM')) return true;
    for (const perm of userPermissions) {
      if (perm.startsWith(`${normalized}.`) || perm.startsWith(`${normalized}:`)) {
        return true;
      }
    }
    return false;
  };

  const filteredNavigation = useMemo(
    () => filterNavigationCategories(NAVIGATION_CATEGORIES, '', userRole, enabledFeatures, user?.username),
    [userRole, enabledFeatures, user?.username]
  );

  const value: RBACContextValue = {
    userRole,
    userId,
    tenantId,
    isPlatformRole,
    isLoading,
    permissions: userPermissions,
    features: enabledFeatures,
    filteredNavigation,
    hasPermission: (permissionCode) => {
      if (!permissionCode || isLoading) return false;
      const codes = Array.isArray(permissionCode) ? permissionCode : [permissionCode];
      if (isPlatformSuperAdmin && codes.every((c) => c.toUpperCase().startsWith('PLATFORM.'))) {
        return true;
      }
      return hasAllPermissions(codes);
    },
    hasAnyPermission: (permissionCodes) => {
      if (isLoading || permissionCodes.length === 0) return false;
      if (isPlatformSuperAdmin && permissionCodes.every((c) => c.toUpperCase().startsWith('PLATFORM.'))) {
        return true;
      }
      return hasAnyPermission(permissionCodes);
    },
    hasAllPermissions: (permissionCodes) => {
      if (isLoading || permissionCodes.length === 0) return false;
      if (isPlatformSuperAdmin && permissionCodes.every((c) => c.toUpperCase().startsWith('PLATFORM.'))) {
        return true;
      }
      return hasAllPermissions(permissionCodes);
    },
    canAccessPath,
    canAccessModule,
    refreshPermissions,
  };

  return (
    <RBACContext.Provider value={value}>
      {children}
    </RBACContext.Provider>
  );
}

export function useRBAC(): RBACContextValue {
  const context = useContext(RBACContext);
  if (!context) {
    throw new Error('useRBAC must be used within an RBACProvider');
  }
  return context;
}

export default RBACContext;
