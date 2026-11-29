import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuth } from '../authentication/auth-context';
import { usePermissions } from './PermissionContext';
import { useFeatures } from '../features/FeatureContext';
import { filterNavigationCategories, type NavCategory } from '../navigation/navigation';
import { NAVIGATION_CATEGORIES } from '../navigation/navigation';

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
    isLoading,
    hasAnyPermission,
    hasAllPermissions,
    refreshPermissions,
  } = usePermissions();
  const { features: enabledFeatures } = useFeatures();

  const canAccessPath = (_path: string): boolean => {
    if (isLoading) return false;
    if (isPlatformRole) return true;
    // Path permission checking is done in navigation filtering
    return true;
  };

  const canAccessModule = (moduleKey: string): boolean => {
    if (isLoading) return false;
    if (isPlatformRole) return true;
    // Check if user has any permission for this module
    for (const perm of userPermissions) {
      if (perm.startsWith(moduleKey.toUpperCase() + '.')) {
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
      if (!permissionCode) return false;
      if (isLoading) return false;
      if (isPlatformRole) return true;
      const codes = Array.isArray(permissionCode) ? permissionCode : [permissionCode];
      return hasAllPermissions(codes);
    },
    hasAnyPermission: (permissionCodes) => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
      return hasAnyPermission(permissionCodes);
    },
    hasAllPermissions: (permissionCodes) => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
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