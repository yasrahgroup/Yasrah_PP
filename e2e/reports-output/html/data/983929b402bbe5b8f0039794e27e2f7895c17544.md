# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: installation\installation.api.spec.ts >> Projects & Installation (API) >> lists projects and installation records for authorized roles
- Location: e2e\installation\installation.api.spec.ts:5:3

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
  4  | test.describe('Projects & Installation (API)', () => {
  5  |   test('lists projects and installation records for authorized roles', async ({ api }) => {
  6  |     const admin = await api.login(E2E_ENV.users.companyadmin);
  7  |     const projRes = await api.get('/api/v1/projects', admin.accessToken);
> 8  |     expect(projRes.status()).toBe(200);
     |                              ^ Error: expect(received).toBe(expected) // Object.is equality
  9  | 
  10 |     const instRes = await api.get('/api/v1/installations', admin.accessToken);
  11 |     expect([200, 404]).toContain(instRes.status());
  12 |   });
  13 | });
  14 | 
```