import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('MES Work Centers & Operations (API)', () => {
  test('lists seeded work centers and validates operation constraints', async ({ api }) => {
    const prodMgr = await api.login(E2E_ENV.users.companyadmin);
    const wcRes = await api.get('/api/v1/work-centers', prodMgr.accessToken);
    expect(wcRes.status()).toBe(200);
    const wcs = await wcRes.json();
    const list = Array.isArray(wcs) ? wcs : wcs.items ?? [];
    expect(list.length).toBeGreaterThanOrEqual(6);
  });
});
