import { describe, it, expect } from 'vitest';
import {
  evaluateEffectiveAccess,
  evaluateMakerChecker,
  hasGranularPermission,
  hasModulePermission,
  isPlatformRoleName,
  SEGREGATION_OF_DUTIES_RULES,
} from '../platform/authorization/permissions';
import { canAccessPath } from '../platform/authorization/path-permissions';
import {
  filterNavigationCategories,
  NAVIGATION_CATEGORIES,
} from '../platform/navigation/navigation';
import { createMockApiHandler } from '../../vite.mock-api';

const ALL_ENABLED_FEATURES: Record<string, boolean> = {
  PRODUCTION: true,
  INVENTORY: true,
  QUALITY: true,
  SALES: true,
  CRM: true,
  FINANCE: true,
  ESTIMATION: true,
  PROCUREMENT: true,
  PACKING: true,
  'PACKING.RACK_MANAGEMENT': true,
  GLASS_ENGINEERING: true,
  REPORTS: true,
  MAINTENANCE: true,
  SITE_SURVEY: true,
  GLASS_3D_STUDIO: true,
  PROJECTS: true,
  ORGANIZATION: true,
};

function collectNavIds(role: string, features?: Record<string, boolean>): string[] {
  const effectiveFeatures = features ? { ...ALL_ENABLED_FEATURES, ...features } : ALL_ENABLED_FEATURES;
  const cats = filterNavigationCategories(NAVIGATION_CATEGORIES, '', role, effectiveFeatures);
  const ids: string[] = [];
  for (const cat of cats) {
    if (cat.items) ids.push(...cat.items.map((i) => i.id));
    if (cat.subgroups) {
      for (const sg of cat.subgroups) {
        ids.push(...sg.items.map((i) => i.id));
      }
    }
  }
  return ids;
}

describe('Yasrah Glass ERP/MES — Role-wise Module Segregation Checklist (4-Layer Verification)', () => {
  it('1. Platform-level roles are segregated from tenant business data without explicit cross-company grant', async () => {
    const { handleRequest } = createMockApiHandler();

    expect(isPlatformRoleName('PLATFORM_SUPER_ADMIN')).toBe(true);
    expect(isPlatformRoleName('PLATFORM_SUPPORT_ADMIN')).toBe(true);
    expect(isPlatformRoleName('PLATFORM_FINANCE_ADMIN')).toBe(true);
    expect(isPlatformRoleName('PLATFORM_AUDITOR')).toBe(true);

    // Navigation & routes: platform roles see Platform Administration only, never tenant ERP pages
    for (const role of ['PLATFORM_SUPER_ADMIN', 'PLATFORM_SUPPORT_ADMIN', 'PLATFORM_FINANCE_ADMIN', 'PLATFORM_AUDITOR']) {
      expect(canAccessPath('/platform-admin', role)).toBe(true);
      expect(canAccessPath('/finance', role)).toBe(false);
      expect(canAccessPath('/orders', role)).toBe(false);
    }

    // Platform Support Admin cannot manage features or onboard companies
    expect(canAccessPath('/platform-admin?tab=features', 'PLATFORM_SUPPORT_ADMIN')).toBe(false);
    expect(canAccessPath('/platform-admin?tab=onboarding', 'PLATFORM_SUPPORT_ADMIN')).toBe(false);
    expect(canAccessPath('/platform-admin?tab=audit', 'PLATFORM_AUDITOR')).toBe(true);
    expect(canAccessPath('/platform-admin?tab=features', 'PLATFORM_AUDITOR')).toBe(false);

    // Backend API: Platform Support & Super Admin cannot read tenant orders without an active grant
    const supportOrdersRes = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders',
      headers: { Authorization: 'Bearer mock-token-support' },
    });
    expect(supportOrdersRes.status).toBe(403);
    expect((supportOrdersRes.body as { code: string }).code).toBe('CROSS_COMPANY_ACCESS_REQUIRED');

    const supportMutateFeatures = await handleRequest({
      method: 'PUT',
      url: '/api/v1/platform/features',
      headers: { Authorization: 'Bearer mock-token-support' },
      body: { tenant_id: 'tenant-yasrah-001', feature_key: 'FINANCE', enabled: false },
    });
    expect(supportMutateFeatures.status).toBe(403);

    // Grant cross-company access -> now read is allowed and audited
    const grantRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/platform/cross-company-grants',
      headers: { Authorization: 'Bearer mock-token-superadmin' },
      body: { admin_user_id: 'u-pauditor', target_tenant_id: 'tenant-yasrah-001', ticket_ref: 'AUD-2026-01' },
    });
    expect(grantRes.status).toBe(201);

    // Platform Auditor with grant can GET but NEVER POST/mutate
    const auditorGet = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders',
      headers: { Authorization: 'Bearer mock-token-pauditor', 'X-Tenant-Id': 'tenant-yasrah-001' },
    });
    expect(auditorGet.status).toBe(200);

    const auditorPost = await handleRequest({
      method: 'POST',
      url: '/api/v1/orders',
      headers: { Authorization: 'Bearer mock-token-pauditor', 'X-Tenant-Id': 'tenant-yasrah-001' },
      body: { quantity: 5 },
    });
    expect(auditorPost.status).toBe(403);
  });

  it('2. Unauthenticated requests to protected APIs return 401 UNAUTHORIZED', async () => {
    const { handleRequest } = createMockApiHandler();
    const res = await handleRequest({ method: 'GET', url: '/api/v1/finance/summary' });
    expect(res.status).toBe(401);
    expect((res.body as { code: string }).code).toBe('UNAUTHORIZED');
  });

  it('3. Sales Executive sees CRM & Sales only; Finance, Procurement, Production, and RBAC settings are blocked across UI and API', async () => {
    const { handleRequest } = createMockApiHandler();
    const navIds = collectNavIds('SALES_EXECUTIVE');

    expect(navIds).toContain('crm');
    expect(navIds).toContain('sales-crm');
    expect(navIds).not.toContain('finance-vat');
    expect(navIds).not.toContain('procurement');
    expect(navIds).not.toContain('roles-permissions');

    expect(canAccessPath('/finance', 'SALES_EXECUTIVE')).toBe(false);
    expect(canAccessPath('/purchasing', 'SALES_EXECUTIVE')).toBe(false);
    expect(canAccessPath('/settings?tab=roles', 'SALES_EXECUTIVE')).toBe(false);

    const finApi = await handleRequest({
      method: 'GET',
      url: '/api/v1/finance/summary',
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(finApi.status).toBe(403);

    const procApi = await handleRequest({
      method: 'GET',
      url: '/api/v1/procurement/purchase-orders',
      headers: { Authorization: 'Bearer mock-token-salesexec' },
    });
    expect(procApi.status).toBe(403);
  });

  it('4. Estimation Engineer / Estimator sees Estimation, Site Surveys, and Glass 3D Studio while Finance & Procurement remain hidden', () => {
    const navIds = collectNavIds('ESTIMATION_ENGINEER');
    expect(navIds).toContain('estimations');
    expect(navIds).toContain('site-surveys');
    expect(navIds).toContain('3d-design-studio');
    expect(navIds).not.toContain('finance-vat');
    expect(navIds).not.toContain('procurement');

    const legacyEstimatorIds = collectNavIds('ESTIMATOR');
    expect(legacyEstimatorIds).toContain('estimations');
    expect(legacyEstimatorIds).toContain('site-surveys');
    expect(legacyEstimatorIds).not.toContain('finance-vat');
  });

  it('5. Dispatch Manager is removed from Finance & VAT across navigation, routes, and API', async () => {
    const { handleRequest } = createMockApiHandler();
    const navIds = collectNavIds('DISPATCH_MANAGER');
    expect(navIds).not.toContain('finance-vat');
    expect(canAccessPath('/finance', 'DISPATCH_MANAGER')).toBe(false);
    expect(hasModulePermission('DISPATCH_MANAGER', 'finance:read')).toBe(false);

    const finRes = await handleRequest({
      method: 'GET',
      url: '/api/v1/finance/summary',
      headers: { Authorization: 'Bearer mock-token-dispatch' },
    });
    expect(finRes.status).toBe(403);
  });

  it('6. Company Admin is segregated from Finance while Company Owner has full tenant access', () => {
    expect(hasModulePermission('COMPANY_OWNER', 'finance:read')).toBe(true);
    expect(hasModulePermission('COMPANY_ADMIN', 'finance:read')).toBe(false);
    expect(canAccessPath('/finance', 'COMPANY_ADMIN')).toBe(false);
    expect(canAccessPath('/settings?tab=roles', 'COMPANY_ADMIN')).toBe(true);
    expect(canAccessPath('/platform-admin', 'COMPANY_OWNER')).toBe(false);
  });

  it('7. Station Operators are strictly isolated to their assigned work center across routes and scan APIs', async () => {
    const { handleRequest } = createMockApiHandler();

    expect(canAccessPath('/scan?station=WC-CUT-01', 'CUTTING_OPERATOR')).toBe(true);
    expect(canAccessPath('/scan?station=WC-EDG-01', 'CUTTING_OPERATOR')).toBe(false);

    const allowedScan = await handleRequest({
      method: 'POST',
      url: '/api/v1/scans',
      headers: { Authorization: 'Bearer mock-token-rashid' },
      body: { qr_token: 'QR-JC-2026-0101', station_code: 'WC-CUT-01', action: 'START' },
    });
    expect(allowedScan.status).toBe(200);

    const crossStationScan = await handleRequest({
      method: 'POST',
      url: '/api/v1/scans',
      headers: { Authorization: 'Bearer mock-token-rashid' },
      body: { qr_token: 'QR-JC-2026-0101', station_code: 'WC-EDG-01', action: 'START' },
    });
    expect(crossStationScan.status).toBe(403);
  });

  it('8. Warehouse Operator cannot approve stock adjustments; Warehouse Manager approves another user adjustment', async () => {
    const { handleRequest } = createMockApiHandler();

    const opApprove = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/adjustments/adj-1/approve',
      headers: { Authorization: 'Bearer mock-token-warehouseop' },
    });
    expect(opApprove.status).toBe(403);

    const mgrApprove = await handleRequest({
      method: 'POST',
      url: '/api/v1/inventory/adjustments/adj-1/approve',
      headers: { Authorization: 'Bearer mock-token-warehouse' },
    });
    expect(mgrApprove.status).toBe(200);
    expect((mgrApprove.body as { status: string }).status).toBe('APPROVED');
  });

  it('9. Accountant cannot approve payments or post journals; Finance Manager can approve independent entries', async () => {
    const { handleRequest } = createMockApiHandler();

    const accApprovePay = await handleRequest({
      method: 'POST',
      url: '/api/v1/finance/payments/pay-1/approve',
      headers: { Authorization: 'Bearer mock-token-accountant' },
    });
    expect(accApprovePay.status).toBe(403);

    const accPostJournal = await handleRequest({
      method: 'POST',
      url: '/api/v1/finance/journals/jrn-1/post',
      headers: { Authorization: 'Bearer mock-token-accountant' },
    });
    expect(accPostJournal.status).toBe(403);

    // Finance Manager approves Accountant's payment and posts Accountant's journal
    const finApprovePay = await handleRequest({
      method: 'POST',
      url: '/api/v1/finance/payments/pay-1/approve',
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(finApprovePay.status).toBe(200);

    const finPostJournal = await handleRequest({
      method: 'POST',
      url: '/api/v1/finance/journals/jrn-1/post',
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(finPostJournal.status).toBe(200);
  });

  it('10. Maker-Checker Segregation of Duties blocks self-approval across all 13 governed operations & API endpoints', async () => {
    expect(Object.keys(SEGREGATION_OF_DUTIES_RULES)).toHaveLength(13);

    // Direct centralized SoD evaluation
    const selfApprove = evaluateMakerChecker({
      operation: 'PURCHASE_ORDER_APPROVE',
      actorUserId: 'u-procurement',
      actorRole: 'PROCUREMENT_MANAGER',
      initiatorUserId: 'u-procurement',
    });
    expect(selfApprove.allowed).toBe(false);

    const peerApprove = evaluateMakerChecker({
      operation: 'PURCHASE_ORDER_APPROVE',
      actorUserId: 'u-finance',
      actorRole: 'FINANCE_MANAGER',
      initiatorUserId: 'u-procurement',
    });
    expect(peerApprove.allowed).toBe(true);

    // Backend API SoD enforcement: PO created by u-procurement cannot be approved by u-procurement
    const { handleRequest } = createMockApiHandler();
    const selfPoApprove = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/purchase-orders/po-2/approve',
      headers: { Authorization: 'Bearer mock-token-procurement' },
    });
    expect(selfPoApprove.status).toBe(403);
    expect((selfPoApprove.body as { code: string }).code).toBe('SOD_VIOLATION');

    // Finance Manager (independent checker) CAN approve po-2
    const peerPoApprove = await handleRequest({
      method: 'POST',
      url: '/api/v1/procurement/purchase-orders/po-2/approve',
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(peerPoApprove.status).toBe(200);

    // Finance Manager cannot self-approve pay-2 (created by u-finance)
    const selfPayApprove = await handleRequest({
      method: 'POST',
      url: '/api/v1/finance/payments/pay-2/approve',
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(selfPayApprove.status).toBe(403);
    expect((selfPayApprove.body as { code: string }).code).toBe('SOD_VIOLATION');

    // QC Inspector cannot release QC hold; Quality Manager (independent checker) can
    const inspectorRelease = await handleRequest({
      method: 'POST',
      url: '/api/v1/qc/inspections/qci-1/release',
      headers: { Authorization: 'Bearer mock-token-mohammed' },
    });
    expect(inspectorRelease.status).toBe(403);

    const qcMgrRelease = await handleRequest({
      method: 'POST',
      url: '/api/v1/qc/inspections/qci-1/release',
      headers: { Authorization: 'Bearer mock-token-qcmgr' },
    });
    expect(qcMgrRelease.status).toBe(200);
  });

  it('11. Multi-tenant isolation blocks spoofed X-Tenant-Id headers and cross-tenant record ID lookups', async () => {
    const { handleRequest } = createMockApiHandler();

    // Tenant 1 owner attempting to spoof Tenant 2 header
    const spoofedHeader = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders',
      headers: {
        Authorization: 'Bearer mock-token-owner',
        'X-Tenant-Id': 'tenant-horizon-002',
      },
    });
    expect(spoofedHeader.status).toBe(403);
    expect((spoofedHeader.body as { code: string }).code).toBe('CROSS_TENANT_DENIED');

    // Tenant 1 owner attempting to directly read Tenant 2 order by ID
    const crossTenantOrder = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders/ord-t2-1',
      headers: { Authorization: 'Bearer mock-token-owner' },
    });
    expect(crossTenantOrder.status).toBe(403);
    expect((crossTenantOrder.body as { code: string }).code).toBe('CROSS_TENANT_DENIED');

    // Tenant 2 owner only sees Tenant 2 orders
    const t2Orders = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders',
      headers: { Authorization: 'Bearer mock-token-tenant2owner' },
    });
    expect(t2Orders.status).toBe(200);
    const items = (t2Orders.body as { items: Array<{ id: string }> }).items;
    expect(items.map((i) => i.id)).toEqual(['ord-t2-1']);
  });

  it('12. External Customer and Supplier portal roles are strictly scoped to their own records', async () => {
    const { handleRequest } = createMockApiHandler();

    // Customer 1 (cust-1) can read own order ord-1, but NOT cust-2's order ord-2
    const ownOrder = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders/ord-1',
      headers: { Authorization: 'Bearer mock-token-customer1' },
    });
    expect(ownOrder.status).toBe(200);

    const otherCustomerOrder = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders/ord-2',
      headers: { Authorization: 'Bearer mock-token-customer1' },
    });
    expect(otherCustomerOrder.status).toBe(403);
    expect((otherCustomerOrder.body as { code: string }).code).toBe('RECORD_SCOPE_DENIED');

    // Customer 1 invoice list only returns cust-1 invoices
    const custInvoices = await handleRequest({
      method: 'GET',
      url: '/api/v1/finance/invoices',
      headers: { Authorization: 'Bearer mock-token-customer1' },
    });
    expect(custInvoices.status).toBe(200);
    expect((custInvoices.body as Array<{ customer_id: string }>).every((i) => i.customer_id === 'cust-1')).toBe(true);

    // Supplier 1 (sup-1) can read own PO po-1, but NOT sup-2's PO po-2
    const ownPo = await handleRequest({
      method: 'GET',
      url: '/api/v1/procurement/purchase-orders/po-1',
      headers: { Authorization: 'Bearer mock-token-supplier1' },
    });
    expect(ownPo.status).toBe(200);

    const otherSupplierPo = await handleRequest({
      method: 'GET',
      url: '/api/v1/procurement/purchase-orders/po-2',
      headers: { Authorization: 'Bearer mock-token-supplier1' },
    });
    expect(otherSupplierPo.status).toBe(403);
    expect((otherSupplierPo.body as { code: string }).code).toBe('RECORD_SCOPE_DENIED');
  });

  it('13. Subscription expiry blocks ERP module access and user quota enforcement caps tenant seat creation', async () => {
    const { handleRequest, state } = createMockApiHandler();

    // Evaluate centralized access formula when subscription is inactive
    const expiredAccess = evaluateEffectiveAccess({
      authenticated: true,
      tenantActive: true,
      userActive: true,
      subscriptionActive: false,
      featureEnabled: true,
      hasPermission: true,
      recordScopeAllowed: true,
    });
    expect(expiredAccess.allowed).toBe(false);
    expect(expiredAccess.failedCondition).toBe('SUBSCRIPTION_INACTIVE');

    // Expire tenant 2 subscription via Platform Finance Admin
    const expireRes = await handleRequest({
      method: 'PUT',
      url: '/api/v1/platform/subscriptions',
      headers: { Authorization: 'Bearer mock-token-pfinance' },
      body: { tenant_id: 'tenant-horizon-002', status: 'EXPIRED' },
    });
    expect(expireRes.status).toBe(200);

    const blockedAfterExpiry = await handleRequest({
      method: 'GET',
      url: '/api/v1/orders',
      headers: { Authorization: 'Bearer mock-token-tenant2owner' },
    });
    expect(blockedAfterExpiry.status).toBe(403);
    expect((blockedAfterExpiry.body as { code: string }).code).toBe('SUBSCRIPTION_INACTIVE');

    // User quota cap test on Tenant 1
    state.subscriptions['tenant-yasrah-001'].max_users = state.users.filter((u) => u.tenant_id === 'tenant-yasrah-001').length;
    const quotaRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/company/users',
      headers: { Authorization: 'Bearer mock-token-owner' },
      body: { username: 'overflowuser', role: 'VIEWER' },
    });
    expect(quotaRes.status).toBe(403);
    expect((quotaRes.body as { code: string }).code).toBe('USER_QUOTA_EXCEEDED');

    // Privilege escalation test: Tenant Owner cannot create a PLATFORM_SUPER_ADMIN user
    state.subscriptions['tenant-yasrah-001'].max_users = 200;
    const escalationRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/company/users',
      headers: { Authorization: 'Bearer mock-token-owner' },
      body: { username: 'rogueplatform', role: 'PLATFORM_SUPER_ADMIN' },
    });
    expect(escalationRes.status).toBe(403);
    expect((escalationRes.body as { code: string }).code).toBe('PRIVILEGE_ESCALATION_BLOCKED');
  });

  it('14. Disabling a feature module immediately removes it from navigation AND blocks backend API with 403 FEATURE_DISABLED', async () => {
    const { handleRequest } = createMockApiHandler();

    // Navigation check with FINANCE disabled
    const navWithoutFinance = collectNavIds('COMPANY_OWNER', { FINANCE: false });
    expect(navWithoutFinance).not.toContain('finance-vat');

    // Fail-closed check: empty/unavailable feature map hides feature-gated modules
    const failClosedCats = filterNavigationCategories(NAVIGATION_CATEGORIES, '', 'COMPANY_OWNER', {});
    expect(failClosedCats).toEqual([]);

    // Backend check: Platform Super Admin disables FINANCE for tenant-yasrah-001
    const disableRes = await handleRequest({
      method: 'PUT',
      url: '/api/v1/platform/features',
      headers: { Authorization: 'Bearer mock-token-superadmin' },
      body: { tenant_id: 'tenant-yasrah-001', feature_key: 'FINANCE', enabled: false },
    });
    expect(disableRes.status).toBe(200);

    const financeAfterDisable = await handleRequest({
      method: 'GET',
      url: '/api/v1/finance/summary',
      headers: { Authorization: 'Bearer mock-token-finance' },
    });
    expect(financeAfterDisable.status).toBe(403);
    expect((financeAfterDisable.body as { code: string }).code).toBe('FEATURE_DISABLED');
  });

  it('15. Runtime permission revocation takes immediate effect and denied access attempts are recorded in audit logs', async () => {
    const { handleRequest } = createMockApiHandler();

    // Before revocation: Sales Manager can read CRM leads
    const beforeRevoke = await handleRequest({
      method: 'GET',
      url: '/api/v1/crm/leads',
      headers: { Authorization: 'Bearer mock-token-sales' },
    });
    expect(beforeRevoke.status).toBe(200);

    // Company Owner revokes crm:manage from u-sales
    const revokeRes = await handleRequest({
      method: 'POST',
      url: '/api/v1/company/users/u-sales/revoke-permission',
      headers: { Authorization: 'Bearer mock-token-owner' },
      body: { permission: 'crm:manage' },
    });
    expect(revokeRes.status).toBe(200);

    // Immediately denied on next request
    const afterRevoke = await handleRequest({
      method: 'GET',
      url: '/api/v1/crm/leads',
      headers: { Authorization: 'Bearer mock-token-sales' },
    });
    expect(afterRevoke.status).toBe(403);

    // Granular permission checks across sensitive approval & close actions
    expect(hasGranularPermission('SALES_MANAGER', 'sales.quotation.discount.approve')).toBe(true);
    expect(hasGranularPermission('SALES_EXECUTIVE', 'sales.quotation.discount.approve')).toBe(false);
    expect(hasGranularPermission('FINANCE_MANAGER', 'accounting.period.close')).toBe(true);
    expect(hasGranularPermission('ACCOUNTANT', 'accounting.period.close')).toBe(false);
    expect(hasGranularPermission('QUALITY_MANAGER', 'quality.nonconformance.close')).toBe(true);
    expect(hasGranularPermission('QC_INSPECTOR', 'quality.nonconformance.close')).toBe(false);

    // Verify denied access attempt was captured in tenant audit logs
    const auditRes = await handleRequest({
      method: 'GET',
      url: '/api/v1/audit/logs',
      headers: { Authorization: 'Bearer mock-token-auditor' },
    });
    expect(auditRes.status).toBe(200);
    const items = (auditRes.body as { items: Array<{ outcome: string; path: string }> }).items;
    expect(items.some((entry) => entry.outcome === 'DENIED' && entry.path === '/api/v1/crm/leads')).toBe(true);
  });
});
