import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

interface RoleEndpointCheck {
  roleUser: string;
  method: 'GET' | 'POST';
  path: string;
  expectedAllowed: boolean;
  body?: unknown;
}

test.describe('RBAC Permission Matrix & Privilege Escalation (API)', () => {
  test('enforces endpoint-level RBAC across company personas', async ({ api }) => {
    const checks: RoleEndpointCheck[] = [
      // Finance endpoints
      { roleUser: E2E_ENV.users.financeManager, method: 'GET', path: '/api/v1/finance/invoices', expectedAllowed: true },
      { roleUser: E2E_ENV.users.cuttingOp, method: 'GET', path: '/api/v1/finance/invoices', expectedAllowed: false },
      { roleUser: E2E_ENV.users.viewer, method: 'GET', path: '/api/v1/finance/invoices', expectedAllowed: false },

      // Procurement endpoints
      { roleUser: E2E_ENV.users.procurement, method: 'GET', path: '/api/v1/procurement/requisitions', expectedAllowed: true },
      { roleUser: E2E_ENV.users.cuttingOp, method: 'GET', path: '/api/v1/procurement/requisitions', expectedAllowed: false },

      // Quality Control endpoints
      { roleUser: E2E_ENV.users.qcManager, method: 'GET', path: '/api/v1/qc/inspections', expectedAllowed: true },
      { roleUser: E2E_ENV.users.salesExec, method: 'GET', path: '/api/v1/qc/inspections', expectedAllowed: false },

      // CRM / Sales endpoints
      { roleUser: E2E_ENV.users.salesManager, method: 'GET', path: '/api/v1/crm/leads', expectedAllowed: true },
      { roleUser: E2E_ENV.users.packingOp, method: 'GET', path: '/api/v1/crm/leads', expectedAllowed: false },

      // Company Admin / IAM endpoints
      { roleUser: E2E_ENV.users.companyadmin, method: 'GET', path: '/api/v1/company/users', expectedAllowed: true },
      { roleUser: E2E_ENV.users.viewer, method: 'GET', path: '/api/v1/company/users', expectedAllowed: false },
      { roleUser: E2E_ENV.users.auditor, method: 'GET', path: '/api/v1/audit/logs', expectedAllowed: true },
    ];

    const tokenCache = new Map<string, string>();
    for (const c of checks) {
      let token = tokenCache.get(c.roleUser);
      if (!token) {
        token = (await api.login(c.roleUser)).accessToken;
        tokenCache.set(c.roleUser, token);
      }

      const res = c.method === 'GET' ? await api.get(c.path, token) : await api.post(c.path, token, c.body ?? {});
      if (c.expectedAllowed) {
        expect(res.status(), `${c.roleUser} should be allowed ${c.method} ${c.path}`).toBeLessThan(400);
      } else {
        expect(res.status(), `${c.roleUser} should be denied ${c.method} ${c.path}`).toBe(403);
      }
    }
  });
});
