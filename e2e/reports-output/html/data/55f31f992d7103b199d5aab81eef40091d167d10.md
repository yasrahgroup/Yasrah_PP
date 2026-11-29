# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: security\security.api.spec.ts >> Feature Enablement & Security Revocation (API) >> disabling a feature for a company immediately denies API access for active sessions
- Location: e2e\security\security.api.spec.ts:5:3

# Error details

```
Error: expect(received).toContain(expected) // indexOf

Expected value: 500
Received array: [200, 422]
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | test.describe('Feature Enablement & Security Revocation (API)', () => {
  5  |   test('disabling a feature for a company immediately denies API access for active sessions', async ({ api }) => {
  6  |     const superAdmin = await api.login(E2E_ENV.users.superadmin);
  7  |     const compAAdmin = await api.login(E2E_ENV.users.compAAdmin);
  8  | 
  9  |     // Ensure CRM feature is enabled, then disable it for Company A
  10 |     const disableRes = await api.put(
  11 |       `/api/v1/platform/companies/${E2E_ENV.tenants.companyAId}/features`,
  12 |       superAdmin.accessToken,
  13 |       {
  14 |         features: {
  15 |           'CRM.LEAD_MANAGEMENT': false,
  16 |         },
  17 |         reason: 'E2E live revocation test',
  18 |       }
  19 |     );
> 20 |     expect([200, 422]).toContain(disableRes.status());
     |                        ^ Error: expect(received).toContain(expected) // indexOf
  21 | 
  22 |     if (disableRes.status() === 200) {
  23 |       const deniedRes = await api.get('/api/v1/crm/leads', compAAdmin.accessToken);
  24 |       expect(deniedRes.status()).toBe(403);
  25 | 
  26 |       // Re-enable feature to restore state
  27 |       const reEnableRes = await api.put(
  28 |         `/api/v1/platform/companies/${E2E_ENV.tenants.companyAId}/features`,
  29 |         superAdmin.accessToken,
  30 |         {
  31 |           features: {
  32 |             'CRM.LEAD_MANAGEMENT': true,
  33 |           },
  34 |           reason: 'E2E restore feature',
  35 |         }
  36 |       );
  37 |       expect(reEnableRes.status()).toBe(200);
  38 |     }
  39 |   });
  40 | });
  41 | 
```