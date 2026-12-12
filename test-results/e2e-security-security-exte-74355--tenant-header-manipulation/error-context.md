# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e\security\security-extended.api.spec.ts >> Extended Security & Authorization (API) >> prevents horizontal privilege escalation via tenant header manipulation
- Location: e2e\security\security-extended.api.spec.ts:47:3

# Error details

```
Error: Expected login to succeed for compa_admin

expect(received).toBe(expected) // Object.is equality

Expected: 200
Received: 401
```

# Test source

```ts
  1  | import { APIRequestContext, expect } from '@playwright/test';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | export interface AuthSession {
  5  |   accessToken: string;
  6  |   refreshToken: string;
  7  |   username: string;
  8  |   role: string;
  9  |   tenantId: string | null;
  10 |   userId: string;
  11 | }
  12 | 
  13 | export class ApiHelper {
  14 |   constructor(private readonly request: APIRequestContext) {}
  15 | 
  16 |   async login(
  17 |     username: string,
  18 |     password: string = E2E_ENV.defaultPassword,
  19 |     deviceId = 'e2e-runner'
  20 |   ): Promise<AuthSession> {
  21 |     const res = await this.request.post(`${E2E_ENV.apiUrl}/api/v1/auth/login`, {
  22 |       data: { username, password, device_id: deviceId },
  23 |     });
> 24 |     expect(res.status(), `Expected login to succeed for ${username}`).toBe(200);
     |                                                                       ^ Error: Expected login to succeed for compa_admin
  25 |     const body = await res.json();
  26 |     const meRes = await this.request.get(`${E2E_ENV.apiUrl}/api/v1/auth/me`, {
  27 |       headers: { Authorization: `Bearer ${body.access_token}` },
  28 |     });
  29 |     expect(meRes.status()).toBe(200);
  30 |     const me = await meRes.json();
  31 |     return {
  32 |       accessToken: body.access_token,
  33 |       refreshToken: body.refresh_token,
  34 |       username: me.username,
  35 |       role: me.role,
  36 |       tenantId: me.tenant_id ?? null,
  37 |       userId: me.id,
  38 |     };
  39 |   }
  40 | 
  41 |   authHeaders(token: string, extra: Record<string, string> = {}): Record<string, string> {
  42 |     return {
  43 |       Authorization: `Bearer ${token}`,
  44 |       ...extra,
  45 |     };
  46 |   }
  47 | 
  48 |   async get(path: string, token: string, extraHeaders: Record<string, string> = {}) {
  49 |     return this.request.get(`${E2E_ENV.apiUrl}${path}`, {
  50 |       headers: this.authHeaders(token, extraHeaders),
  51 |     });
  52 |   }
  53 | 
  54 |   async post(path: string, token: string, data?: unknown, extraHeaders: Record<string, string> = {}) {
  55 |     return this.request.post(`${E2E_ENV.apiUrl}${path}`, {
  56 |       headers: this.authHeaders(token, extraHeaders),
  57 |       data,
  58 |     });
  59 |   }
  60 | 
  61 |   async put(path: string, token: string, data?: unknown, extraHeaders: Record<string, string> = {}) {
  62 |     return this.request.put(`${E2E_ENV.apiUrl}${path}`, {
  63 |       headers: this.authHeaders(token, extraHeaders),
  64 |       data,
  65 |     });
  66 |   }
  67 | 
  68 |   async patch(path: string, token: string, data?: unknown, extraHeaders: Record<string, string> = {}) {
  69 |     return this.request.patch(`${E2E_ENV.apiUrl}${path}`, {
  70 |       headers: this.authHeaders(token, extraHeaders),
  71 |       data,
  72 |     });
  73 |   }
  74 | 
  75 |   async delete(path: string, token: string, extraHeaders: Record<string, string> = {}) {
  76 |     return this.request.delete(`${E2E_ENV.apiUrl}${path}`, {
  77 |       headers: this.authHeaders(token, extraHeaders),
  78 |     });
  79 |   }
  80 | }
  81 | 
```