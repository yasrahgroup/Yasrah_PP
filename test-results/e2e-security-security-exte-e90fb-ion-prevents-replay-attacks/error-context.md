# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e\security\security-extended.api.spec.ts >> Extended Security & Authorization (API) >> validates refresh token rotation prevents replay attacks
- Location: e2e\security\security-extended.api.spec.ts:86:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 401
```

# Test source

```ts
  1   | import { test, expect } from '../fixtures/auth.fixture';
  2   | import { E2E_ENV } from '../config/env';
  3   | 
  4   | test.describe('Extended Security & Authorization (API)', () => {
  5   |   test('validates password security requirements on registration/change', async ({ request }) => {
  6   |     const res = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/change-password`, {
  7   |       data: { currentPassword: 'password123', newPassword: 'weak' },
  8   |       headers: { Authorization: `Bearer ${(await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, { data: { username: E2E_ENV.users.owner, password: E2E_ENV.defaultPassword } })).json().then(r => r.access_token)}` }
  9   |     });
  10  |     // Expect 400 for weak password or 401 if auth fails
  11  |     expect([400, 401, 422]).toContain(res.status());
  12  |   });
  13  | 
  14  |   test('enforces session expiration and reauthentication', async ({ api }) => {
  15  |     const session = await api.login(E2E_ENV.users.viewer);
  16  |     // Valid token should work
  17  |     const meRes = await api.get('/api/v1/auth/me', session.accessToken);
  18  |     expect([200, 401, 403]).toContain(meRes.status());
  19  |   });
  20  | 
  21  |   test('rejects access to deleted/invalid tenant', async ({ api, request }) => {
  22  |     const superAdmin = await api.login(E2E_ENV.users.superadmin);
  23  |     const fakeTenantId = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
  24  |     const res = await api.get(`/api/v1/platform/companies/${fakeTenantId}`, superAdmin.accessToken);
  25  |     expect([404, 403]).toContain(res.status());
  26  |   });
  27  | 
  28  |   test('validates OpenAPI spec is accessible and well-formed', async ({ request }) => {
  29  |     const res = await request.get(`${E2E_ENV.apiUrl}/openapi.json`);
  30  |     expect(res.status()).toBe(200);
  31  |     const spec = await res.json();
  32  |     expect(spec.openapi).toBe('3.0.1');
  33  |     expect(Object.keys(spec.paths || {}).length).toBeGreaterThan(50);
  34  |   });
  35  | 
  36  |   test('verifies audit logging for critical actions', async ({ api }) => {
  37  |     const superAdmin = await api.login(E2E_ENV.users.superadmin);
  38  |     const auditRes = await api.get('/api/v1/audit/logs', superAdmin.accessToken);
  39  |     expect([200, 404]).toContain(auditRes.status());
  40  |     if (auditRes.status() === 200) {
  41  |       const logs = await auditRes.json();
  42  |       const items = Array.isArray(logs) ? logs : logs.items ?? [];
  43  |       expect(items.length).toBeGreaterThanOrEqual(0);
  44  |     }
  45  |   });
  46  | 
  47  |   test('prevents horizontal privilege escalation via tenant header manipulation', async ({ api }) => {
  48  |     const compA = await api.login(E2E_ENV.users.compAAdmin);
  49  |     const compB = await api.login(E2E_ENV.users.compBAdmin);
  50  | 
  51  |     // Company A creates resource
  52  |     const createRes = await api.post('/api/v1/customers', compA.accessToken, {
  53  |       code: `SEC-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  54  |       name: 'Security Test Customer',
  55  |       contact_name: 'Test',
  56  |       phone: '+971500000000',
  57  |       email: 'sectest@example.com',
  58  |       address: 'Test Address',
  59  |       credit_limit: 10000,
  60  |     });
  61  |     expect([200, 201]).toContain(createRes.status());
  62  |     const customer = await createRes.json();
  63  | 
  64  |     // Company B tries to access with spoofed header
  65  |     const spoofRes = await api.get(`/api/v1/customers/${customer.id}`, compB.accessToken, {
  66  |       'X-Tenant-Id': E2E_ENV.tenants.companyAId,
  67  |     });
  68  |     expect([403, 404]).toContain(spoofRes.status());
  69  |   });
  70  | 
  71  |   test('prevents vertical privilege escalation - operator cannot access admin endpoints', async ({ api }) => {
  72  |     const operator = await api.login(E2E_ENV.users.cuttingOp);
  73  | 
  74  |     const adminEndpoints = [
  75  |       '/api/v1/company/users',
  76  |       '/api/v1/company/roles',
  77  |       '/api/v1/platform/companies',
  78  |     ];
  79  | 
  80  |     for (const endpoint of adminEndpoints) {
  81  |       const res = await api.get(endpoint, operator.accessToken);
  82  |       expect(res.status()).toBe(403);
  83  |     }
  84  |   });
  85  | 
  86  |   test('validates refresh token rotation prevents replay attacks', async ({ request, api }) => {
  87  |     const session = await api.login(E2E_ENV.users.salesManager, E2E_ENV.defaultPassword, 'security-test-rot');
  88  | 
  89  |     // First rotation
  90  |     const rot1 = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
  91  |       data: { refresh_token: session.refreshToken },
  92  |     });
> 93  |     expect(rot1.status()).toBe(200);
      |                           ^ Error: expect(received).toBe(expected) // Object.is equality
  94  |     const tokens1 = await rot1.json();
  95  | 
  96  |     // Reuse old token should fail
  97  |     const reuse = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
  98  |       data: { refresh_token: session.refreshToken },
  99  |     });
  100 |     expect(reuse.status()).toBe(401);
  101 | 
  102 |     // New token should work
  103 |     const rot2 = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
  104 |       data: { refresh_token: tokens1.refresh_token },
  105 |     });
  106 |     expect(rot2.status()).toBe(200);
  107 |   });
  108 | 
  109 |   test('verifies CORS and security headers on API responses', async ({ request }) => {
  110 |     const res = await request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`);
  111 |     // Check for security headers (these may vary based on Spring Security config)
  112 |     const headers = res.headers();
  113 |     // At minimum, should not expose server details
  114 |     expect(headers['x-powered-by']).toBeUndefined();
  115 |   });
  116 | });
  117 | 
```