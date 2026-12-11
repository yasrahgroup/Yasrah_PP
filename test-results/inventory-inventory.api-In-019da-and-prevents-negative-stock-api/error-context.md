# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: inventory\inventory.api.spec.ts >> Inventory & Warehouse Control (API) >> lists raw materials, warehouse racks, and prevents negative stock
- Location: e2e\inventory\inventory.api.spec.ts:6:3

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
  3  | import { uniqueSuffix } from '../factories/test-data';
  4  | 
  5  | test.describe('Inventory & Warehouse Control (API)', () => {
  6  |   test('lists raw materials, warehouse racks, and prevents negative stock', async ({ api }) => {
  7  |     const companyAdmin = await api.login(E2E_ENV.users.companyadmin);
  8  | 
  9  |     const materialsRes = await api.get('/api/v1/raw-materials', companyAdmin.accessToken);
> 10 |     expect(materialsRes.status()).toBe(200);
     |                                   ^ Error: expect(received).toBe(expected) // Object.is equality
  11 | 
  12 |     const racksRes = await api.get('/api/v1/inventory/racks', companyAdmin.accessToken);
  13 |     expect([200, 404]).toContain(racksRes.status());
  14 | 
  15 |     // Create a raw material and verify negative adjustment is rejected
  16 |     const code = uniqueSuffix('RM');
  17 |     const createRes = await api.post('/api/v1/raw-materials', companyAdmin.accessToken, {
  18 |       code,
  19 |       name: `Clear Float 6mm ${code}`,
  20 |       category: 'FLOAT_GLASS',
  21 |       thickness_mm: 6,
  22 |       unit: 'M2',
  23 |       current_stock: 10,
  24 |       min_stock_level: 2,
  25 |     });
  26 |     if (createRes.status() === 201 || createRes.status() === 200) {
  27 |       const rm = await createRes.json();
  28 |       const negAdj = await api.post('/api/v1/inventory/adjustments', companyAdmin.accessToken, {
  29 |         raw_material_id: rm.id,
  30 |         quantity_delta: -9999,
  31 |         reason: 'E2E negative stock test',
  32 |       });
  33 |       expect([400, 422]).toContain(negAdj.status());
  34 |     }
  35 |   });
  36 | });
  37 | 
```