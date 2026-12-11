# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: production\production.api.spec.ts >> Production, MES, QR Tracking & Packing (API) >> creates production order, inspects job card, QR token, and audit events
- Location: e2e\production\production.api.spec.ts:6:3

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
  3  | import { buildCustomerPayload } from '../factories/test-data';
  4  | 
  5  | test.describe('Production, MES, QR Tracking & Packing (API)', () => {
  6  |   test('creates production order, inspects job card, QR token, and audit events', async ({ api }) => {
  7  |     const companyAdmin = await api.login(E2E_ENV.users.companyadmin);
  8  | 
  9  |     const custRes = await api.post('/api/v1/customers', companyAdmin.accessToken, buildCustomerPayload('PROD'));
  10 |     expect([200, 201]).toContain(custRes.status());
  11 |     const customer = await custRes.json();
  12 | 
  13 |     // List products to get DGU product id
  14 |     const prodRes = await api.get('/api/v1/products', companyAdmin.accessToken);
> 15 |     expect(prodRes.status()).toBe(200);
     |                              ^ Error: expect(received).toBe(expected) // Object.is equality
  16 |     const products = await prodRes.json();
  17 |     const dgu = (Array.isArray(products) ? products : products.items ?? []).find((p: { code: string }) => p.code === 'DGU');
  18 |     expect(dgu, 'Seeded DGU product must exist').toBeTruthy();
  19 | 
  20 |     // Create Production Order
  21 |     const orderRes = await api.post('/api/v1/orders', companyAdmin.accessToken, {
  22 |       customer_id: customer.id,
  23 |       product_id: dgu.id,
  24 |       glass_spec: '6mm Clear / 12mm Air / 6mm Low-E',
  25 |       width_mm: 1200,
  26 |       height_mm: 1800,
  27 |       quantity: 5,
  28 |       delivery_date: '2026-12-31',
  29 |     });
  30 |     expect([200, 201]).toContain(orderRes.status());
  31 |     const order = await orderRes.json();
  32 |     expect(order.id).toBeTruthy();
  33 | 
  34 |     // List Job Cards
  35 |     const jcListRes = await api.get('/api/v1/job-cards', companyAdmin.accessToken);
  36 |     expect(jcListRes.status()).toBe(200);
  37 |     const jobCards = await jcListRes.json();
  38 |     const jc = (Array.isArray(jobCards) ? jobCards : []).find(
  39 |       (j: { production_order_id?: string; productionOrderId?: string }) =>
  40 |         j.production_order_id === order.id || j.productionOrderId === order.id
  41 |     );
  42 | 
  43 |     if (jc) {
  44 |       const qrRes = await api.get(`/api/v1/job-cards/${jc.id}/qr`, companyAdmin.accessToken);
  45 |       expect(qrRes.status()).toBe(200);
  46 |       const qr = await qrRes.json();
  47 |       const token = qr.qr_token ?? qr.qrToken;
  48 |       expect(token).toBeTruthy();
  49 | 
  50 |       const lookupRes = await api.get(`/api/v1/scans/lookup/${token}`, companyAdmin.accessToken);
  51 |       expect(lookupRes.status()).toBe(200);
  52 | 
  53 |       // Invalid QR token must be rejected
  54 |       const badQrRes = await api.get('/api/v1/scans/lookup/INVALID_QR_TOKEN_E2E', companyAdmin.accessToken);
  55 |       expect([400, 404]).toContain(badQrRes.status());
  56 |     }
  57 |   });
  58 | });
  59 | 
```