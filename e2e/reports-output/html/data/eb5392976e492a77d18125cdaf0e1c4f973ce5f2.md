# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tenancy\tenancy.api.spec.ts >> Multi-Tenant Isolation (Company A vs B vs C) >> prevents cross-tenant read, write, and header/query tenant-id spoofing
- Location: e2e\tenancy\tenancy.api.spec.ts:6:3

# Error details

```
Error: expect(received).toContain(expected) // indexOf

Expected value: 401
Received array: [403, 404]
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | import { buildCustomerPayload } from '../factories/test-data';
  4  | 
  5  | test.describe('Multi-Tenant Isolation (Company A vs B vs C)', () => {
  6  |   test('prevents cross-tenant read, write, and header/query tenant-id spoofing', async ({ api }) => {
  7  |     const compA = await api.login(E2E_ENV.users.compAAdmin);
  8  |     const compB = await api.login(E2E_ENV.users.compBAdmin);
  9  |     const compC = await api.login(E2E_ENV.users.compCAdmin);
  10 | 
  11 |     expect(compA.tenantId).toBe(E2E_ENV.tenants.companyAId);
  12 |     expect(compB.tenantId).toBe(E2E_ENV.tenants.companyBId);
  13 |     expect(compC.tenantId).toBe(E2E_ENV.tenants.companyCId);
  14 | 
  15 |     // Company A creates a customer
  16 |     const customerPayload = buildCustomerPayload('TENA');
  17 |     const createCustRes = await api.post('/api/v1/customers', compA.accessToken, customerPayload);
  18 |     expect([200, 201]).toContain(createCustRes.status());
  19 |     const custA = await createCustRes.json();
  20 | 
  21 |     // Company B lists customers -> must NOT see Company A customer
  22 |     const listBRes = await api.get('/api/v1/customers', compB.accessToken);
  23 |     expect(listBRes.status()).toBe(200);
  24 |     const listB = await listBRes.json();
  25 |     const itemsB = Array.isArray(listB) ? listB : listB.items ?? listB.content ?? [];
  26 |     expect(itemsB.some((c: { id: string; code: string }) => c.id === custA.id || c.code === customerPayload.code)).toBe(false);
  27 | 
  28 |     // Company B attempts direct access to Company A customer by ID (and with spoofed X-Tenant-Id header)
  29 |     const directBRes = await api.get(`/api/v1/customers/${custA.id}`, compB.accessToken, {
  30 |       'X-Tenant-Id': E2E_ENV.tenants.companyAId,
  31 |     });
> 32 |     expect([403, 404]).toContain(directBRes.status());
     |                        ^ Error: expect(received).toContain(expected) // indexOf
  33 | 
  34 |     // Company C attempts to spoof X-Tenant-Id on list endpoint -> still only gets Company C data
  35 |     const spoofCRes = await api.get('/api/v1/customers', compC.accessToken, {
  36 |       'X-Tenant-Id': E2E_ENV.tenants.companyAId,
  37 |     });
  38 |     expect(spoofCRes.status()).toBe(200);
  39 |     const listC = await spoofCRes.json();
  40 |     const itemsC = Array.isArray(listC) ? listC : listC.items ?? listC.content ?? [];
  41 |     expect(itemsC.some((c: { id: string }) => c.id === custA.id)).toBe(false);
  42 |   });
  43 | });
  44 | 
```