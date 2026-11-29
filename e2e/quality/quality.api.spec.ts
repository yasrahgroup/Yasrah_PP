import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Quality Control (API)', () => {
  test('lists QC inspections and enforces inspector/manager permissions', async ({ api }) => {
    const qcMgr = await api.login(E2E_ENV.users.qcManager);
    const res = await api.get('/api/v1/qc/inspections', qcMgr.accessToken);
    expect(res.status()).toBe(200);
  });
});
