# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: quality\quality.api.spec.ts >> Quality Control (API) >> lists QC inspections and enforces inspector/manager permissions
- Location: e2e\quality\quality.api.spec.ts:5:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 500
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | test.describe('Quality Control (API)', () => {
  5  |   test('lists QC inspections and enforces inspector/manager permissions', async ({ api }) => {
  6  |     const qcMgr = await api.login(E2E_ENV.users.qcManager);
  7  |     const res = await api.get('/api/v1/qc/inspections', qcMgr.accessToken);
> 8  |     expect(res.status()).toBe(200);
     |                          ^ Error: expect(received).toBe(expected) // Object.is equality
  9  |   });
  10 | });
  11 | 
```