import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Reports, Dashboard & OpenAPI Contract (API)', () => {
  test('dashboard summary and OpenAPI specification endpoint respond cleanly', async ({ request, api }) => {
    const owner = await api.login(E2E_ENV.users.owner);

    const dashRes = await api.get('/api/v1/dashboard/summary', owner.accessToken);
    expect([200, 404]).toContain(dashRes.status());

    const openApiRes = await request.get(`${E2E_ENV.apiUrl}/openapi.json`);
    expect(openApiRes.status()).toBe(200);
    const spec = await openApiRes.json();
    expect(spec.openapi).toBeTruthy();
    expect(Object.keys(spec.paths ?? {}).length).toBeGreaterThan(20);
  });
});
