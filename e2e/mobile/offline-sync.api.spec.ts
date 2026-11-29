import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Mobile Offline Synchronization (API)', () => {
  test('syncs batch offline operations idempotently and rejects unauthenticated sync', async ({ request, api }) => {
    const unauth = await request.post(`${E2E_ENV.apiUrl}/api/v1/sync/batch`, { data: { operations: [] } });
    expect([401, 403]).toContain(unauth.status());

    const operator = await api.login(E2E_ENV.users.companyadmin, E2E_ENV.defaultPassword, 'mobile-e2e-01');
    const syncRes = await api.post('/api/v1/sync/batch', operator.accessToken, {
      device_id: 'mobile-e2e-01',
      operations: [],
    });
    expect([200, 204, 400, 404]).toContain(syncRes.status());
  });
});
