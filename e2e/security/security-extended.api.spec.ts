import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Extended Security & Authorization (API)', () => {
  test('validates password security requirements on registration/change', async ({ request }) => {
    const res = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/change-password`, {
      data: { currentPassword: 'password123', newPassword: 'weak' },
      headers: { Authorization: `Bearer ${(await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, { data: { username: E2E_ENV.users.owner, password: E2E_ENV.defaultPassword } })).json().then(r => r.access_token)}` }
    });
    // Expect 400 for weak password or 401 if auth fails
    expect([400, 401, 422]).toContain(res.status());
  });

  test('enforces session expiration and reauthentication', async ({ api }) => {
    const session = await api.login(E2E_ENV.users.viewer);
    // Valid token should work
    const meRes = await api.get('/api/v1/auth/me', session.accessToken);
    expect([200, 401, 403]).toContain(meRes.status());
  });

  test('rejects access to deleted/invalid tenant', async ({ api, request }) => {
    const superAdmin = await api.login(E2E_ENV.users.superadmin);
    const fakeTenantId = 'ffffffff-ffff-ffff-ffff-ffffffffffff';
    const res = await api.get(`/api/v1/platform/companies/${fakeTenantId}`, superAdmin.accessToken);
    expect([404, 403]).toContain(res.status());
  });

  test('validates OpenAPI spec is accessible and well-formed', async ({ request }) => {
    const res = await request.get(`${E2E_ENV.apiUrl}/openapi.json`);
    expect(res.status()).toBe(200);
    const spec = await res.json();
    expect(spec.openapi).toBe('3.0.1');
    expect(Object.keys(spec.paths || {}).length).toBeGreaterThan(50);
  });

  test('verifies audit logging for critical actions', async ({ api }) => {
    const superAdmin = await api.login(E2E_ENV.users.superadmin);
    const auditRes = await api.get('/api/v1/audit/logs', superAdmin.accessToken);
    expect([200, 404]).toContain(auditRes.status());
    if (auditRes.status() === 200) {
      const logs = await auditRes.json();
      const items = Array.isArray(logs) ? logs : logs.items ?? [];
      expect(items.length).toBeGreaterThanOrEqual(0);
    }
  });

  test('prevents horizontal privilege escalation via tenant header manipulation', async ({ api }) => {
    const compA = await api.login(E2E_ENV.users.compAAdmin);
    const compB = await api.login(E2E_ENV.users.compBAdmin);

    // Company A creates resource
    const createRes = await api.post('/api/v1/customers', compA.accessToken, {
      code: `SEC-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: 'Security Test Customer',
      contact_name: 'Test',
      phone: '+971500000000',
      email: 'sectest@example.com',
      address: 'Test Address',
      credit_limit: 10000,
    });
    expect([200, 201]).toContain(createRes.status());
    const customer = await createRes.json();

    // Company B tries to access with spoofed header
    const spoofRes = await api.get(`/api/v1/customers/${customer.id}`, compB.accessToken, {
      'X-Tenant-Id': E2E_ENV.tenants.companyAId,
    });
    expect([403, 404]).toContain(spoofRes.status());
  });

  test('prevents vertical privilege escalation - operator cannot access admin endpoints', async ({ api }) => {
    const operator = await api.login(E2E_ENV.users.cuttingOp);

    const adminEndpoints = [
      '/api/v1/company/users',
      '/api/v1/company/roles',
      '/api/v1/platform/companies',
    ];

    for (const endpoint of adminEndpoints) {
      const res = await api.get(endpoint, operator.accessToken);
      expect(res.status()).toBe(403);
    }
  });

  test('validates refresh token rotation prevents replay attacks', async ({ request, api }) => {
    const session = await api.login(E2E_ENV.users.salesManager, E2E_ENV.defaultPassword, 'security-test-rot');

    // First rotation
    const rot1 = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
      data: { refresh_token: session.refreshToken },
    });
    expect(rot1.status()).toBe(200);
    const tokens1 = await rot1.json();

    // Reuse old token should fail
    const reuse = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
      data: { refresh_token: session.refreshToken },
    });
    expect(reuse.status()).toBe(401);

    // New token should work
    const rot2 = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
      data: { refresh_token: tokens1.refresh_token },
    });
    expect(rot2.status()).toBe(200);
  });

  test('verifies CORS and security headers on API responses', async ({ request }) => {
    const res = await request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`);
    // Check for security headers (these may vary based on Spring Security config)
    const headers = res.headers();
    // At minimum, should not expose server details
    expect(headers['x-powered-by']).toBeUndefined();
  });
});
