# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: rbac\rbac.api.spec.ts >> RBAC Permission Matrix & Privilege Escalation (API) >> enforces endpoint-level RBAC across company personas
- Location: e2e\rbac\rbac.api.spec.ts:13:3

# Error details

```
Error: finance should be allowed GET /api/v1/finance/invoices

expect(received).toBeLessThan(expected)

Expected: < 400
Received:   403
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | interface RoleEndpointCheck {
  5  |   roleUser: string;
  6  |   method: 'GET' | 'POST';
  7  |   path: string;
  8  |   expectedAllowed: boolean;
  9  |   body?: unknown;
  10 | }
  11 | 
  12 | test.describe('RBAC Permission Matrix & Privilege Escalation (API)', () => {
  13 |   test('enforces endpoint-level RBAC across company personas', async ({ api }) => {
  14 |     const checks: RoleEndpointCheck[] = [
  15 |       // Finance endpoints
  16 |       { roleUser: E2E_ENV.users.financeManager, method: 'GET', path: '/api/v1/finance/invoices', expectedAllowed: true },
  17 |       { roleUser: E2E_ENV.users.cuttingOp, method: 'GET', path: '/api/v1/finance/invoices', expectedAllowed: false },
  18 |       { roleUser: E2E_ENV.users.viewer, method: 'GET', path: '/api/v1/finance/invoices', expectedAllowed: false },
  19 | 
  20 |       // Procurement endpoints
  21 |       { roleUser: E2E_ENV.users.procurement, method: 'GET', path: '/api/v1/procurement/requisitions', expectedAllowed: true },
  22 |       { roleUser: E2E_ENV.users.cuttingOp, method: 'GET', path: '/api/v1/procurement/requisitions', expectedAllowed: false },
  23 | 
  24 |       // Quality Control endpoints
  25 |       { roleUser: E2E_ENV.users.qcManager, method: 'GET', path: '/api/v1/qc/inspections', expectedAllowed: true },
  26 |       { roleUser: E2E_ENV.users.salesExec, method: 'GET', path: '/api/v1/qc/inspections', expectedAllowed: false },
  27 | 
  28 |       // CRM / Sales endpoints
  29 |       { roleUser: E2E_ENV.users.salesManager, method: 'GET', path: '/api/v1/crm/leads', expectedAllowed: true },
  30 |       { roleUser: E2E_ENV.users.packingOp, method: 'GET', path: '/api/v1/crm/leads', expectedAllowed: false },
  31 | 
  32 |       // Company Admin / IAM endpoints
  33 |       { roleUser: E2E_ENV.users.companyadmin, method: 'GET', path: '/api/v1/company/users', expectedAllowed: true },
  34 |       { roleUser: E2E_ENV.users.viewer, method: 'GET', path: '/api/v1/company/users', expectedAllowed: false },
  35 |       { roleUser: E2E_ENV.users.auditor, method: 'GET', path: '/api/v1/audit/logs', expectedAllowed: true },
  36 |     ];
  37 | 
  38 |     const tokenCache = new Map<string, string>();
  39 |     for (const c of checks) {
  40 |       let token = tokenCache.get(c.roleUser);
  41 |       if (!token) {
  42 |         token = (await api.login(c.roleUser)).accessToken;
  43 |         tokenCache.set(c.roleUser, token);
  44 |       }
  45 | 
  46 |       const res = c.method === 'GET' ? await api.get(c.path, token) : await api.post(c.path, token, c.body ?? {});
  47 |       if (c.expectedAllowed) {
> 48 |         expect(res.status(), `${c.roleUser} should be allowed ${c.method} ${c.path}`).toBeLessThan(400);
     |                                                                                       ^ Error: finance should be allowed GET /api/v1/finance/invoices
  49 |       } else {
  50 |         expect(res.status(), `${c.roleUser} should be denied ${c.method} ${c.path}`).toBe(403);
  51 |       }
  52 |     }
  53 |   });
  54 | });
  55 | 
```