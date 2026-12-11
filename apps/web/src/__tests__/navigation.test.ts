import { describe, it, expect } from 'vitest';
import {
  NAVIGATION_CATEGORIES,
  NavItem,
  filterNavigationCategories,
  findActiveNavTrail,
  hasRoleAccess,
  isNavItemActive,
} from '../platform/navigation/navigation';

function flattenItems(): NavItem[] {
  const result: NavItem[] = [];
  for (const cat of NAVIGATION_CATEGORIES) {
    if (cat.items) result.push(...cat.items);
    if (cat.subgroups) {
      for (const sg of cat.subgroups) {
        result.push(...sg.items);
      }
    }
  }
  return result;
}

describe('ERP Categorized Sidebar Navigation', () => {
  it('defines the required main categories and Manufacturing subgroups', () => {
    const categoryLabels = NAVIGATION_CATEGORIES.map((c) => c.label);
    expect(categoryLabels).toEqual([
      'Platform Administration',
      'Workspace',
      'Business Operations',
      'Manufacturing Operations',
      'Inventory & Warehouse',
      'Quality & Maintenance',
      'Insights & Administration',
      'Glass 3D Studio',
    ]);

    const mfg = NAVIGATION_CATEGORIES.find((c) => c.id === 'manufacturing-operations');
    expect(mfg?.subgroups?.map((s) => s.label)).toEqual([
      'Planning',
      'Production Operations',
      'Quality & Rework',
      'Packing & Completion',
    ]);
  });

  it('contains all required modules without duplicate IDs, labels, or route paths', () => {
    const items = flattenItems();
    const ids = items.map((i) => i.id);
    const labels = items.map((i) => i.label);
    const paths = items.map((i) => i.path);

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(labels).size).toBe(labels.length);
    expect(new Set(paths).size).toBe(paths.length);

    const requiredLabels = [
      'Dashboard',
      'CRM & Customers',
      'Sales & Quotations',
      'Procurement',
      'Production Orders',
      'Cutting Optimization',
      'Job Cards & QR',
      'Shift Handover',
      'Work Center Downtime',
      'Glass Cutting',
      'Edge Grinding',
      'Tempering',
      'IGU Assembly',
      'Quality Control',
      'Rework Management',
      'Packing & Dispatch',
      'Production Tracking',
      'Completed Job Cards',
      'Inventory Management',
      'Raw Materials',
      'Glass Stock',
      'Work in Progress',
      'Finished Goods',
      'Stock Movements',
      'Rack Management',
      'Quality Management',
      'Inspections',
      'Non-Conformance',
      'Maintenance',
      'Equipment Management',
      'Reports & Analytics',
      'Master Data',
      'User Management',
      'Roles & Permissions',
      'Settings',
    ];

    for (const label of requiredLabels) {
      expect(labels).toContain(label);
    }
  });

  
  it('disambiguates query-parameterized routes for active highlighting', () => {
    const items = flattenItems();

    // Cutting vs Grinding
    const cuttingActive = items.filter((i) =>
      isNavItemActive(i, '/scan', '?station=WC-CUT-01')
    );
    expect(cuttingActive.map((i) => i.id)).toEqual(['glass-cutting']);

    // QC vs Rework
    const qcActive = items.filter((i) => isNavItemActive(i, '/qc', ''));
    expect(qcActive.map((i) => i.id)).toEqual(['quality-control']);

    const reworkActive = items.filter((i) => isNavItemActive(i, '/qc', '?view=rework'));
    expect(reworkActive.map((i) => i.id)).toEqual(['rework-management']);

    // Inventory vs Finished Goods vs Rack Management
    expect(
      items.filter((i) => isNavItemActive(i, '/inventory', '')).map((i) => i.id)
    ).toEqual(['inventory-management']);
    expect(
      items.filter((i) => isNavItemActive(i, '/inventory', '?tab=racks')).map((i) => i.id)
    ).toEqual(['rack-management']);
  });

  it('resolves active parent category & subgroup for all existing routes', () => {
    const existingRoutes = [
      '/',
      '/dashboard',
      '/sales',
      '/customers',
      '/quotations',
      '/sales-orders',
      '/orders',
      '/job-cards',
      '/job-cards/abc-123',
      '/scan',
      '/work-centers',
      '/work-centers/downtime',
      '/shift-handovers',
      '/glass-configurations',
      '/cutting-optimization',
      '/cutting-optimization/stock',
      '/planning',
      '/bom',
      '/routings',
      '/materials',
      '/wip',
      '/production-reports',
      '/inventory',
      '/qc',
      '/quality-control',
      '/purchasing',
      '/purchase',
      '/maintenance',
      '/reports',
      '/master-data',
      '/settings',
      '/packing',
      '/audit',
      '/glass3d/catalogue',
      '/glass3d/design-studio',
      '/glass3d/structural',
      '/glass3d/configurator',
      '/glass3d/library',
      '/glass3d/realtime',
    ];

    for (const route of existingRoutes) {
      const trail = findActiveNavTrail(route, '');
      expect(trail.categoryId).toBeTruthy();
      if (route !== '/scan' && route !== '/work-centers') {
        expect(trail.itemId).toBeTruthy();
      } else {
        expect(trail.subgroupId).toBe('mfg-production-ops');
      }
    }
  });

  it('filters navigation modules by search query and preserves RBAC compatibility', () => {
    // Feature gating fails closed, so tests that exercise RBAC/search pass an all-enabled feature map
    const allFeaturesEnabled = new Proxy({ __enabled: true } as Record<string, boolean>, {
      get: () => true,
    });
    const cuttingSearch = filterNavigationCategories(NAVIGATION_CATEGORIES, 'cutting', 'OPERATOR', allFeaturesEnabled);
    expect(cuttingSearch).toHaveLength(1);
    expect(cuttingSearch[0].id).toBe('manufacturing-operations');
    expect(cuttingSearch[0].subgroups?.flatMap((group) => group.items.map((item) => item.id))).toEqual([
      'cutting-optimization',
      'cutting-optimization-stock',
      'glass-cutting',
    ]);

    const stepSearch = filterNavigationCategories(NAVIGATION_CATEGORIES, 'step 5', 'MANAGER', allFeaturesEnabled);
    expect(stepSearch[0].subgroups?.[0].items.map((i) => i.id)).toEqual(['tempering']);

    expect(hasRoleAccess('OPERATOR', undefined)).toBe(true);
    expect(hasRoleAccess('OPERATOR', ['ADMIN', 'MANAGER'])).toBe(false);
    expect(hasRoleAccess('MANAGER', ['ADMIN', 'MANAGER'])).toBe(true);
  });
});
