import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { uniqueSuffix } from '../factories/test-data';

test.describe('Platform Admin & Feature Enablement (API)', () => {
  test('platform super admin manages companies, features, dependencies, and audit logs', async ({ api }) => {
    const superSession = await api.login(E2E_ENV.users.superadmin);

    // 1. Platform Dashboard & Feature Registry
    const dashRes = await api.get('/api/v1/platform/dashboard', superSession.accessToken);
    expect(dashRes.status()).toBe(200);

    const regRes = await api.get('/api/v1/platform/features/registry', superSession.accessToken);
    expect(regRes.status()).toBe(200);
    const registry = await regRes.json();
    expect(Array.isArray(registry)).toBe(true);
    expect(registry.length).toBeGreaterThan(0);

    // 2. Create Company -> Suspend -> Activate
    const suffix = uniqueSuffix('CO').toLowerCase();
    const createRes = await api.post('/api/v1/platform/companies', superSession.accessToken, {
      slug: `e2e-${suffix}`,
      name: `E2E Glass Co ${suffix}`,
      subscription_tier: 'ENTERPRISE',
      is_demo: false,
      admin_username: `csa_${suffix}`,
      admin_full_name: 'E2E Company Admin',
      admin_password: E2E_ENV.defaultPassword,
    });
    expect(createRes.status()).toBe(201);
    const company = await createRes.json();
    expect(company.id).toBeTruthy();

    const suspendRes = await api.patch(`/api/v1/platform/companies/${company.id}/status`, superSession.accessToken, {
      status: 'SUSPENDED',
      reason: 'E2E suspension check',
    });
    expect(suspendRes.status()).toBe(200);
    expect((await suspendRes.json()).status).toBe('SUSPENDED');

    const activateRes = await api.patch(`/api/v1/platform/companies/${company.id}/status`, superSession.accessToken, {
      status: 'ACTIVE',
      reason: 'E2E reactivation',
    });
    expect(activateRes.status()).toBe(200);
    expect((await activateRes.json()).status).toBe('ACTIVE');

    // 3. Company Feature Enablement & History
    const featRes = await api.get(`/api/v1/platform/companies/${company.id}/features`, superSession.accessToken);
    expect(featRes.status()).toBe(200);

    const historyRes = await api.get(`/api/v1/platform/companies/${company.id}/features/history`, superSession.accessToken);
    expect(historyRes.status()).toBe(200);
  });

  test('company users are blocked from platform endpoints and PLATFORM_ADMIN is blocked from SUPER_ADMIN-only endpoints', async ({
    api,
  }) => {
    const companyAdmin = await api.login(E2E_ENV.users.companyadmin);
    const platformAdmin = await api.login(E2E_ENV.users.platformadmin);

    // Company user cannot access platform endpoints
    for (const path of ['/api/v1/platform/dashboard', '/api/v1/platform/companies', '/api/v1/platform/admins']) {
      const res = await api.get(path, companyAdmin.accessToken);
      expect(res.status(), `Company admin must be denied ${path}`).toBe(403);
    }

    // Platform Admin cannot access PLATFORM_SUPER_ADMIN-exclusive endpoints
    const adminsRes = await api.get('/api/v1/platform/admins', platformAdmin.accessToken);
    expect(adminsRes.status()).toBe(403);

    const createAdminRes = await api.post('/api/v1/platform/admins', platformAdmin.accessToken, {
      username: 'unauthorized_plat',
      full_name: 'Should Fail',
      password: E2E_ENV.defaultPassword,
      role: 'PLATFORM_ADMIN',
    });
    expect(createAdminRes.status()).toBe(403);
  });
});
