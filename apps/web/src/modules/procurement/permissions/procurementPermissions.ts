import { hasModulePermission } from '../../../platform/authorization/permissions';

export const PROCUREMENT_READ_ROLES = ['ADMIN', 'MANAGER', 'AUDITOR'] as const;
export const PROCUREMENT_WRITE_ROLES = ['ADMIN', 'MANAGER'] as const;

export function canViewProcurement(role: string | undefined): boolean {
  return hasModulePermission(role, 'procurement:manage') || role?.toUpperCase() === 'AUDITOR';
}

export function canManageProcurement(role: string | undefined): boolean {
  if (!role) return false;
  return (PROCUREMENT_WRITE_ROLES as readonly string[]).includes(role.toUpperCase());
}
