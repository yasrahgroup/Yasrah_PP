# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: procurement\procurement.api.spec.ts >> Procurement & Inventory Workflow (API) >> creates supplier, purchase order, submits, approves, and inspects inventory
- Location: e2e\procurement\procurement.api.spec.ts:6:3

# Error details

```
Error: expect(received).toContain(expected) // indexOf

Expected value: 403
Received array: [200, 201]
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | import { uniqueSuffix } from '../factories/test-data';
  4  | 
  5  | test.describe('Procurement & Inventory Workflow (API)', () => {
  6  |   test('creates supplier, purchase order, submits, approves, and inspects inventory', async ({ api }) => {
  7  |     const companyAdmin = await api.login(E2E_ENV.users.companyadmin);
  8  |     const code = uniqueSuffix('SUP');
  9  | 
  10 |     const supRes = await api.post('/api/v1/procurement/suppliers', companyAdmin.accessToken, {
  11 |       code,
  12 |       name: `Float Glass Supplier ${code}`,
  13 |       contact_name: 'Supplier Contact',
  14 |       email: `${code.toLowerCase()}@supplier.test`,
  15 |       phone: '+971500001111',
  16 |       lead_time_days: 7,
  17 |     });
> 18 |     expect([200, 201]).toContain(supRes.status());
     |                        ^ Error: expect(received).toContain(expected) // indexOf
  19 |     const supplier = await supRes.json();
  20 |     expect(supplier.id).toBeTruthy();
  21 | 
  22 |     const poRes = await api.post('/api/v1/procurement/purchase-orders', companyAdmin.accessToken, {
  23 |       supplier_id: supplier.id,
  24 |       notes: 'E2E PO for 6mm Clear Float',
  25 |       items: [
  26 |         {
  27 |           description: '6mm Clear Float Jumbo Sheet (3210x2250)',
  28 |           quantity: 10,
  29 |           unit_price: 450,
  30 |           unit: 'SHEET',
  31 |         },
  32 |       ],
  33 |     });
  34 |     expect([200, 201]).toContain(poRes.status());
  35 |     const po = await poRes.json();
  36 | 
  37 |     const submitPo = await api.post(`/api/v1/procurement/purchase-orders/${po.id}/submit`, companyAdmin.accessToken, {});
  38 |     expect(submitPo.status()).toBe(200);
  39 | 
  40 |     const approvePo = await api.post(`/api/v1/procurement/purchase-orders/${po.id}/approve`, companyAdmin.accessToken, {});
  41 |     expect(approvePo.status()).toBe(200);
  42 | 
  43 |     const stockRes = await api.get('/api/v1/raw-materials', companyAdmin.accessToken);
  44 |     expect(stockRes.status()).toBe(200);
  45 |   });
  46 | });
  47 | 
```