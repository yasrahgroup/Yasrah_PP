import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Projects & Installation (API)', () => {
  test('lists projects and installation records for authorized roles', async ({ api }) => {
    const admin = await api.login(E2E_ENV.users.companyadmin);
    const projRes = await api.get('/api/v1/projects', admin.accessToken);
    expect(projRes.status()).toBe(200);

    const instRes = await api.get('/api/v1/installations', admin.accessToken);
    expect([200, 404]).toContain(instRes.status());
  });
});
