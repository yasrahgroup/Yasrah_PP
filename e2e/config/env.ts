/**
 * Centralized E2E environment configuration with strict production-safety guards.
 */
export const E2E_ENV = {
  apiUrl: process.env.E2E_API_URL || 'http://127.0.0.1:8001',
  webUrl: process.env.E2E_WEB_URL || 'http://127.0.0.1:5173',
  defaultPassword: process.env.E2E_PASSWORD || 'password123',
  tenants: {
    defaultId: '00000000-0000-0000-0000-000000000001',
    companyAId: '00000000-0000-0000-0000-0000000000a1',
    companyBId: '00000000-0000-0000-0000-0000000000b2',
    companyCId: '00000000-0000-0000-0000-0000000000c3',
    suspendedId: '00000000-0000-0000-0000-0000000000d4',
  },
  users: {
    superadmin: 'superadmin',
    platformadmin: 'platformadmin',
    support: 'support',
    platformsupport: 'platformsupport',
    platformfinance: 'platformfinance',
    platformops: 'platformops',
    platformauditor: 'platformauditor',
    owner: 'owner',
    companyadmin: 'companyadmin',
    productionManager: 'ahmed',
    salesManager: 'sales',
    salesExec: 'salesexec',
    estimator: 'estimator',
    procurement: 'procurement',
    warehouse: 'warehouse',
    cuttingOp: 'rashid',
    grindingOp: 'joseph',
    temperingOp: 'arun',
    assemblyOp: 'imran',
    qcOp: 'mohammed',
    qcManager: 'qcmgr',
    packingOp: 'suresh',
    dispatchManager: 'dispatch',
    financeManager: 'finance',
    accountant: 'accountant',
    auditor: 'auditor',
    viewer: 'viewer',
    disabled: 'disabled_user',
    compAAdmin: 'compa_admin',
    compASales: 'compa_sales',
    compBAdmin: 'compb_admin',
    compBSales: 'compb_sales',
    compCAdmin: 'compc_admin',
    suspendedAdmin: 'suspended_admin',
  },
} as const;

export function assertIsolatedTestEnvironment(): void {
  const blockedHosts = ['yasrah-glass.com', 'neon.tech'];
  for (const host of blockedHosts) {
    if (E2E_ENV.apiUrl.includes(host) || E2E_ENV.webUrl.includes(host)) {
      throw new Error(`SAFETY ABORT: E2E tests must never target production host (${host}).`);
    }
  }
}

assertIsolatedTestEnvironment();
