import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../authentication/auth-context';
import { useFeatures } from '../features/FeatureContext';
import { authzApi } from '../../shared/api/endpoints';
import { backendCodesForModulePermission, type ModulePermission } from './permissions';

export interface PermissionContextValue {
  userPermissions: Set<string>;
  userRole: string | null;
  userId: string | null;
  tenantId: string | null;
  isPlatformRole: boolean;
  isLoading: boolean;
  hasPermission: (permissionCode: string | undefined | null) => boolean;
  hasAnyPermission: (permissionCodes: readonly string[]) => boolean;
  hasAllPermissions: (permissionCodes: readonly string[]) => boolean;
  /**
   * Checks a frontend module permission (e.g. 'sales:read') against the
   * effective backend permission set. Returns null when the module permission
   * has no backend equivalent so callers can fall back to the role map.
   */
  checkModulePermission: (modulePermission: string) => boolean | null;
  canAccessRecord: (
    scope: string,
    recordId?: string | null,
    recordTenantId?: string | null,
    recordBranchId?: string | null,
    recordDepartmentId?: string | null,
    recordOwnerId?: string | null,
    recordAssignedToId?: string | null
  ) => boolean;
  refreshPermissions: () => Promise<void>;
}

const PermissionContext = createContext<PermissionContextValue | null>(null);

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { user, token } = useAuth();
  const { refreshFeatures } = useFeatures();
  const queryClient = useQueryClient();
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isPlatformRole, setIsPlatformRole] = useState(false);

  const platformRoles = ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'];

  useEffect(() => {
    const loadPermissions = async () => {
      if (!user) {
        setPermissions(new Set());
        setIsLoading(false);
        return;
      }

      const role = (user.role ?? '').toUpperCase();

      // Derive platform-role flag (for display/routing purposes only - NOT for authorization bypass)
      const isPlatform = platformRoles.includes(role);
      setIsPlatformRole(isPlatform);

      // Fetch the user's effective permissions from the server (authenticated client)
      try {
        const data = await authzApi.getMyPermissions(user.id);
        const perms = data.permissions ?? [];
        setPermissions(new Set(perms.map((p: string) => p.toUpperCase())));
      } catch {
        // Fail closed: do not grant permissions when the effective set cannot be verified
        setPermissions(new Set());
      }

      setIsLoading(false);
    };

    void loadPermissions();
  }, [user, token]);

  const hasPermission = useCallback(
    (permissionCode?: string | null): boolean => {
      if (!permissionCode) return false;
      const normalized = permissionCode.toUpperCase();
      if (permissions.has(normalized)) return true;
      // Accept both dot-codes (SALES.READ) and enum names (SALES_READ)
      return permissions.has(normalized.replace(/\./g, '_')) || permissions.has(normalized.replace(/_/g, '.'));
    },
    [permissions]
  );

  const checkModulePermission = useCallback(
    (modulePermission: string): boolean => {
      // Mirror backend behaviour: PLATFORM_SUPER_ADMIN bypasses permission checks
      if ((user?.role ?? '').toUpperCase() === 'PLATFORM_SUPER_ADMIN') {
        return true;
      }
      const codes = backendCodesForModulePermission(modulePermission as ModulePermission);
      if (!codes) return false;  // fail-closed: no backend mapping = denied
      return codes.some((code) => hasPermission(code));
    },
    [hasPermission, user?.role]
  );

  const hasAnyPermission = useCallback(
    (permissionCodes: readonly string[]): boolean => {
      if (!permissionCodes.length) return false;
      return permissionCodes.some((code) => hasPermission(code));
    },
    [hasPermission]
  );

  const hasAllPermissions = useCallback(
    (permissionCodes: readonly string[]): boolean => {
      if (!permissionCodes.length) return true;
      return permissionCodes.every((code) => hasPermission(code));
    },
    [hasPermission]
  );

  const canAccessRecord = useCallback(
    (
      scope: string,
      _recordId?: string | null,
      recordTenantId?: string | null,
      recordBranchId?: string | null,
      recordDepartmentId?: string | null,
      recordOwnerId?: string | null,
      recordAssignedToId?: string | null
    ): boolean => {
      const userObj = user as any;
      if (!user) return false;

      // Platform roles have cross-tenant access
      if (isPlatformRole) {
        return true;
      }

      // Tenant isolation check
      const userTenantId = userObj?.tenantId || userObj?.tenant_id || null;
      if (recordTenantId && userTenantId && recordTenantId !== userTenantId) {
        return false;
      }

      switch (scope) {
        case 'COMPANY':
          return true;
        case 'BRANCH':
          // Require explicit branch membership check - fail closed if no branch ID
          if (!recordBranchId) return false;
          // Check if user has access to this branch (via user.branch or department membership)
          const userBranch = userObj?.branch || userObj?.branch_id;
          return userBranch != null && recordBranchId === userBranch;
        case 'DEPARTMENT':
          // Require explicit department membership check - fail closed if no department ID
          if (!recordDepartmentId) return false;
          // Check if user has access to this department
          const userDepartment = userObj?.department || userObj?.department_id;
          return userDepartment != null && recordDepartmentId === userDepartment;
        case 'ASSIGNED':
          return recordAssignedToId != null && recordAssignedToId === user.id;
        case 'OWN':
          return recordOwnerId != null && recordOwnerId === user.id;
        case 'NONE':
          return true;
        default:
          return false;
      }
    },
    [user, isPlatformRole]
  );

  const refreshPermissions = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['effective-features'] });
    await refreshFeatures();
    // Force re-load permissions
    if (user) {
      try {
        const data = await authzApi.getMyPermissions(user.id);
        const perms = data.permissions ?? [];
        setPermissions(new Set(perms.map((p: string) => p.toUpperCase())));
      } catch {
        // Ignore refresh errors
      }
    }
  }, [queryClient, refreshFeatures, user]);

  const value: PermissionContextValue = {
    userPermissions: permissions,
    userRole: user?.role ?? null,
    userId: user?.id ?? null,
    tenantId: (user as any)?.tenantId || (user as any)?.tenant_id || null,
    isPlatformRole,
    isLoading,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    checkModulePermission,
    canAccessRecord,
    refreshPermissions,
  };

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
}

export function usePermissions(): PermissionContextValue {
  const context = useContext(PermissionContext);
  if (!context) {
    throw new Error('usePermissions must be used within a PermissionProvider');
  }
  return context;
}

export default PermissionContext;
