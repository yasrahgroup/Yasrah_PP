# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: mes\mes.api.spec.ts >> MES Work Centers & Operations (API) >> lists seeded work centers and validates operation constraints
- Location: e2e\mes\mes.api.spec.ts:5:3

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
  4  | test.describe('MES Work Centers & Operations (API)', () => {
  5  |   test('lists seeded work centers and validates operation constraints', async ({ api }) => {
  6  |     const prodMgr = await api.login(E2E_ENV.users.companyadmin);
  7  |     const wcRes = await api.get('/api/v1/work-centers', prodMgr.accessToken);
> 8  |     expect(wcRes.status()).toBe(200);
     |                            ^ Error: expect(received).toBe(expected) // Object.is equality
  9  |     const wcs = await wcRes.json();
  10 |     const list = Array.isArray(wcs) ? wcs : wcs.items ?? [];
  11 |     expect(list.length).toBeGreaterThanOrEqual(6);
  12 |   });
  13 | });
  14 | 
```