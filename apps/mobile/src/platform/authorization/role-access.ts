export type TabName = 'dashboard' | 'records' | 'workflows' | 'notifications' | 'more';

export interface DrawerNavItem {
  id: string;
  label: string;
  icon: string;
  route: string;
}

export interface DrawerSection {
  title: string;
  items: DrawerNavItem[];
}

/**
 * Permission scope constants - align with backend RecordScope
 */
export const PermissionScope = {
  COMPANY: 'COMPANY',
  BRANCH: 'BRANCH',
  DEPARTMENT: 'DEPARTMENT',
  ASSIGNED: 'ASSIGNED',
  OWN: 'OWN',
  NONE: 'NONE',
};

function normalizeRole(role?: string): string {
  return (role ?? '').trim().toUpperCase();
}

const ADMIN_OR_EXEC = new Set([
  'ADMIN',
  'MANAGER',
  'COMPANY_OWNER',
  'COMPANY_SUPER_ADMIN',
  'COMPANY_ADMIN',
  'GENERAL_MANAGER',
  'OPERATIONS_MANAGER',
]);

/**
 * Check if user can access records based on role
 */
export function canAccessRecords(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'PRODUCTION_MANAGER' ||
    r === 'PRODUCTION_SUPERVISOR' ||
    r === 'AUDITOR'
  );
}

/**
 * Check if user can manage orders based on role
 */
export function canManageOrders(role?: string): boolean {
  const r = normalizeRole(role);
  return ADMIN_OR_EXEC.has(r) || r === 'PRODUCTION_MANAGER';
}

/**
 * Check if user can perform QC based on role
 */
export function canPerformQc(role?: string): boolean {
  const r = normalizeRole(role);
  return ADMIN_OR_EXEC.has(r) || r === 'QC' || r === 'QC_INSPECTOR' || r === 'QUALITY_MANAGER' || r === 'PRODUCTION_MANAGER';
}

/**
 * Check if user can perform packing based on role
 */
export function canPerformPacking(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'PACKING' ||
    r === 'PACKING_OPERATOR' ||
    r === 'DISPATCH_MANAGER' ||
    r === 'DISPATCH_OPERATOR'
  );
}

/**
 * Check if user can access inventory based on role
 */
export function canAccessInventory(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'STORE_MANAGER' ||
    r === 'WAREHOUSE_MANAGER' ||
    r === 'WAREHOUSE_OPERATOR' ||
    r === 'PROCUREMENT_MANAGER'
  );
}

/**
 * Check if user can scan production QR codes / execute production workflows
 */
export function canAccessProductionFloor(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'PRODUCTION_MANAGER' ||
    r === 'PRODUCTION_SUPERVISOR' ||
    r === 'SUPERVISOR' ||
    r === 'PRODUCTION_OPERATOR' ||
    r === 'MACHINE_OPERATOR' ||
    r === 'OPERATOR' ||
    r === 'CUTTING_OPERATOR' ||
    r === 'GRINDING_OPERATOR' ||
    r === 'TEMPERING_OPERATOR' ||
    r === 'IGU_ASSEMBLY_OPERATOR' ||
    r === 'ASSEMBLY_OPERATOR' ||
    r === 'WAREHOUSE_OPERATOR'
  );
}

/**
 * Check if user can access site surveys
 */
export function canAccessSiteSurvey(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'OPERATOR' ||
    r === 'SALES_MANAGER' ||
    r === 'SALES_EXECUTIVE' ||
    r === 'ESTIMATOR' ||
    r === 'ESTIMATION_ENGINEER' ||
    r === 'PROJECT_MANAGER' ||
    r === 'SITE_ENGINEER'
  );
}

/**
 * Check if user can access dispatch & POD operations
 */
export function canAccessDispatch(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'OPERATOR' ||
    r === 'DISPATCH_MANAGER' ||
    r === 'DISPATCH_OPERATOR' ||
    r === 'WAREHOUSE_MANAGER' ||
    r === 'PACKING' ||
    r === 'PACKING_OPERATOR'
  );
}

/**
 * Check if user can manage operations based on role
 */
export function canManageOperations(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'PRODUCTION_MANAGER' ||
    r === 'PRODUCTION_SUPERVISOR' ||
    r === 'SUPERVISOR' ||
    r === 'PRODUCTION_OPERATOR' ||
    r === 'MACHINE_OPERATOR' ||
    r === 'OPERATOR' ||
    r === 'CUTTING_OPERATOR' ||
    r === 'GRINDING_OPERATOR' ||
    r === 'TEMPERING_OPERATOR' ||
    r === 'IGU_ASSEMBLY_OPERATOR' ||
    r === 'ASSEMBLY_OPERATOR'
  );
}

/**
 * Check if user can view downtime based on role
 */
export function canViewDowntime(role?: string): boolean {
  const r = normalizeRole(role);
  return canManageOperations(r) || canPerformQc(r) || canPerformPacking(r);
}

/**
 * Check if user can view reports based on role
 */
export function canViewReports(role?: string): boolean {
  const r = normalizeRole(role);
  return (
    ADMIN_OR_EXEC.has(r) ||
    r === 'PRODUCTION_MANAGER' ||
    r === 'QUALITY_MANAGER' ||
    r === 'WAREHOUSE_MANAGER' ||
    r === 'DISPATCH_MANAGER' ||
    r === 'FINANCE_MANAGER' ||
    r === 'SALES_MANAGER' ||
    r === 'AUDITOR'
  );
}

/**
 * Authorize queued offline sync actions before enqueueing or replaying to backend.
 */
export function canPerformOfflineAction(
  role: string | undefined,
  action: 'SCAN_PRODUCTION' | 'STOCK_MOVEMENT' | 'QC_INSPECTION' | 'DISPATCH_POD' | 'SITE_SURVEY' | 'PACKING'
): boolean {
  switch (action) {
    case 'SCAN_PRODUCTION':
      return canAccessProductionFloor(role);
    case 'STOCK_MOVEMENT':
      return canAccessInventory(role);
    case 'QC_INSPECTION':
      return canPerformQc(role);
    case 'DISPATCH_POD':
      return canAccessDispatch(role);
    case 'SITE_SURVEY':
      return canAccessSiteSurvey(role);
    case 'PACKING':
      return canPerformPacking(role);
    default:
      return false;
  }
}

/**
 * Get visible tabs based on role
 */
export function getVisibleTabs(role?: string): TabName[] {
  const tabs: TabName[] = ['dashboard'];
  if (canAccessRecords(role)) {
    tabs.push('records');
  }
  if (canAccessProductionFloor(role) || canPerformQc(role) || canPerformPacking(role)) {
    tabs.push('workflows');
  }
  tabs.push('notifications', 'more');
  return tabs;
}

/**
 * Get drawer sections based on role
 * Uses centralized role-based checks so unauthorized mobile modules remain hidden.
 */
export function getDrawerSections(role?: string): DrawerSection[] {
  const workspaceItems: DrawerNavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'speedometer-outline', route: '/(tabs)/dashboard' },
    { id: 'notifications', label: 'Notifications', icon: 'notifications-outline', route: '/(tabs)/notifications' },
  ];

  const mfgItems: DrawerNavItem[] = [];
  if (canAccessRecords(role)) {
    mfgItems.push({
      id: 'orders',
      label: 'Production Orders',
      icon: 'document-text-outline',
      route: '/(tabs)/records',
    });
  }
  if (canAccessProductionFloor(role) || canPerformQc(role) || canPerformPacking(role)) {
    mfgItems.push({
      id: 'workflows',
      label: 'Job Cards & Workflows',
      icon: 'git-branch-outline',
      route: '/(tabs)/workflows',
    });
  }
  if (canAccessProductionFloor(role)) {
    mfgItems.push({
      id: 'scan',
      label: 'QR Scanner & Station',
      icon: 'qr-code-outline',
      route: '/scan',
    });
  }
  if (canPerformQc(role)) {
    mfgItems.push({ id: 'qc', label: 'Quality Control & Rework', icon: 'shield-checkmark-outline', route: '/qc' });
  }
  if (canPerformPacking(role)) {
    mfgItems.push({ id: 'packing', label: 'Packing & Stillages', icon: 'cube-outline', route: '/packing' });
  }

  const opsItems: DrawerNavItem[] = [];
  if (canAccessSiteSurvey(role)) {
    opsItems.push({ id: 'survey', label: 'Site Survey & Openings', icon: 'clipboard-outline', route: '/survey' });
  }
  if (canAccessDispatch(role)) {
    opsItems.push({ id: 'dispatch', label: 'Dispatch & Delivery (POD)', icon: 'bus-outline', route: '/dispatch' });
  }
  if (canAccessInventory(role)) {
    opsItems.push({
      id: 'inventory',
      label: 'Raw Materials & Stock',
      icon: 'layers-outline',
      route: '/inventory',
    });
  }
  if (canManageOperations(role)) {
    opsItems.push({
      id: 'handovers',
      label: 'Shift Handovers',
      icon: 'swap-horizontal-outline',
      route: '/operations/handovers',
    });
  }
  if (canViewDowntime(role)) {
    opsItems.push({
      id: 'downtime',
      label: 'Work Center Downtime',
      icon: 'warning-outline',
      route: '/operations/downtime',
    });
  }
  if (canViewReports(role)) {
    opsItems.push({
      id: 'reports',
      label: 'Reports & Scan Audit',
      icon: 'bar-chart-outline',
      route: '/reports',
    });
  }

  const accountItems: DrawerNavItem[] = [
    { id: 'profile', label: 'Profile & Sync Status', icon: 'person-circle-outline', route: '/profile' },
  ];

  const sections: DrawerSection[] = [{ title: 'Workspace', items: workspaceItems }];
  if (mfgItems.length > 0) {
    sections.push({ title: 'Manufacturing Floor', items: mfgItems });
  }
  if (opsItems.length > 0) {
    sections.push({ title: 'Operations & Analytics', items: opsItems });
  }
  sections.push({ title: 'Account & Device', items: accountItems });
  return sections;
}
