import { describe, it, expect } from 'vitest';
import {
  hasModulePermission,
  type ModulePermission,
  ROLE_PERMISSION_MAP,
  getUserPermissions,
  resolveUserEffectiveRole,
} from './permissions';
import {
  canAccessPath,
  getRequiredPermission,
} from './path-permissions';
import {
  filterNavigationCategories,
  hasRoleAccess,
  NAVIGATION_CATEGORIES,
} from '../navigation/navigation';

describe('RBAC Permissions', () => {
  describe('hasModulePermission', () => {
    it('should return true for ADMIN with all permissions', () => {
      const adminRole = 'ADMIN';
      const allPermissions: ModulePermission[] = [
        'dashboard:view',
        'organization:manage',
        'crm:manage',
        'sales:read',
        'sales:write',
        'procurement:manage',
        'inventory:read',
        'inventory:write',
        'glass-engineering:manage',
        'production:execute',
        'production:cutting',
        'production:grinding',
        'production:tempering',
        'production:assembly',
        'projects:manage',
        'quality:inspect',
        'finance:read',
        'reporting:view',
      ];

      for (const perm of allPermissions) {
        expect(hasModulePermission(adminRole, perm)).toBe(true);
      }
    });

    it('should return false for undefined role', () => {
      expect(hasModulePermission(undefined, 'dashboard:view')).toBe(false);
    });

    it('should return false for null role', () => {
      expect(hasModulePermission(null, 'dashboard:view')).toBe(false);
    });

    it('should be case-insensitive', () => {
      expect(hasModulePermission('admin', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('Admin', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('ADMIN', 'dashboard:view')).toBe(true);
    });
  });

  describe('Station-Specific Roles', () => {
    it('CUTTING_OPERATOR should only have cutting permission', () => {
      expect(hasModulePermission('CUTTING_OPERATOR', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('CUTTING_OPERATOR', 'production:cutting')).toBe(true);
      expect(hasModulePermission('CUTTING_OPERATOR', 'production:grinding')).toBe(false);
      expect(hasModulePermission('CUTTING_OPERATOR', 'production:tempering')).toBe(false);
      expect(hasModulePermission('CUTTING_OPERATOR', 'production:assembly')).toBe(false);
      expect(hasModulePermission('CUTTING_OPERATOR', 'quality:inspect')).toBe(false);
      expect(hasModulePermission('CUTTING_OPERATOR', 'inventory:read')).toBe(false);
      expect(hasModulePermission('CUTTING_OPERATOR', 'crm:manage')).toBe(false);
      expect(hasModulePermission('CUTTING_OPERATOR', 'procurement:manage')).toBe(false);
    });

    it('GRINDING_OPERATOR should only have grinding permission', () => {
      expect(hasModulePermission('GRINDING_OPERATOR', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('GRINDING_OPERATOR', 'production:grinding')).toBe(true);
      expect(hasModulePermission('GRINDING_OPERATOR', 'production:cutting')).toBe(false);
      expect(hasModulePermission('GRINDING_OPERATOR', 'production:tempering')).toBe(false);
      expect(hasModulePermission('GRINDING_OPERATOR', 'production:assembly')).toBe(false);
      expect(hasModulePermission('GRINDING_OPERATOR', 'quality:inspect')).toBe(false);
      expect(hasModulePermission('GRINDING_OPERATOR', 'inventory:read')).toBe(false);
      expect(hasModulePermission('GRINDING_OPERATOR', 'crm:manage')).toBe(false);
      expect(hasModulePermission('GRINDING_OPERATOR', 'procurement:manage')).toBe(false);
    });

    it('TEMPERING_OPERATOR should only have tempering permission', () => {
      expect(hasModulePermission('TEMPERING_OPERATOR', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('TEMPERING_OPERATOR', 'production:tempering')).toBe(true);
      expect(hasModulePermission('TEMPERING_OPERATOR', 'production:cutting')).toBe(false);
      expect(hasModulePermission('TEMPERING_OPERATOR', 'production:grinding')).toBe(false);
      expect(hasModulePermission('TEMPERING_OPERATOR', 'production:assembly')).toBe(false);
      expect(hasModulePermission('TEMPERING_OPERATOR', 'quality:inspect')).toBe(false);
      expect(hasModulePermission('TEMPERING_OPERATOR', 'inventory:read')).toBe(false);
    });

    it('IGU_ASSEMBLY_OPERATOR should only have assembly permission', () => {
      expect(hasModulePermission('IGU_ASSEMBLY_OPERATOR', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('IGU_ASSEMBLY_OPERATOR', 'production:assembly')).toBe(true);
      expect(hasModulePermission('IGU_ASSEMBLY_OPERATOR', 'production:cutting')).toBe(false);
      expect(hasModulePermission('IGU_ASSEMBLY_OPERATOR', 'production:grinding')).toBe(false);
      expect(hasModulePermission('IGU_ASSEMBLY_OPERATOR', 'production:tempering')).toBe(false);
      expect(hasModulePermission('IGU_ASSEMBLY_OPERATOR', 'quality:inspect')).toBe(false);
    });

    it('QC_INSPECTOR should have quality:inspect only', () => {
      expect(hasModulePermission('QC_INSPECTOR', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('QC_INSPECTOR', 'quality:inspect')).toBe(true);
      expect(hasModulePermission('QC_INSPECTOR', 'production:execute')).toBe(false);
      expect(hasModulePermission('QC_INSPECTOR', 'inventory:read')).toBe(false);
      expect(hasModulePermission('QC_INSPECTOR', 'crm:manage')).toBe(false);
    });

    it('PACKING_OPERATOR should have inventory:write', () => {
      expect(hasModulePermission('PACKING_OPERATOR', 'dashboard:view')).toBe(true);
      expect(hasModulePermission('PACKING_OPERATOR', 'inventory:write')).toBe(true);
      expect(hasModulePermission('PACKING_OPERATOR', 'quality:inspect')).toBe(false);
      expect(hasModulePermission('PACKING_OPERATOR', 'production:cutting')).toBe(false);
    });
  });

  describe('PRODUCTION_SUPERVISOR', () => {
    it('should have all station permissions', () => {
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'production:execute')).toBe(true);
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'production:cutting')).toBe(true);
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'production:grinding')).toBe(true);
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'production:tempering')).toBe(true);
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'production:assembly')).toBe(true);
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'inventory:read')).toBe(true);
    });

    it('should NOT have glass-engineering:manage', () => {
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'glass-engineering:manage')).toBe(false);
    });

    it('should NOT have projects:manage', () => {
      expect(hasModulePermission('PRODUCTION_SUPERVISOR', 'projects:manage')).toBe(false);
    });
  });

  describe('PRODUCTION_MANAGER', () => {
    it('should have all production permissions', () => {
      expect(hasModulePermission('PRODUCTION_MANAGER', 'production:execute')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'production:cutting')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'production:grinding')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'production:tempering')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'production:assembly')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'glass-engineering:manage')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'projects:manage')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'inventory:read')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'quality:inspect')).toBe(true);
      expect(hasModulePermission('PRODUCTION_MANAGER', 'reporting:view')).toBe(true);
    });
  });

  describe('PRODUCTION_OPERATOR', () => {
    it('should have all station permissions', () => {
      expect(hasModulePermission('PRODUCTION_OPERATOR', 'production:execute')).toBe(true);
      expect(hasModulePermission('PRODUCTION_OPERATOR', 'production:cutting')).toBe(true);
      expect(hasModulePermission('PRODUCTION_OPERATOR', 'production:grinding')).toBe(true);
      expect(hasModulePermission('PRODUCTION_OPERATOR', 'production:tempering')).toBe(true);
      expect(hasModulePermission('PRODUCTION_OPERATOR', 'production:assembly')).toBe(true);
    });
  });
});

describe('Username Fallback Resolution (Removed - Authorization via Backend Role Only)', () => {
  describe('resolveUserEffectiveRole', () => {
    it('should return the role unchanged (no username-based inference)', () => {
      expect(resolveUserEffectiveRole('OPERATOR', 'joseph')).toBe('OPERATOR');
      expect(resolveUserEffectiveRole('OPERATOR', 'rashid')).toBe('OPERATOR');
      expect(resolveUserEffectiveRole('OPERATOR', 'arun')).toBe('OPERATOR');
      expect(resolveUserEffectiveRole('OPERATOR', 'imran')).toBe('OPERATOR');
      expect(resolveUserEffectiveRole('OPERATOR', 'mohammed')).toBe('OPERATOR');
      expect(resolveUserEffectiveRole('OPERATOR', 'suresh')).toBe('OPERATOR');
    });

    it('should return original role when no username match', () => {
      expect(resolveUserEffectiveRole('ADMIN', 'unknown')).toBe('ADMIN');
      expect(resolveUserEffectiveRole('MANAGER', 'someuser')).toBe('MANAGER');
    });

    it('should be case-insensitive for role', () => {
      expect(resolveUserEffectiveRole('admin', null)).toBe('ADMIN');
      expect(resolveUserEffectiveRole('Manager', null)).toBe('MANAGER');
    });

    it('should return null when no role provided', () => {
      expect(resolveUserEffectiveRole(null, null)).toBeNull();
      expect(resolveUserEffectiveRole(undefined, undefined)).toBeNull();
      expect(resolveUserEffectiveRole(null, 'joseph')).toBeNull();
    });
  });

  describe('getUserPermissions', () => {
    it('should return OPERATOR permissions when role is OPERATOR (no username fallback)', () => {
      const perms = getUserPermissions('OPERATOR', 'joseph');
      // OPERATOR has production:execute and all station permissions
      expect(perms).toContain('production:execute');
      expect(perms).toContain('production:cutting');
      expect(perms).toContain('production:grinding');
      expect(perms).toContain('production:tempering');
      expect(perms).toContain('production:assembly');
      expect(perms).toContain('inventory:read');
      expect(perms).toContain('dashboard:view');
    });

    it('should return ADMIN permissions when role is ADMIN', () => {
      const perms = getUserPermissions('ADMIN', 'anyuser');
      expect(perms).toContain('crm:manage');
      expect(perms).toContain('sales:read');
      expect(perms).toContain('production:execute');
    });
  });
});

describe('Path Permissions', () => {
  describe('getRequiredPermission', () => {
    it('should return correct permission for dashboard', () => {
      expect(getRequiredPermission('/dashboard')).toBe('dashboard:view');
    });

    it('should return correct permission for CRM', () => {
      expect(getRequiredPermission('/crm')).toBe('crm:manage');
    });

    it('should return station-specific permissions', () => {
      expect(getRequiredPermission('/scan?station=WC-EDG-01')).toBe('production:grinding');
      expect(getRequiredPermission('/scan?station=WC-CUT-01')).toBe('production:cutting');
      expect(getRequiredPermission('/scan?station=WC-TMP-01')).toBe('production:tempering');
      expect(getRequiredPermission('/scan?station=WC-IGU-01')).toBe('production:assembly');
    });

    it('should return undefined for unknown paths', () => {
      expect(getRequiredPermission('/unknown')).toBeUndefined();
    });
  });

  describe('canAccessPath', () => {
    it('should allow ADMIN to access all paths', () => {
      expect(canAccessPath('/dashboard', 'ADMIN')).toBe(true);
      expect(canAccessPath('/crm', 'ADMIN')).toBe(true);
      expect(canAccessPath('/scan?station=WC-EDG-01', 'ADMIN')).toBe(true);
    });

    it('should allow GRINDING_OPERATOR to access grinding station', () => {
      expect(canAccessPath('/scan?station=WC-EDG-01', 'GRINDING_OPERATOR')).toBe(true);
    });

    it('should deny GRINDING_OPERATOR access to cutting station', () => {
      expect(canAccessPath('/scan?station=WC-CUT-01', 'GRINDING_OPERATOR')).toBe(false);
    });

    it('should deny GRINDING_OPERATOR access to CRM', () => {
      expect(canAccessPath('/crm', 'GRINDING_OPERATOR')).toBe(false);
    });

    it('should deny GRINDING_OPERATOR access to procurement', () => {
      expect(canAccessPath('/purchasing', 'GRINDING_OPERATOR')).toBe(false);
    });

    it('should allow QC_INSPECTOR to access QC', () => {
      expect(canAccessPath('/qc', 'QC_INSPECTOR')).toBe(true);
    });

    it('should deny QC_INSPECTOR access to packing', () => {
      expect(canAccessPath('/packing', 'QC_INSPECTOR')).toBe(false);
    });

    it('should allow PACKING_OPERATOR to access packing', () => {
      expect(canAccessPath('/packing', 'PACKING_OPERATOR')).toBe(true);
    });

    it('should allow PRODUCTION_SUPERVISOR to access all stations', () => {
      expect(canAccessPath('/scan?station=WC-CUT-01', 'PRODUCTION_SUPERVISOR')).toBe(true);
      expect(canAccessPath('/scan?station=WC-EDG-01', 'PRODUCTION_SUPERVISOR')).toBe(true);
      expect(canAccessPath('/scan?station=WC-TMP-01', 'PRODUCTION_SUPERVISOR')).toBe(true);
      expect(canAccessPath('/scan?station=WC-IGU-01', 'PRODUCTION_SUPERVISOR')).toBe(true);
    });

    it('should allow PRODUCTION_OPERATOR to access all stations via production:execute', () => {
      expect(canAccessPath('/scan?station=WC-CUT-01', 'PRODUCTION_OPERATOR')).toBe(true);
      expect(canAccessPath('/scan?station=WC-EDG-01', 'PRODUCTION_OPERATOR')).toBe(true);
      expect(canAccessPath('/scan?station=WC-TMP-01', 'PRODUCTION_OPERATOR')).toBe(true);
      expect(canAccessPath('/scan?station=WC-IGU-01', 'PRODUCTION_OPERATOR')).toBe(true);
    });

    it('should allow bare /scan for operators with any station permission', () => {
      expect(canAccessPath('/scan', 'GRINDING_OPERATOR')).toBe(true);
      expect(canAccessPath('/scan', 'CUTTING_OPERATOR')).toBe(true);
      expect(canAccessPath('/scan', 'PRODUCTION_OPERATOR')).toBe(true);
      expect(canAccessPath('/scan', 'QC_INSPECTOR')).toBe(false);
    });
  });
});

describe('Navigation Filtering', () => {
  describe('hasRoleAccess', () => {
    it('should return true when no roles specified', () => {
      expect(hasRoleAccess('ADMIN', undefined)).toBe(true);
      expect(hasRoleAccess('ADMIN', [])).toBe(true);
    });

    it('should return false when userRole is null/undefined', () => {
      expect(hasRoleAccess(null, ['ADMIN'])).toBe(false);
      expect(hasRoleAccess(undefined, ['ADMIN'])).toBe(false);
    });

    it('should return true when userRole is in allowedRoles', () => {
      expect(hasRoleAccess('ADMIN', ['ADMIN', 'MANAGER'])).toBe(true);
      expect(hasRoleAccess('GRINDING_OPERATOR', ['GRINDING_OPERATOR', 'PRODUCTION_OPERATOR'])).toBe(true);
    });

    it('should be case-insensitive', () => {
      expect(hasRoleAccess('admin', ['ADMIN'])).toBe(true);
      expect(hasRoleAccess('grinding_operator', ['GRINDING_OPERATOR'])).toBe(true);
    });

    it('should return false when userRole not in allowedRoles', () => {
      expect(hasRoleAccess('GRINDING_OPERATOR', ['ADMIN', 'MANAGER'])).toBe(false);
    });
  });

  // Helper to create enabled features for tests (fail-closed: must explicitly enable features)
const testEnabledFeatures = {
  CRM: true,
  SALES: true,
  ESTIMATION: true,
  PROCUREMENT: true,
  PRODUCTION: true,
  QUALITY: true,
  PACKING: true,
  REPORTS: true,
  INVENTORY: true,
  ORGANIZATION: true,
  FINANCE: true,
  GLASS_3D_STUDIO: true,
};

describe('filterNavigationCategories', () => {
    it('should return all categories for ADMIN', () => {
      const result = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'ADMIN', testEnabledFeatures);
      expect(result.length).toBeGreaterThan(0);
      const categoryIds = result.map(c => c.id);
      expect(categoryIds).toContain('workspace');
      expect(categoryIds).toContain('business-operations');
      expect(categoryIds).toContain('manufacturing-operations');
      expect(categoryIds).toContain('inventory-warehouse');
      expect(categoryIds).toContain('quality-maintenance');
      expect(categoryIds).toContain('insights-administration');
    });

    it('should only show Workspace and Manufacturing for GRINDING_OPERATOR', () => {
      const result = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'GRINDING_OPERATOR', testEnabledFeatures);
      const categoryIds = result.map(c => c.id);
      expect(categoryIds).toContain('workspace');
      expect(categoryIds).toContain('manufacturing-operations');
      expect(categoryIds).not.toContain('business-operations');
      expect(categoryIds).not.toContain('insights-administration');
    });

    it('should only show Edge Grinding under Production Operations for GRINDING_OPERATOR', () => {
      const result = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'GRINDING_OPERATOR', testEnabledFeatures);
      const mfgCategory = result.find(c => c.id === 'manufacturing-operations');
      expect(mfgCategory).toBeDefined();

      if (mfgCategory?.subgroups) {
        const prodOps = mfgCategory.subgroups.find(sg => sg.id === 'mfg-production-ops');
        expect(prodOps).toBeDefined();

        if (prodOps?.items) {
          const itemIds = prodOps.items.map(item => item.id);
          expect(itemIds).toContain('edge-grinding');
          expect(itemIds).toContain('shift-handovers');
          expect(itemIds).not.toContain('glass-cutting');
          expect(itemIds).not.toContain('tempering');
          expect(itemIds).not.toContain('igu-assembly');
        }
      }
    });

    it('should show Quality & Rework for QC_INSPECTOR', () => {
      const result = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'QC_INSPECTOR', testEnabledFeatures);
      const mfgCategory = result.find(c => c.id === 'manufacturing-operations');
      expect(mfgCategory).toBeDefined();

      if (mfgCategory?.subgroups) {
        const qualityRework = mfgCategory.subgroups.find(sg => sg.id === 'mfg-quality-rework');
        expect(qualityRework).toBeDefined();
        expect(qualityRework?.items.map(i => i.id)).toContain('quality-control');
        expect(qualityRework?.items.map(i => i.id)).toContain('rework-management');
      }
    });

    it('should show Packing & Completion for PACKING_OPERATOR', () => {
      const result = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'PACKING_OPERATOR', testEnabledFeatures);
      const mfgCategory = result.find(c => c.id === 'manufacturing-operations');
      expect(mfgCategory).toBeDefined();

      if (mfgCategory?.subgroups) {
        const packing = mfgCategory.subgroups.find(sg => sg.id === 'mfg-packing-completion');
        expect(packing).toBeDefined();
        expect(packing?.items.map(i => i.id)).toContain('packing-dispatch');
        expect(packing?.items.map(i => i.id)).toContain('production-tracking');
        expect(packing?.items.map(i => i.id)).toContain('completed-job-cards');
      }
    });

    it('should show Inventory for PRODUCTION_OPERATOR', () => {
      const result = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'PRODUCTION_OPERATOR', testEnabledFeatures);
      const categoryIds = result.map(c => c.id);
      expect(categoryIds).toContain('inventory-warehouse');
    });

    it('should filter by search query', () => {
      const result = filterNavigationCategories(NAVIGATION_CATEGORIES, 'grinding', 'ADMIN', testEnabledFeatures);
      const found = result.some(cat =>
        cat.items?.some(item => item.label.toLowerCase().includes('grinding')) ||
        cat.subgroups?.some(sg => sg.items.some(item => item.label.toLowerCase().includes('grinding')))
      );
      expect(found).toBe(true);
    });
  });

  describe('Station-specific navigation items', () => {
    const navCategories = NAVIGATION_CATEGORIES;

    it('should have Glass Cutting restricted to CUTTING_OPERATOR', () => {
      const mfgCategory = navCategories.find(c => c.id === 'manufacturing-operations');
      const prodOps = mfgCategory?.subgroups?.find(sg => sg.id === 'mfg-production-ops');
      const cutting = prodOps?.items.find(item => item.id === 'glass-cutting');

      expect(cutting).toBeDefined();
      expect(cutting?.roles).toContain('CUTTING_OPERATOR');
      expect(cutting?.roles).toContain('PRODUCTION_OPERATOR');
      expect(cutting?.roles).toContain('OPERATOR');
      expect(cutting?.roles).toContain('PRODUCTION_SUPERVISOR');
      expect(cutting?.roles).toContain('SUPERVISOR');
      expect(cutting?.roles).toContain('PRODUCTION_MANAGER');
    });

    it('should have Edge Grinding restricted to GRINDING_OPERATOR', () => {
      const mfgCategory = navCategories.find(c => c.id === 'manufacturing-operations');
      const prodOps = mfgCategory?.subgroups?.find(sg => sg.id === 'mfg-production-ops');
      const grinding = prodOps?.items.find(item => item.id === 'edge-grinding');

      expect(grinding).toBeDefined();
      expect(grinding?.roles).toContain('GRINDING_OPERATOR');
      expect(grinding?.roles).toContain('PRODUCTION_OPERATOR');
      expect(grinding?.roles).toContain('OPERATOR');
      expect(grinding?.roles).toContain('PRODUCTION_SUPERVISOR');
      expect(grinding?.roles).toContain('SUPERVISOR');
      expect(grinding?.roles).toContain('PRODUCTION_MANAGER');
    });

    it('should have Tempering restricted to TEMPERING_OPERATOR', () => {
      const mfgCategory = navCategories.find(c => c.id === 'manufacturing-operations');
      const prodOps = mfgCategory?.subgroups?.find(sg => sg.id === 'mfg-production-ops');
      const tempering = prodOps?.items.find(item => item.id === 'tempering');

      expect(tempering).toBeDefined();
      expect(tempering?.roles).toContain('TEMPERING_OPERATOR');
      expect(tempering?.roles).toContain('PRODUCTION_OPERATOR');
      expect(tempering?.roles).toContain('OPERATOR');
    });

    it('should have IGU Assembly restricted to IGU_ASSEMBLY_OPERATOR', () => {
      const mfgCategory = navCategories.find(c => c.id === 'manufacturing-operations');
      const prodOps = mfgCategory?.subgroups?.find(sg => sg.id === 'mfg-production-ops');
      const igu = prodOps?.items.find(item => item.id === 'igu-assembly');

      expect(igu).toBeDefined();
      expect(igu?.roles).toContain('IGU_ASSEMBLY_OPERATOR');
      expect(igu?.roles).toContain('PRODUCTION_OPERATOR');
      expect(igu?.roles).toContain('OPERATOR');
    });

    it('should have Quality Control restricted to QC_INSPECTOR', () => {
      const mfgCategory = navCategories.find(c => c.id === 'manufacturing-operations');
      const qualityRework = mfgCategory?.subgroups?.find(sg => sg.id === 'mfg-quality-rework');
      const qc = qualityRework?.items.find(item => item.id === 'quality-control');

      expect(qc).toBeDefined();
      expect(qc?.roles).toContain('QC_INSPECTOR');
      expect(qc?.roles).toContain('QC');
      expect(qc?.roles).toContain('QUALITY_MANAGER');
    });

    it('should have Packing & Dispatch restricted to PACKING_OPERATOR', () => {
      const mfgCategory = navCategories.find(c => c.id === 'manufacturing-operations');
      const packing = mfgCategory?.subgroups?.find(sg => sg.id === 'mfg-packing-completion');
      const packingDispatch = packing?.items.find(item => item.id === 'packing-dispatch');

      expect(packingDispatch).toBeDefined();
      expect(packingDispatch?.roles).toContain('PACKING_OPERATOR');
      expect(packingDispatch?.roles).toContain('PACKING');
      expect(packingDispatch?.roles).toContain('PRODUCTION_OPERATOR');
      expect(packingDispatch?.roles).toContain('OPERATOR');
      expect(packingDispatch?.roles).toContain('DISPATCH_MANAGER');
    });
  });
});

describe('Module Permission Matrix Consistency', () => {
  it('should have all station roles defined in ROLE_PERMISSION_MAP', () => {
    const stationRoles = [
      'CUTTING_OPERATOR',
      'GRINDING_OPERATOR',
      'TEMPERING_OPERATOR',
      'IGU_ASSEMBLY_OPERATOR',
      'PACKING_OPERATOR',
      'QC_INSPECTOR',
      'ASSEMBLY_OPERATOR',
    ];

    for (const role of stationRoles) {
      expect(ROLE_PERMISSION_MAP[role]).toBeDefined();
      expect(ROLE_PERMISSION_MAP[role]!.length).toBeGreaterThan(0);
    }
  });

  it('should have dashboard:view for all station roles', () => {
    const stationRoles = [
      'CUTTING_OPERATOR',
      'GRINDING_OPERATOR',
      'TEMPERING_OPERATOR',
      'IGU_ASSEMBLY_OPERATOR',
      'PACKING_OPERATOR',
      'QC_INSPECTOR',
      'ASSEMBLY_OPERATOR',
    ];

    for (const role of stationRoles) {
      expect(ROLE_PERMISSION_MAP[role]).toContain('dashboard:view');
    }
  });

  it('should have station-specific production permission for each role', () => {
    expect(ROLE_PERMISSION_MAP['CUTTING_OPERATOR']).toContain('production:cutting');
    expect(ROLE_PERMISSION_MAP['GRINDING_OPERATOR']).toContain('production:grinding');
    expect(ROLE_PERMISSION_MAP['TEMPERING_OPERATOR']).toContain('production:tempering');
    expect(ROLE_PERMISSION_MAP['IGU_ASSEMBLY_OPERATOR']).toContain('production:assembly');
    expect(ROLE_PERMISSION_MAP['ASSEMBLY_OPERATOR']).toContain('production:assembly');
  });

  it('should NOT have other station permissions for GRINDING_OPERATOR', () => {
    expect(ROLE_PERMISSION_MAP['GRINDING_OPERATOR']).not.toContain('production:cutting');
    expect(ROLE_PERMISSION_MAP['GRINDING_OPERATOR']).not.toContain('production:tempering');
    expect(ROLE_PERMISSION_MAP['GRINDING_OPERATOR']).not.toContain('production:assembly');
  });

  it('should have quality:inspect only for QC_INSPECTOR and QC', () => {
    const stationRoles = [
      'CUTTING_OPERATOR',
      'GRINDING_OPERATOR',
      'TEMPERING_OPERATOR',
      'IGU_ASSEMBLY_OPERATOR',
      'PACKING_OPERATOR',
      'ASSEMBLY_OPERATOR',
    ];

    for (const role of stationRoles) {
      expect(ROLE_PERMISSION_MAP[role]).not.toContain('quality:inspect');
    }

    expect(ROLE_PERMISSION_MAP['QC_INSPECTOR']).toContain('quality:inspect');
    expect(ROLE_PERMISSION_MAP['QC']).toContain('quality:inspect');
  });

  it('should have inventory:write only for PACKING_OPERATOR and PACKING', () => {
    const stationRoles = [
      'CUTTING_OPERATOR',
      'GRINDING_OPERATOR',
      'TEMPERING_OPERATOR',
      'IGU_ASSEMBLY_OPERATOR',
      'QC_INSPECTOR',
      'ASSEMBLY_OPERATOR',
    ];

    for (const role of stationRoles) {
      expect(ROLE_PERMISSION_MAP[role]).not.toContain('inventory:write');
    }

    expect(ROLE_PERMISSION_MAP['PACKING_OPERATOR']).toContain('inventory:write');
    expect(ROLE_PERMISSION_MAP['PACKING']).toContain('inventory:write');
  });

  it('should have production:execute for PRODUCTION_OPERATOR and OPERATOR', () => {
    expect(ROLE_PERMISSION_MAP['PRODUCTION_OPERATOR']).toContain('production:execute');
    expect(ROLE_PERMISSION_MAP['OPERATOR']).toContain('production:execute');
    expect(ROLE_PERMISSION_MAP['PRODUCTION_SUPERVISOR']).toContain('production:execute');
    expect(ROLE_PERMISSION_MAP['PRODUCTION_MANAGER']).toContain('production:execute');
  });

  it('station roles should NOT have production:execute (strict granular)', () => {
    const stationRoles = [
      'CUTTING_OPERATOR',
      'GRINDING_OPERATOR',
      'TEMPERING_OPERATOR',
      'IGU_ASSEMBLY_OPERATOR',
      'PACKING_OPERATOR',
      'QC_INSPECTOR',
      'ASSEMBLY_OPERATOR',
    ];

    for (const role of stationRoles) {
      expect(ROLE_PERMISSION_MAP[role]).not.toContain('production:execute');
    }
  });
});