import { useAuth } from '../../../platform/authentication/auth-context';
import { canManageProcurement, canViewProcurement } from '../permissions/procurementPermissions';

export function useProcurementPermissions() {
  const { user } = useAuth();
  const role = user?.role;
  return {
    canView: canViewProcurement(role),
    canManage: canManageProcurement(role),
  };
}
