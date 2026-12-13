import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAppStore } from '../../shared/useAppStore';
import { mesApi } from '../../api/client';

export interface MobilePermissionContextValue {
  userPermissions: Set<string>;
  userRole: string | null;
  userId: string | null;
  tenantId: string | null;
  isPlatformRole: boolean;
  isLoading: boolean;
  /** True when permission resolution could not reach the backend; protected checks fail closed. */
  isDegraded: boolean;
  error: string | null;
  hasPermission: (permissionCode: string | undefined | null) => boolean;
  hasAnyPermission: (permissionCodes: readonly string[]) => boolean;
  hasAllPermissions: (permissionCodes: readonly string[]) => boolean;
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

const MobilePermissionContext = createContext<MobilePermissionContextValue | null>(null);

const PLATFORM_ROLES = new Set([
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'PLATFORM_SUPPORT',
  'PLATFORM_OPERATIONS',
  'PLATFORM_AUDITOR',
]);

export function MobilePermissionProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAppStore();
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isDegraded, setIsDegraded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPlatformRole, setIsPlatformRole] = useState(false);

  const loadFromServer = useCallback(async () => {
    try {
      const response = await mesApi.auth.me();
      const meUser = response.data as unknown as Record<string, unknown> | undefined;
      if (meUser?.permissions && Array.isArray(meUser.permissions)) {
        const perms = meUser.permissions.filter((p): p is string => typeof p === 'string');
        setPermissions(new Set(perms.map((p) => p.toUpperCase())));
      } else {
        setPermissions(new Set());
      }
      setIsDegraded(false);
      setError(null);
    } catch (err: unknown) {
      // Fail closed: never synthesize fallback grants when authorization backend is unreachable.
      // Keep authentication active while locking protected operations until recovery.
      setPermissions(new Set());
      setIsDegraded(true);
      setError(err instanceof Error ? err.message : 'Permissions service temporarily unavailable');
    }
  }, []);

  useEffect(() => {
    const loadPermissions = async () => {
      if (!user || !isAuthenticated) {
        setPermissions(new Set());
        setIsDegraded(false);
        setError(null);
        setIsPlatformRole(false);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      const role = (user.role ?? '').toUpperCase();
      setIsPlatformRole(PLATFORM_ROLES.has(role));

      await loadFromServer();
      setIsLoading(false);
    };

    void loadPermissions();
  }, [user, isAuthenticated, loadFromServer]);

  const hasPermission = useCallback(
    (permissionCode?: string | null): boolean => {
      if (isDegraded || !permissionCode) return false;
      const normalized = permissionCode.toUpperCase();
      if (permissions.has(normalized)) return true;
      return permissions.has(normalized.replace(/\./g, '_')) || permissions.has(normalized.replace(/_/g, '.'));
    },
    [permissions, isDegraded]
  );

  const hasAnyPermission = useCallback(
    (permissionCodes: readonly string[]): boolean => {
      if (isDegraded || !permissionCodes.length) return false;
      return permissionCodes.some((code) => hasPermission(code));
    },
    [hasPermission, isDegraded]
  );

  const hasAllPermissions = useCallback(
    (permissionCodes: readonly string[]): boolean => {
      if (isDegraded || !permissionCodes.length) return false;
      return permissionCodes.every((code) => hasPermission(code));
    },
    [hasPermission, isDegraded]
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
      if (!user || isDegraded) return false;
      const userAny = user as unknown as Record<string, string | null | undefined>;
      const userTenantId = userAny.tenant_id ?? userAny.tenantId ?? userAny.company_id ?? null;
      const isSuperAdmin = (user.role ?? '').toUpperCase() === 'PLATFORM_SUPER_ADMIN';

      if (isPlatformRole) {
        if (!isSuperAdmin) return false;
        if (recordTenantId && userTenantId && recordTenantId !== userTenantId) {
          return false;
        }
      } else if (recordTenantId && userTenantId && recordTenantId !== userTenantId) {
        return false;
      }

      switch (scope.toUpperCase()) {
        case 'COMPANY':
          return true;
        case 'BRANCH': {
          const userBranch = userAny.branch_id ?? userAny.branchId ?? userAny.branch ?? null;
          return Boolean(recordBranchId && userBranch && recordBranchId === userBranch);
        }
        case 'DEPARTMENT': {
          const userDept = userAny.department_id ?? userAny.departmentId ?? userAny.department ?? null;
          return Boolean(recordDepartmentId && userDept && recordDepartmentId === userDept);
        }
        case 'ASSIGNED':
          return Boolean(recordAssignedToId && recordAssignedToId === user.id);
        case 'OWN':
          return Boolean(recordOwnerId && recordOwnerId === user.id);
        case 'NONE':
          return false;
        default:
          return false;
      }
    },
    [user, isPlatformRole, isDegraded]
  );

  const refreshPermissions = useCallback(async () => {
    if (user && isAuthenticated) {
      await loadFromServer();
    }
  }, [user, isAuthenticated, loadFromServer]);

  const userAny = user as unknown as Record<string, string | null | undefined> | null;
  const value: MobilePermissionContextValue = {
    userPermissions: permissions,
    userRole: user?.role ?? null,
    userId: user?.id ?? null,
    tenantId: userAny?.tenant_id ?? userAny?.tenantId ?? userAny?.company_id ?? null,
    isPlatformRole,
    isLoading,
    isDegraded,
    error,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    canAccessRecord,
    refreshPermissions,
  };

  return (
    <MobilePermissionContext.Provider value={value}>
      {children}
    </MobilePermissionContext.Provider>
  );
}

export function useMobilePermissions(): MobilePermissionContextValue {
  const context = useContext(MobilePermissionContext);
  if (!context) {
    throw new Error('useMobilePermissions must be used within a MobilePermissionProvider');
  }
  return context;
}

export default MobilePermissionContext;