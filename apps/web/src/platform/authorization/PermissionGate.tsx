import { usePermissions } from './PermissionContext';
import { useFeatures } from '../features/FeatureContext';
import type { SegregationOperation } from './permissions';
import type { ReactNode } from 'react';

interface PermissionGateProps {
  /** Required permission code(s) - user must have ALL of these */
  permissions?: string | string[];
  /** Required feature key - feature must be enabled */
  featureKey?: string;
  /** Optional Segregation of Duties maker-checker approval check */
  sodOperation?: SegregationOperation;
  /** Initiator user ID for maker-checker verification */
  initiatorUserId?: string | null;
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
  sodOperation,
  initiatorUserId,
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
  const { hasAllPermissions, isLoading, isPlatformSuperAdmin, canAccessRecord, canApproveOperation } = usePermissions();
  const { isFeatureEnabled } = useFeatures();

  if (isLoading) {
    return null;
  }

  // Only Platform Super Admin may bypass platform-scoped permission checks (never maker-checker or tenant record bounds)
  const permissionList = Array.isArray(permissions) ? permissions : permissions ? [permissions] : [];
  const hasRequiredPermissions =
    permissionList.length === 0 ||
    (isPlatformSuperAdmin && permissionList.every((p) => p.toUpperCase().startsWith('PLATFORM.'))) ||
    hasAllPermissions(permissionList);

  const hasRequiredFeature = !featureKey || isFeatureEnabled(featureKey);

  const hasRecordAccess =
    !recordScope ||
    canAccessRecord(
      recordScope,
      recordId,
      recordTenantId,
      recordBranchId,
      recordDepartmentId,
      recordOwnerId,
      recordAssignedToId
    );

  const sodPassed = !sodOperation || canApproveOperation(sodOperation, initiatorUserId).allowed;

  if (hasRequiredPermissions && hasRequiredFeature && hasRecordAccess && sodPassed) {
    return <>{children}</>;
  }

  return <>{fallback}</>;
}

/**
 * Hook for programmatic permission checks in components
 */
export function usePermissionGate() {
  const { hasAnyPermission, hasAllPermissions, isLoading, isPlatformSuperAdmin, canAccessRecord, canApproveOperation } = usePermissions();

  return {
    check: (permissionCode?: string | string[]) => {
      if (isLoading) return false;
      const codes = Array.isArray(permissionCode) ? permissionCode : permissionCode ? [permissionCode] : [];
      if (codes.length === 0) return false;
      if (isPlatformSuperAdmin && codes.every((p) => p.toUpperCase().startsWith('PLATFORM.'))) {
        return true;
      }
      return hasAllPermissions(codes);
    },
    checkAny: (permissionCodes: string[]) => {
      if (isLoading || permissionCodes.length === 0) return false;
      if (isPlatformSuperAdmin && permissionCodes.every((p) => p.toUpperCase().startsWith('PLATFORM.'))) {
        return true;
      }
      return hasAnyPermission(permissionCodes);
    },
    checkApproval: (operation: SegregationOperation, initiatorUserId?: string | null) => {
      if (isLoading) return { allowed: false, reason: 'Permissions loading' };
      return canApproveOperation(operation, initiatorUserId);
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
      return canAccessRecord(scope, recordId, recordTenantId, recordBranchId, recordDepartmentId, recordOwnerId, recordAssignedToId);
    },
    isLoading,
  };
}
