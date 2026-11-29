import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../authentication/auth-context';
import { useFeatures } from '../features/FeatureContext';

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
      const userObj = user as any;
      const userExplicitPerms: string[] = userObj.permissions || [];

      // Derive platform-role flag
      const isPlatform = platformRoles.includes(role);
      setIsPlatformRole(isPlatform);

      // Build effective permission set from role + explicit permissions
      // Role-based permissions are resolved via the backend principal's authorities
      // We fetch the user's effective permissions from the server if available
      try {
        const response = await fetch(`/api/v1/authz/permissions?userId=${user.id}`);
        if (response.ok) {
          const data = await response.json();
          const perms = data.permissions ?? [];
          setPermissions(new Set(perms.map((p: string) => p.toUpperCase())));
        } else {
          // Fallback: use role-derived permissions
          setPermissions(new Set(userExplicitPerms));
        }
      } catch {
        setPermissions(new Set(userExplicitPerms));
      }

      setIsLoading(false);
    };

    void loadPermissions();
  }, [user, token]);

  const hasPermission = useCallback(
    (permissionCode?: string | null): boolean => {
      if (!permissionCode) return false;
      const normalized = permissionCode.toUpperCase();
      return permissions.has(normalized);
    },
    [permissions]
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
      if (!user || !isPlatformRole) {
        // Tenant isolation check
        const userTenantId = userObj?.tenantId || userObj?.tenant_id || null;
        if (recordTenantId && userTenantId && recordTenantId !== userTenantId) {
          return false;
        }
      }

      if (!user) return false;

      switch (scope) {
        case 'COMPANY':
          return true;
        case 'BRANCH':
          return recordBranchId != null;
        case 'DEPARTMENT':
          return recordDepartmentId != null;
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
        const response = await fetch(`/api/v1/authz/permissions?userId=${user.id}`);
        if (response.ok) {
          const data = await response.json();
          const perms = data.permissions ?? [];
          setPermissions(new Set(perms.map((p: string) => p.toUpperCase())));
        }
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