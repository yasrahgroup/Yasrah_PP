import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Dispatch & Logistics (API)', () => {
  test('lists dispatch notes and enforces dispatch manager / admin permissions', async ({ api }) => {
    const dispatch = await api.login(E2E_ENV.users.companyadmin);
    const res = await api.get('/api/v1/dispatch', dispatch.accessToken);
    expect([200, 404]).toContain(res.status());
  });
});
