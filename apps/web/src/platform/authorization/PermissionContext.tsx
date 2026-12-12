import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../authentication/auth-context';
import { useFeatures } from '../features/FeatureContext';
import { authzApi } from '../../shared/api/endpoints';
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
  hasPermission: (permissionCode: string | undefined | null) => boolean;
  hasAnyPermission: (permissionCodes: readonly string[]) => boolean;
  hasAllPermissions: (permissionCodes: readonly string[]) => boolean;
  /**
   * Checks a frontend module permission (e.g. 'sales:read') against the
   * effective backend permission set. Returns null when the module permission
   * has no backend equivalent so callers can fall back to the role map.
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

function buildFallbackPermissions(user: ExtendedUser): Set<string> {
  const combined = new Set<string>();
  for (const p of user.permissions ?? []) {
    combined.add(p.toUpperCase());
  }
  for (const p of getUserGranularPermissions(user.role, user.username)) {
    combined.add(p.toUpperCase());
  }
  return combined;
}

export function PermissionProvider({ children }: { children: ReactNode }) {
  const { user, token } = useAuth();
  const { refreshFeatures } = useFeatures();
  const queryClient = useQueryClient();
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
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
    } catch {
      setPermissions(buildFallbackPermissions(currentUser));
    }
  }, []);

  useEffect(() => {
    const loadPermissions = async () => {
      if (!user || !token) {
        setPermissions(new Set());
        setIsPlatformRole(false);
        setIsPlatformSuperAdmin(false);
        setIsLoading(false);
        return;
      }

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
      if (!permissionCode) return false;
      const normalized = permissionCode.toUpperCase();
      if (permissions.has(normalized)) return true;
      // Accept both dot-codes (SALES.READ) and enum names (SALES_READ)
      return permissions.has(normalized.replace(/\./g, '_')) || permissions.has(normalized.replace(/_/g, '.'));
    },
    [permissions]
  );

  const checkModulePermission = useCallback(
    (modulePermission: string): boolean | null => {
      // Mirror backend behaviour: PLATFORM_SUPER_ADMIN bypasses permission checks
      if ((user?.role ?? '').toUpperCase() === 'PLATFORM_SUPER_ADMIN') {
        return true;
      }
      const codes = backendCodesForModulePermission(modulePermission as ModulePermission);
      if (!codes) return null; // No backend equivalent (e.g. dashboard:view, station-scoped ops) -> fall back to role map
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
      if (!permissionCodes.length) return false;
      return permissionCodes.every((code) => hasPermission(code));
    },
    [hasPermission]
  );

  const canApproveOperation = useCallback(
    (operation: SegregationOperation, initiatorUserId?: string | null): MakerCheckerResult => {
      if (!user) {
        return { allowed: false, reason: 'Not authenticated' };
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
    [user, permissions]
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
      if (!user) return false;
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
    [user, isPlatformRole, isPlatformSuperAdmin]
  );

  const refreshPermissions = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['effective-features'] });
    await refreshFeatures();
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

export function usePermissions(): PermissionContextValue {
  const context = useContext(PermissionContext);
  if (!context) {
    throw new Error('usePermissions must be used within a PermissionProvider');
  }
  return context;
}

export default PermissionContext;
