# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: authentication\auth.api.spec.ts >> Authentication & Session Security (API) >> refresh token rotation invalidates previous refresh token and reuse revokes active session
- Location: e2e\authentication\auth.api.spec.ts:39:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 401
Received: 200
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | test.describe('Authentication & Session Security (API)', () => {
  5  |   test('successful login returns access and refresh tokens and /me profile', async ({ api }) => {
  6  |     const session = await api.login(E2E_ENV.users.owner);
  7  |     expect(session.accessToken).toBeTruthy();
  8  |     expect(session.refreshToken).toBeTruthy();
  9  |     expect(session.role).toBe('COMPANY_OWNER');
  10 |     expect(session.tenantId).toBe(E2E_ENV.tenants.defaultId);
  11 |   });
  12 | 
  13 |   test('rejects invalid password and unknown user with 401', async ({ request }) => {
  14 |     const badPass = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
  15 |       data: { username: E2E_ENV.users.owner, password: 'WrongPassword!999' },
  16 |     });
  17 |     expect(badPass.status()).toBe(401);
  18 | 
  19 |     const unknownUser = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
  20 |       data: { username: 'non_existent_user_xyz', password: E2E_ENV.defaultPassword },
  21 |     });
  22 |     expect(unknownUser.status()).toBe(401);
  23 |   });
  24 | 
  25 |   test('rejects disabled user account login', async ({ request }) => {
  26 |     const res = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
  27 |       data: { username: E2E_ENV.users.disabled, password: E2E_ENV.defaultPassword },
  28 |     });
  29 |     expect([401, 403]).toContain(res.status());
  30 |   });
  31 | 
  32 |   test('rejects login for suspended tenant', async ({ request }) => {
  33 |     const res = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
  34 |       data: { username: E2E_ENV.users.suspendedAdmin, password: E2E_ENV.defaultPassword },
  35 |     });
  36 |     expect([401, 403]).toContain(res.status());
  37 |   });
  38 | 
  39 |   test('refresh token rotation invalidates previous refresh token and reuse revokes active session', async ({
  40 |     request,
  41 |     api,
  42 |   }) => {
  43 |     const session = await api.login(E2E_ENV.users.salesManager, E2E_ENV.defaultPassword, 'e2e-rot');
  44 | 
  45 |     const rotateRes = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
  46 |       data: { refresh_token: session.refreshToken },
  47 |     });
  48 |     expect(rotateRes.status()).toBe(200);
  49 |     const rotated = await rotateRes.json();
  50 |     expect(rotated.refresh_token).toBeTruthy();
  51 |     expect(rotated.refresh_token).not.toBe(session.refreshToken);
  52 | 
  53 |     // Reuse of old refresh token must fail and revoke active tokens
  54 |     const reuseRes = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
  55 |       data: { refresh_token: session.refreshToken },
  56 |     });
  57 |     expect(reuseRes.status()).toBe(401);
  58 | 
  59 |     // Rotated token should now also be revoked because reuse was detected
  60 |     const afterReuseRes = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
  61 |       data: { refresh_token: rotated.refresh_token },
  62 |     });
> 63 |     expect(afterReuseRes.status()).toBe(401);
     |                                    ^ Error: expect(received).toBe(expected) // Object.is equality
  64 |   });
  65 | 
  66 |   test('logout revokes refresh token and unauthenticated API calls are rejected', async ({ request, api }) => {
  67 |     const unauth = await request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`);
  68 |     expect([401, 403]).toContain(unauth.status());
  69 | 
  70 |     const session = await api.login(E2E_ENV.users.estimator);
  71 |     const logoutRes = await api.post('/api/v1/auth/logout', session.accessToken, {
  72 |       refresh_token: session.refreshToken,
  73 |     });
  74 |     expect(logoutRes.status()).toBe(200);
  75 | 
  76 |     const refreshAfterLogout = await request.post(`${E2E_ENV.apiUrl}/api/v1/auth/refresh`, {
  77 |       data: { refresh_token: session.refreshToken },
  78 |     });
  79 |     expect(refreshAfterLogout.status()).toBe(401);
  80 |   });
  81 | 
  82 |   test('rejects tampered/invalid JWT access token', async ({ request }) => {
  83 |     const res = await request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`, {
  84 |       headers: { Authorization: 'Bearer invalid.jwt.token' },
  85 |     });
  86 |     expect([401, 403]).toContain(res.status());
  87 |   });
  88 | });
  89 | 
```