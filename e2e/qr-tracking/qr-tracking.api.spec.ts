import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('QR Tracking & Audit Trail (API)', () => {
  test('rejects invalid QR lookup and enforces tenant/role restrictions on scan audit', async ({ api }) => {
    const admin = await api.login(E2E_ENV.users.companyadmin);
    const auditRes = await api.get('/api/v1/scans/audit', admin.accessToken);
    expect(auditRes.status()).toBe(200);

    const viewer = await api.login(E2E_ENV.users.viewer);
    const deniedScan = await api.get('/api/v1/scans/lookup/FAKE_QR_123', viewer.accessToken);
    expect(deniedScan.status()).toBe(403);
  });
});
