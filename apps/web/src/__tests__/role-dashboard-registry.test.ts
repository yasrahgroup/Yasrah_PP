import { describe, expect, it } from 'vitest';
import { getRoleDashboardConfig } from '../modules/dashboard/roleDashboardRegistry';
import { ROLE_PERMISSION_MAP, hasModulePermission, isPlatformRoleName } from '../platform/authorization/permissions';

describe('Role Dashboard Registry & Expanded Role Segregation', () => {
  it('provides dedicated task-focused workspaces for field, plant, and portal roles', () => {
    const driver = getRoleDashboardConfig('DRIVER');
    expect(driver.workspaceTitle).toBe('Delivery Driver Workspace');
    expect(driver.workflowSteps).toContain("Today's Deliveries");
    expect(driver.workflowSteps).toContain('Capture POD');

    const cutting = getRoleDashboardConfig('CUTTING_OPERATOR');
    expect(cutting.workspaceTitle).toBe('Cutting Line Station');

    const customer = getRoleDashboardConfig('CUSTOMER');
    expect(customer.workspaceTitle).toBe('Customer Self-Service Portal');

    const dealer = getRoleDashboardConfig('DEALER');
    expect(dealer.workspaceTitle).toBe('Dealer & Distributor Portal');
  });

  it('enforces least-privilege boundaries for DRIVER and external portal roles', () => {
    expect(ROLE_PERMISSION_MAP.DRIVER).toEqual(['dashboard:view', 'inventory:read']);
    expect(hasModulePermission('DRIVER', 'finance:read')).toBe(false);
    expect(hasModulePermission('DRIVER', 'crm:manage')).toBe(false);
    expect(hasModulePermission('DRIVER', 'organization:manage')).toBe(false);

    expect(hasModulePermission('DEALER', 'organization:manage')).toBe(false);
    expect(hasModulePermission('ARCHITECT', 'finance:read')).toBe(false);
    expect(isPlatformRoleName('PLATFORM_OPERATIONS_ADMIN')).toBe(true);
  });
});
