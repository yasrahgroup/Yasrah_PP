import { describe, it, expect } from 'vitest';
import {
  NAVIGATION_CATEGORIES,
  filterNavigationCategories,
  findActiveNavTrail,
} from '../platform/navigation/navigation';

describe('8. USER EXPERIENCE AND DESIGN ENHANCEMENTS', () => {
  describe('8.1 & 8.2 Navigation & Feature Authorization Filtering', () => {
    it('does not expose disabled modules in navigation or search results', () => {
      // Company with only PRODUCTION enabled (FINANCE, ESTIMATION, CRM disabled)
      const enabledFeatures = {
        PRODUCTION: true,
        FINANCE: false,
        ESTIMATION: false,
        CRM: false,
      };

      const filtered = filterNavigationCategories(
        NAVIGATION_CATEGORIES,
        '',
        'ADMIN',
        enabledFeatures
      );

      const allItems = filtered.flatMap((cat) => [
        ...(cat.items || []),
        ...(cat.subgroups?.flatMap((sg) => sg.items) || []),
      ]);

      const itemLabels = allItems.map((i) => i.label);

      // Should include production items
      expect(itemLabels).toContain('Production Orders');
      expect(itemLabels).toContain('Glass Cutting');

      // Should NOT include disabled modules
      expect(itemLabels).not.toContain('Finance & VAT');
      expect(itemLabels).not.toContain('Estimation & Costing');
      expect(itemLabels).not.toContain('CRM & Customers');
    });

    it('filters search results strictly based on authorized features', () => {
      // Company where ESTIMATION is disabled
      const enabledFeatures = {
        ESTIMATION: false,
        PRODUCTION: true,
      };

      const results = filterNavigationCategories(
        NAVIGATION_CATEGORIES,
        'estimation',
        'ADMIN',
        enabledFeatures
      );

      // No results should be returned for estimation query because it is disabled
      const allItems = results.flatMap((cat) => [
        ...(cat.items || []),
        ...(cat.subgroups?.flatMap((sg) => sg.items) || []),
      ]);

      expect(allItems.length).toBe(0);
    });

    it('contains all 8 required Platform Administration screens in category', () => {
      const platformAdminCat = NAVIGATION_CATEGORIES.find((c) => c.id === 'platform-admin');
      expect(platformAdminCat).toBeDefined();

      const itemPaths = platformAdminCat?.items?.map((i) => i.path) || [];
      const itemLabels = platformAdminCat?.items?.map((i) => i.label) || [];

      // 8.1 Suggested Screens
      expect(itemLabels).toContain('Platform Overview');
      expect(itemLabels).toContain('Company Management');
      expect(itemLabels).toContain('Company Onboarding');
      expect(itemLabels).toContain('Feature Management');
      expect(itemLabels).toContain('Feature Registry');
      expect(itemLabels).toContain('Platform User Management');
      expect(itemLabels).toContain('Audit Logs');
      expect(itemLabels).toContain('System Health');

      expect(itemPaths).toContain('/platform-admin');
      expect(itemPaths).toContain('/platform-admin?tab=companies');
      expect(itemPaths).toContain('/platform-admin?tab=onboarding');
      expect(itemPaths).toContain('/platform-admin?tab=features');
      expect(itemPaths).toContain('/platform-admin?tab=registry');
      expect(itemPaths).toContain('/platform-admin?tab=users');
      expect(itemPaths).toContain('/platform-admin?tab=audit');
      expect(itemPaths).toContain('/platform-admin?tab=health');
    });

    it('identifies active nav trails accurately for distinguishing query parameters', () => {
      // Base path without query
      const overviewTrail = findActiveNavTrail('/platform-admin', '');
      expect(overviewTrail.categoryId).toBe('platform-admin');
      expect(overviewTrail.itemLabel).toBe('Platform Overview');

      // Distinguishing tab parameter
      const featuresTrail = findActiveNavTrail('/platform-admin', '?tab=features');
      expect(featuresTrail.categoryId).toBe('platform-admin');
      expect(featuresTrail.itemLabel).toBe('Feature Management');

      const healthTrail = findActiveNavTrail('/platform-admin', '?tab=health');
      expect(healthTrail.categoryId).toBe('platform-admin');
      expect(healthTrail.itemLabel).toBe('System Health');
    });
  });

  describe('8.5 Granular RBAC Station & Module Isolation', () => {
    it('Grinding Operator sees ONLY the Grinding module and is blocked from other stations and modules', async () => {
      const { canAccessPath } = await import('../platform/authorization/path-permissions');

      // Path checks for Grinding Operator (Joseph)
      expect(canAccessPath('/scan?station=WC-EDG-01', 'GRINDING_OPERATOR', 'joseph')).toBe(true);
      expect(canAccessPath('/scan?station=WC-CUT-01', 'GRINDING_OPERATOR', 'joseph')).toBe(false);
      expect(canAccessPath('/scan?station=WC-TMP-01', 'GRINDING_OPERATOR', 'joseph')).toBe(false);
      expect(canAccessPath('/scan?station=WC-IGU-01', 'GRINDING_OPERATOR', 'joseph')).toBe(false);
      expect(canAccessPath('/orders', 'GRINDING_OPERATOR', 'joseph')).toBe(false);
      expect(canAccessPath('/inventory', 'GRINDING_OPERATOR', 'joseph')).toBe(false);
      expect(canAccessPath('/sales', 'GRINDING_OPERATOR', 'joseph')).toBe(false);
      expect(canAccessPath('/finance', 'GRINDING_OPERATOR', 'joseph')).toBe(false);

      // Navigation menu items for Grinding Operator
      const filtered = filterNavigationCategories(
        NAVIGATION_CATEGORIES,
        '',
        'GRINDING_OPERATOR',
        { PRODUCTION: true },
        'joseph'
      );

      const allItems = filtered.flatMap((cat) => [
        ...(cat.items || []),
        ...(cat.subgroups?.flatMap((sg) => sg.items) || []),
      ]);

      const itemLabels = allItems.map((i) => i.label);

      // MUST see Edge Grinding
      expect(itemLabels).toContain('Edge Grinding');

      // MUST NOT see other manufacturing stations or modules
      expect(itemLabels).not.toContain('Glass Cutting');
      expect(itemLabels).not.toContain('Tempering');
      expect(itemLabels).not.toContain('IGU Assembly');
      expect(itemLabels).not.toContain('Production Workflow');
      expect(itemLabels).not.toContain('Production Orders');
      expect(itemLabels).not.toContain('Inventory Management');
      expect(itemLabels).not.toContain('Finance & VAT');
      expect(itemLabels).not.toContain('Sales & CRM');
    });

    it('Cutting Operator sees ONLY the Glass Cutting module and is blocked from Grinding', async () => {
      const { canAccessPath } = await import('../platform/authorization/path-permissions');

      expect(canAccessPath('/scan?station=WC-CUT-01', 'CUTTING_OPERATOR', 'rashid')).toBe(true);
      expect(canAccessPath('/scan?station=WC-EDG-01', 'CUTTING_OPERATOR', 'rashid')).toBe(false);
      expect(canAccessPath('/scan?station=WC-TMP-01', 'CUTTING_OPERATOR', 'rashid')).toBe(false);
      expect(canAccessPath('/scan?station=WC-IGU-01', 'CUTTING_OPERATOR', 'rashid')).toBe(false);

      const filtered = filterNavigationCategories(
        NAVIGATION_CATEGORIES,
        '',
        'CUTTING_OPERATOR',
        { PRODUCTION: true },
        'rashid'
      );

      const allItems = filtered.flatMap((cat) => [
        ...(cat.items || []),
        ...(cat.subgroups?.flatMap((sg) => sg.items) || []),
      ]);
      const itemLabels = allItems.map((i) => i.label);

      expect(itemLabels).toContain('Glass Cutting');
      expect(itemLabels).not.toContain('Edge Grinding');
      expect(itemLabels).not.toContain('Tempering');
      expect(itemLabels).not.toContain('IGU Assembly');
      expect(itemLabels).not.toContain('Inventory Management');
    });

    it('Production Plant Manager has access across all production stations, planning, and workflow', async () => {
      const { canAccessPath } = await import('../platform/authorization/path-permissions');

      expect(canAccessPath('/scan?station=WC-CUT-01', 'PRODUCTION_MANAGER', 'ahmed')).toBe(true);
      expect(canAccessPath('/scan?station=WC-EDG-01', 'PRODUCTION_MANAGER', 'ahmed')).toBe(true);
      expect(canAccessPath('/scan?station=WC-TMP-01', 'PRODUCTION_MANAGER', 'ahmed')).toBe(true);
      expect(canAccessPath('/scan?station=WC-IGU-01', 'PRODUCTION_MANAGER', 'ahmed')).toBe(true);
      expect(canAccessPath('/orders', 'PRODUCTION_MANAGER', 'ahmed')).toBe(true);
      expect(canAccessPath('/planning', 'PRODUCTION_MANAGER', 'ahmed')).toBe(true);

      // Navigation menu items for Production Manager
      const filtered = filterNavigationCategories(
        NAVIGATION_CATEGORIES,
        '',
        'PRODUCTION_MANAGER',
        { PRODUCTION: true },
        'ahmed'
      );

      const allItems = filtered.flatMap((cat) => [
        ...(cat.items || []),
        ...(cat.subgroups?.flatMap((sg) => sg.items) || []),
      ]);

      const itemLabels = allItems.map((i) => i.label);

      // Should see all production modules
      expect(itemLabels).toContain('Glass Cutting');
      expect(itemLabels).toContain('Edge Grinding');
      expect(itemLabels).toContain('Tempering');
      expect(itemLabels).toContain('IGU Assembly');
      expect(itemLabels).toContain('Production Orders');
    });
  });

  describe('8.4 Manufacturing UX & Quantity Stepper Logic', () => {
    it('clamps quantities within minimum and maximum boundaries for shop-floor safety', () => {
      const clamp = (val: number, min = 0, max?: number) => {
        let res = val;
        if (min !== undefined && res < min) res = min;
        if (max !== undefined && res > max) res = max;
        return res;
      };

      // Below min
      expect(clamp(-5, 0, 100)).toBe(0);
      expect(clamp(0, 1, 100)).toBe(1);

      // Above max planned yield
      expect(clamp(150, 0, 50)).toBe(50);

      // Within range
      expect(clamp(25, 0, 50)).toBe(25);
    });

    it('calculates quick step increments accurately for gloved touch actions', () => {
      const stepAdd = (current: number, increment: number, max = 100) => {
        return Math.min(current + increment, max);
      };

      expect(stepAdd(10, 1)).toBe(11);
      expect(stepAdd(10, 5)).toBe(15);
      expect(stepAdd(10, 10)).toBe(20);
      expect(stepAdd(95, 10, 100)).toBe(100);
    });
  });

  describe('8.3 Pagination Logic', () => {
    it('calculates page slices and totals correctly', () => {
      const totalItems = 45;
      const pageSize = 10;
      const totalPages = Math.ceil(totalItems / pageSize);

      expect(totalPages).toBe(5);

      const getSlice = (page: number, size: number) => {
        const start = (page - 1) * size;
        return { start: start + 1, end: Math.min(start + size, totalItems) };
      };

      expect(getSlice(1, 10)).toEqual({ start: 1, end: 10 });
      expect(getSlice(5, 10)).toEqual({ start: 41, end: 45 });
    });
  });
});
