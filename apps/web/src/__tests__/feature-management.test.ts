import { describe, expect, it } from 'vitest';
import {
  NAVIGATION_CATEGORIES,
  filterNavigationCategories,
} from '../platform/navigation/navigation';

describe('Centralized Multi-Company Feature Navigation', () => {
  it('shows Platform Administration only to PLATFORM_SUPER_ADMIN', () => {
    const platformNav = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'PLATFORM_SUPER_ADMIN');
    const companyAdminNav = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'COMPANY_SUPER_ADMIN');

    expect(platformNav.some((c) => c.id === 'platform-admin')).toBe(true);
    expect(companyAdminNav.some((c) => c.id === 'platform-admin')).toBe(false);
  });

  it('hides disabled modules from company navigation', () => {
    const filtered = filterNavigationCategories(
      NAVIGATION_CATEGORIES,
      '',
      'COMPANY_SUPER_ADMIN',
      { PROCUREMENT: false, SALES: true }
    );

    const bizOps = filtered.find((c) => c.id === 'business-operations');
    expect(bizOps).toBeDefined();
    expect(bizOps?.items?.some((i) => i.id === 'procurement')).toBe(false);
    expect(bizOps?.items?.some((i) => i.id === 'sales-crm')).toBe(true);
  });
});
