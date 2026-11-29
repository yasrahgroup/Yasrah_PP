import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAppStore } from '../../shared/useAppStore';
import { mesApi } from '../../api/client';
import { secureStorage } from '../../security/secure-storage';

export interface MobilePermissionContextValue {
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

const MobilePermissionContext = createContext<MobilePermissionContextValue | null>(null);

export function MobilePermissionProvider({ children }: { children: ReactNode }) {
  const { user, isAuthenticated } = useAppStore();
  const [permissions, setPermissions] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [isPlatformRole, setIsPlatformRole] = useState(false);

  const platformRoles = ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT'];

  useEffect(() => {
    const loadPermissions = async () => {
      if (!user || !isAuthenticated) {
        setPermissions(new Set());
        setIsLoading(false);
        return;
      }

      const role = (user.role ?? '').toUpperCase();
      const userAny = user as any;
      const userPerms = new Set<string>(userAny.permissions ?? []);

      // Derive platform-role flag
      const isPlatform = platformRoles.includes(role);
      setIsPlatformRole(isPlatform);

      // Build effective permission set from role + explicit permissions
      // Fetch user's effective permissions from the server
      try {
        const response = await mesApi.auth.me();
        const meUser = response.data as any;
        if (meUser?.permissions && Array.isArray(meUser.permissions)) {
          const perms: string[] = meUser.permissions;
          setPermissions(new Set(perms.map((p: string) => p.toUpperCase())));
        } else {
          // Fallback: use role-derived permissions from user object
          setPermissions(userPerms);
        }
      } catch {
        setPermissions(userPerms);
      }

      setIsLoading(false);
    };

    void loadPermissions();
  }, [user, isAuthenticated]);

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
      recordId?: string | null,
      recordTenantId?: string | null,
      recordBranchId?: string | null,
      recordDepartmentId?: string | null,
      recordOwnerId?: string | null,
      recordAssignedToId?: string | null
    ): boolean => {
      if (!user) return false;
      const userAny = user as any;
      if (!isPlatformRole) {
        // Tenant isolation check
        const userTenantId = userAny.tenant_id ?? userAny.company_id ?? null;
        if (recordTenantId && userTenantId && recordTenantId !== userTenantId) {
          return false;
        }
      }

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
    if (user) {
      try {
        const response = await mesApi.auth.me();
        const meUser = response.data as any;
        if (meUser?.permissions && Array.isArray(meUser.permissions)) {
          const perms: string[] = meUser.permissions;
          setPermissions(new Set(perms.map((p: string) => p.toUpperCase())));
        }
      } catch {
        // Ignore refresh errors
      }
    }
  }, [user]);

  const value: MobilePermissionContextValue = {
    userPermissions: permissions,
    userRole: user?.role ?? null,
    userId: user?.id ?? null,
    tenantId: (user as any)?.tenant_id ?? (user as any)?.company_id ?? null,
    isPlatformRole,
    isLoading,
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