import { usePermissions } from './PermissionContext';
import { useFeatures } from '../features/FeatureContext';
import type { ReactNode } from 'react';

interface PermissionGateProps {
  /** Required permission code(s) - user must have ALL of these */
  permissions?: string | string[];
  /** Required feature key - feature must be enabled */
  featureKey?: string;
  /** Record-level scope check */
  recordScope?: string;
  /** Record identifiers for record-level access check */
  recordId?: string | null;
  recordTenantId?: string | null;
  recordBranchId?: string | null;
  recordDepartmentId?: string | null;
  recordOwnerId?: string | null;
  recordAssignedToId?: string | null;
  /** Fallback when permission denied - defaults to null (nothing rendered) */
  fallback?: ReactNode;
  /** Children to render when permission granted */
  children: ReactNode;
}

/**
 * Conditional rendering component that completely removes unauthorized content from the DOM.
 * Unlike CSS hiding, this prevents unauthorized elements from being rendered entirely.
 */
export function PermissionGate({
  permissions,
  featureKey,
  recordScope,
  recordId,
  recordTenantId,
  recordBranchId,
  recordDepartmentId,
  recordOwnerId,
  recordAssignedToId,
  fallback = null,
  children,
}: PermissionGateProps) {
  const { hasAllPermissions, isLoading, isPlatformRole, canAccessRecord } = usePermissions();
  const { isFeatureEnabled } = useFeatures();

  const hasFeature = !featureKey || isFeatureEnabled(featureKey);

  if (isLoading) {
    return null; // Don't render anything while loading
  }

  // Platform roles bypass all checks
  if (isPlatformRole) {
    return <>{children}</>;
  }

  // Check granular permissions
  const permissionList = Array.isArray(permissions) ? permissions : permissions ? [permissions] : [];
  const hasRequiredPermissions = permissionList.length === 0 || hasAllPermissions(permissionList);

  // Check feature enablement
  const hasRequiredFeature = !featureKey || hasFeature;

  // Check record-level access
  const hasRecordAccess = !recordScope || canAccessRecord(
    recordScope,
    recordId,
    recordTenantId,
    recordBranchId,
    recordDepartmentId,
    recordOwnerId,
    recordAssignedToId
  );

  if (hasRequiredPermissions && hasRequiredFeature && hasRecordAccess) {
    return <>{children}</>;
  }

  return <>{fallback}</>;
}

/**
 * Hook for programmatic permission checks in components
 */
export function usePermissionGate() {
  const { hasAnyPermission, hasAllPermissions, isLoading, isPlatformRole, canAccessRecord } = usePermissions();

  return {
    check: (permissionCode?: string | string[]) => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
      const codes = Array.isArray(permissionCode) ? permissionCode : permissionCode ? [permissionCode] : [];
      return codes.length === 0 || hasAllPermissions(codes);
    },
    checkAny: (permissionCodes: string[]) => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
      return hasAnyPermission(permissionCodes);
    },
    checkRecord: (
      scope: string,
      recordId?: string | null,
      recordTenantId?: string | null,
      recordBranchId?: string | null,
      recordDepartmentId?: string | null,
      recordOwnerId?: string | null,
      recordAssignedToId?: string | null
    ) => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
      return canAccessRecord(scope, recordId, recordTenantId, recordBranchId, recordDepartmentId, recordOwnerId, recordAssignedToId);
    },
    isLoading,
  };
}