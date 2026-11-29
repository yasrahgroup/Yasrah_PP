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

/**
 * Check if user can access records based on role
 */
export function canAccessRecords(role?: string): boolean {
  return role === 'ADMIN' || role === 'MANAGER' || role === 'AUDITOR';
}

/**
 * Check if user can manage orders based on role
 */
export function canManageOrders(role?: string): boolean {
  return role === 'ADMIN' || role === 'MANAGER';
}

/**
 * Check if user can perform QC based on role
 */
export function canPerformQc(role?: string): boolean {
  return role === 'ADMIN' || role === 'MANAGER' || role === 'QC';
}

/**
 * Check if user can perform packing based on role
 */
export function canPerformPacking(role?: string): boolean {
  return role === 'ADMIN' || role === 'MANAGER' || role === 'PACKING';
}

/**
 * Check if user can access inventory based on role
 */
export function canAccessInventory(role?: string): boolean {
  return role === 'ADMIN' || role === 'MANAGER';
}

/**
 * Check if user can manage operations based on role
 */
export function canManageOperations(role?: string): boolean {
  return role === 'ADMIN' || role === 'MANAGER' || role === 'OPERATOR';
}

/**
 * Check if user can view downtime based on role
 */
export function canViewDowntime(role?: string): boolean {
  return (
    role === 'ADMIN' ||
    role === 'MANAGER' ||
    role === 'OPERATOR' ||
    role === 'QC' ||
    role === 'PACKING'
  );
}

/**
 * Check if user can view reports based on role
 */
export function canViewReports(role?: string): boolean {
  return role === 'ADMIN' || role === 'MANAGER' || role === 'AUDITOR';
}

/**
 * Get visible tabs based on role
 */
export function getVisibleTabs(role?: string): TabName[] {
  if (canAccessRecords(role)) {
    return ['dashboard', 'records', 'workflows', 'notifications', 'more'];
  }
  return ['dashboard', 'workflows', 'notifications', 'more'];
}

/**
 * Get drawer sections based on role
 * Uses role-based checks for rendering navigation items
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
  mfgItems.push(
    { id: 'workflows', label: 'Job Cards & Workflows', icon: 'git-branch-outline', route: '/(tabs)/workflows' },
    { id: 'scan', label: 'QR Scanner & Station', icon: 'qr-code-outline', route: '/scan' }
  );
  if (canPerformQc(role)) {
    mfgItems.push({ id: 'qc', label: 'Quality Control & Rework', icon: 'shield-checkmark-outline', route: '/qc' });
  }
  if (canPerformPacking(role)) {
    mfgItems.push({ id: 'packing', label: 'Packing & Stillages', icon: 'cube-outline', route: '/packing' });
  }

  const opsItems: DrawerNavItem[] = [
    { id: 'survey', label: 'Site Survey & Openings', icon: 'clipboard-outline', route: '/survey' },
    { id: 'dispatch', label: 'Dispatch & Delivery (POD)', icon: 'bus-outline', route: '/dispatch' },
  ];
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

  const sections: DrawerSection[] = [
    { title: 'Workspace', items: workspaceItems },
    { title: 'Manufacturing Floor', items: mfgItems },
  ];
  if (opsItems.length > 0) {
    sections.push({ title: 'Operations & Analytics', items: opsItems });
  }
  sections.push({ title: 'Account & Device', items: accountItems });
  return sections;
}
