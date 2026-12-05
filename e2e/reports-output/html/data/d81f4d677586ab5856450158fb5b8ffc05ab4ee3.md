# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: qr-tracking\qr-tracking.api.spec.ts >> QR Tracking & Audit Trail (API) >> rejects invalid QR lookup and enforces tenant/role restrictions on scan audit
- Location: e2e\qr-tracking\qr-tracking.api.spec.ts:5:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 403
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | test.describe('QR Tracking & Audit Trail (API)', () => {
  5  |   test('rejects invalid QR lookup and enforces tenant/role restrictions on scan audit', async ({ api }) => {
  6  |     const admin = await api.login(E2E_ENV.users.companyadmin);
  7  |     const auditRes = await api.get('/api/v1/scans/audit', admin.accessToken);
> 8  |     expect(auditRes.status()).toBe(200);
     |                               ^ Error: expect(received).toBe(expected) // Object.is equality
  9  | 
  10 |     const viewer = await api.login(E2E_ENV.users.viewer);
  11 |     const deniedScan = await api.get('/api/v1/scans/lookup/FAKE_QR_123', viewer.accessToken);
  12 |     expect(deniedScan.status()).toBe(403);
  13 |   });
  14 | });
  15 | 
```