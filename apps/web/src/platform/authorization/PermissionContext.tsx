import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../authentication/auth-context';
import { useFeatures } from '../features/FeatureContext';
import { authzApi } from '../../shared/api/endpoints';
import { ProviderErrorBoundary } from '../../shared/components/ProviderErrorBoundary';
import { backendCodesForModulePermission, type ModulePermission } from './permissions';
import {
  evaluateMakerChecker,
  getUserGranularPermissions,
  isPlatformRoleName,
  type MakerCheckerResult,
  type SegregationOperation,
} from './permissions';

interface ExtendedUser {
  id?: string;
  username?: string;
  role?: string;
  active?: boolean;
  tenant_id?: string | null;
  tenantId?: string | null;
  branch_id?: string | null;
  branchId?: string | null;
  branch?: string | null;
  department_id?: string | null;
  departmentId?: string | null;
  department?: string | null;
  permissions?: string[];
}

export interface PermissionContextValue {
  userPermissions: Set<string>;
  userRole: string | null;
  userId: string | null;
  tenantId: string | null;
  isPlatformRole: boolean;
  isPlatformSuperAdmin: boolean;
  isLoading: boolean;
  /** True when the authorization backend could not be reached; protected operations fail closed. */
  isDegraded: boolean;
  error: string | null;
  hasPermission: (permissionCode: string | undefined | null) => boolean;
  hasAnyPermission: (permissionCodes: readonly string[]) => boolean;
  hasAllPermissions: (permissionCodes: readonly string[]) => boolean;
  /**
   * Checks a frontend module permission (e.g. 'sales:read') against the
   * effective backend permission set. Fails closed (returns false) whenever
   * permissions are degraded; returns null only when healthy and no backend
   * equivalent code exists (e.g. dashboard:view).
   */
  checkModulePermission: (modulePermission: string) => boolean | null;
  canApproveOperation: (operation: SegregationOperation, initiatorUserId?: string | null) => MakerCheckerResult;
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
  const [isDegraded, setIsDegraded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPlatformRole, setIsPlatformRole] = useState(false);
  const [isPlatformSuperAdmin, setIsPlatformSuperAdmin] = useState(false);

  const loadFromServer = useCallback(async (currentUser: ExtendedUser) => {
    try {
      const data = await authzApi.getMyPermissions(currentUser.id);
      const serverPerms = (data.permissions ?? []).map((p) => p.toUpperCase());
      const merged = new Set<string>(serverPerms);
      for (const p of getUserGranularPermissions(currentUser.role, currentUser.username)) {
        merged.add(p.toUpperCase());
      }
      setPermissions(merged);
      setIsDegraded(false);
      setError(null);
    } catch (err: unknown) {
      // Fail closed: never synthesize local permission grants when backend authorization is unavailable.
      // Keep the user authenticated while locking protected operations until permissions recover.
      setPermissions(new Set());
      setIsDegraded(true);
      setError(err instanceof Error ? err.message : 'Permissions service temporarily unavailable');
    }
  }, []);

  useEffect(() => {
    const loadPermissions = async () => {
      if (!user || !token) {
        setPermissions(new Set());
        setIsDegraded(false);
        setError(null);
        setIsPlatformRole(false);
        setIsPlatformSuperAdmin(false);
        setIsLoading(false);
        return;
      }

      setIsLoading(true);
      const extUser = user as unknown as ExtendedUser;
      const role = (extUser.role ?? '').toUpperCase();
      setIsPlatformRole(isPlatformRoleName(role));
      setIsPlatformSuperAdmin(role === 'PLATFORM_SUPER_ADMIN');

      await loadFromServer(extUser);
      setIsLoading(false);
    };

    void loadPermissions();
  }, [user, token, loadFromServer]);

  const hasPermission = useCallback(
    (permissionCode?: string | null): boolean => {
      if (isDegraded || !permissionCode) return false;
      const normalized = permissionCode.toUpperCase();
      if (permissions.has(normalized)) return true;
      // Accept both dot-codes (SALES.READ) and enum names (SALES_READ)
      return permissions.has(normalized.replace(/\./g, '_')) || permissions.has(normalized.replace(/_/g, '.'));
    },
    [permissions, isDegraded]
  );

  const checkModulePermission = useCallback(
    (modulePermission: string): boolean | null => {
      // Strict fail-closed when permission resolution is degraded
      if (isDegraded) {
        return false;
      }
      // Mirror backend behaviour: PLATFORM_SUPER_ADMIN bypasses permission checks when healthy
      if ((user?.role ?? '').toUpperCase() === 'PLATFORM_SUPER_ADMIN') {
        return true;
      }
      const codes = backendCodesForModulePermission(modulePermission as ModulePermission);
      if (!codes) return null; // No backend equivalent (e.g. dashboard:view, station-scoped ops) -> fall back to role map
      return codes.some((code) => hasPermission(code));
    },
    [hasPermission, user?.role, isDegraded]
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

  const canApproveOperation = useCallback(
    (operation: SegregationOperation, initiatorUserId?: string | null): MakerCheckerResult => {
      if (!user) {
        return { allowed: false, reason: 'Not authenticated' };
      }
      if (isDegraded) {
        return { allowed: false, reason: 'Permissions service temporarily unavailable' };
      }
      return evaluateMakerChecker({
        actorUserId: user.id,
        actorRole: user.role,
        actorUsername: user.username,
        operation,
        initiatorUserId,
        explicitPermissions: permissions,
      });
    },
    [user, permissions, isDegraded]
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
      const extUser = user as unknown as ExtendedUser;
      const userTenantId = extUser.tenantId || extUser.tenant_id || null;

      // Platform roles do not have unrestricted access to tenant business records without matching grant/scope
      if (isPlatformRole) {
        if (!isPlatformSuperAdmin) return false;
        if (recordTenantId && userTenantId && recordTenantId !== userTenantId) {
          return false;
        }
      } else if (recordTenantId && userTenantId && recordTenantId !== userTenantId) {
        return false;
      }

      const normalizedScope = scope.toUpperCase();
      switch (normalizedScope) {
        case 'COMPANY':
          return true;
        case 'BRANCH': {
          const userBranch = extUser.branchId || extUser.branch_id || extUser.branch || null;
          return Boolean(recordBranchId && userBranch && recordBranchId === userBranch);
        }
        case 'DEPARTMENT': {
          const userDept = extUser.departmentId || extUser.department_id || extUser.department || null;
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
    [user, isPlatformRole, isPlatformSuperAdmin, isDegraded]
  );

  const refreshPermissions = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['effective-features'] });
    await refreshFeatures().catch(() => { });
    if (user) {
      await loadFromServer(user as unknown as ExtendedUser);
    }
  }, [queryClient, refreshFeatures, user, loadFromServer]);

  const extUser = user as unknown as ExtendedUser | null;
  const value: PermissionContextValue = {
    userPermissions: permissions,
    userRole: user?.role ?? null,
    userId: user?.id ?? null,
    tenantId: extUser?.tenantId || extUser?.tenant_id || null,
    isPlatformRole,
    isPlatformSuperAdmin,
    isLoading,
    isDegraded,
    error,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
    checkModulePermission,
    canApproveOperation,
    canAccessRecord,
    refreshPermissions,
  };

  return (
    <PermissionContext.Provider value={value}>
      {children}
    </PermissionContext.Provider>
  );
}

const DEGRADED_PERMISSION_CONTEXT: PermissionContextValue = {
  userPermissions: new Set<string>(),
  userRole: null,
  userId: null,
  tenantId: null,
  isPlatformRole: false,
  isPlatformSuperAdmin: false,
  isLoading: false,
  isDegraded: true,
  error: 'Permissions provider degraded',
  hasPermission: () => false,
  hasAnyPermission: () => false,
  hasAllPermissions: () => false,
  checkModulePermission: () => false,
  canApproveOperation: () => ({ allowed: false, reason: 'Permissions service temporarily unavailable' }),
  canAccessRecord: () => false,
  refreshPermissions: async () => {},
};

export function IsolatedPermissionProvider({ children }: { children: ReactNode }) {
  return (
    <ProviderErrorBoundary
      providerName="PermissionProvider"
      renderProvider={(inner) => <PermissionProvider>{inner}</PermissionProvider>}
      renderFallback={(fallbackChildren) => (
        <PermissionContext.Provider value={DEGRADED_PERMISSION_CONTEXT}>
          {fallbackChildren}
        </PermissionContext.Provider>
      )}
    >
      {children}
    </ProviderErrorBoundary>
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
