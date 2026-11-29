import { describe, expect, it } from 'vitest';
import { hasModulePermission } from '../platform/authorization/permissions';
import { canAccessPath } from '../platform/authorization/path-permissions';
import { NAVIGATION_CATEGORIES, filterNavigationCategories } from '../platform/navigation/navigation';

describe('Centralized RBAC Role & Navigation Segregation', () => {
  it('supports new platform and company administrative roles', () => {
    expect(hasModulePermission('COMPANY_OWNER', 'organization:manage')).toBe(true);
    expect(hasModulePermission('DEPARTMENT_MANAGER', 'production:execute')).toBe(true);
    expect(hasModulePermission('SUPERVISOR', 'production:execute')).toBe(true);
    expect(hasModulePermission('SUPERVISOR', 'finance:read')).toBe(false);
    expect(hasModulePermission('EXECUTIVE', 'sales:write')).toBe(true);
    expect(hasModulePermission('EXECUTIVE', 'organization:manage')).toBe(false);

    expect(canAccessPath('/settings', 'COMPANY_OWNER')).toBe(true);
    expect(canAccessPath('/settings', 'EXECUTIVE')).toBe(false);
    expect(canAccessPath('/platform-admin', 'COMPANY_OWNER')).toBe(false);
    expect(canAccessPath('/platform-admin', 'PLATFORM_SUPER_ADMIN')).toBe(true);
  });

  it('exposes Global User Directory and Global Roles only to platform roles', () => {
    const superAdminNav = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'PLATFORM_SUPER_ADMIN', {});
    const platformCategory = superAdminNav.find((c) => c.id === 'platform-admin');
    expect(platformCategory).toBeDefined();
    expect(platformCategory?.items?.map((i) => i.id)).toContain('platform-global-users');
    expect(platformCategory?.items?.map((i) => i.id)).toContain('platform-global-roles');

    const companyOwnerNav = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'COMPANY_OWNER', {});
    expect(companyOwnerNav.find((c) => c.id === 'platform-admin')).toBeUndefined();
  });
});
