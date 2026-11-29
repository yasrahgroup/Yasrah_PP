import { type ReactNode, type FC } from 'react';
import { PermissionGate } from '../../platform/authorization/PermissionGate';

export interface DashboardWidgetProps {
  /** Widget title */
  title: string;
  /** Widget icon component */
  icon?: ReactNode;
  /** Widget content */
  children: ReactNode;
  /** Required permission to view this widget */
  permission?: string | string[];
  /** Required feature key */
  featureKey?: string;
  /** Record-level scope check */
  recordScope?: string;
  /** Widget-specific record identifiers */
  recordId?: string | null;
  recordTenantId?: string | null;
  recordBranchId?: string | null;
  recordDepartmentId?: string | null;
  recordOwnerId?: string | null;
  recordAssignedToId?: string | null;
  /** Additional CSS classes */
  className?: string;
}

/**
 * Dashboard widget that completely hides itself when user lacks required permissions.
 */
export const DashboardWidget: FC<DashboardWidgetProps> = ({
  title,
  icon,
  children,
  permission,
  featureKey,
  recordScope,
  recordId,
  recordTenantId,
  recordBranchId,
  recordDepartmentId,
  recordOwnerId,
  recordAssignedToId,
  className = '',
}) => {
  return (
    <PermissionGate
      permissions={permission}
      featureKey={featureKey}
      recordScope={recordScope}
      recordId={recordId}
      recordTenantId={recordTenantId}
      recordBranchId={recordBranchId}
      recordDepartmentId={recordDepartmentId}
      recordOwnerId={recordOwnerId}
      recordAssignedToId={recordAssignedToId}
    >
      <div className={`bg-white border border-slate-200 rounded-xl p-6 ${className}`}>
        <div className="flex items-start justify-between gap-4 mb-4">
          <div className="flex items-center gap-2">
            {icon && <span className="text-slate-500">{icon}</span>}
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
          </div>
        </div>
        <div className="text-slate-700">{children}</div>
      </div>
    </PermissionGate>
  );
};

export default DashboardWidget;