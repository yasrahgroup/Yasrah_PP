# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: estimation\estimation.api.spec.ts >> Estimation & Glass Calculation Oracle (API) >> validates area m2, sq ft, minimum chargeable area, and rate card endpoints
- Location: e2e\estimation\estimation.api.spec.ts:7:3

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
  3  | import { calculateExpectedGlassArea } from '../helpers/assertions';
  4  | import { buildCustomerPayload } from '../factories/test-data';
  5  | 
  6  | test.describe('Estimation & Glass Calculation Oracle (API)', () => {
  7  |   test('validates area m2, sq ft, minimum chargeable area, and rate card endpoints', async ({ api }) => {
  8  |     const estimator = await api.login(E2E_ENV.users.estimator);
  9  | 
  10 |     const rateCardsRes = await api.get('/api/v1/estimations/rate-cards', estimator.accessToken);
> 11 |     expect(rateCardsRes.status()).toBe(200);
     |                                   ^ Error: expect(received).toBe(expected) // Object.is equality
  12 | 
  13 |     const taxRes = await api.get('/api/v1/estimations/tax-configs', estimator.accessToken);
  14 |     expect(taxRes.status()).toBe(200);
  15 | 
  16 |     // Independent oracle verification
  17 |     const smallPane = calculateExpectedGlassArea({
  18 |       widthMm: 300,
  19 |       heightMm: 400,
  20 |       qty: 5,
  21 |       minChargeableM2: 0.25,
  22 |     });
  23 |     expect(smallPane.actualAreaM2).toBe(0.6);
  24 |     expect(smallPane.chargeableAreaM2).toBe(1.25);
  25 |     expect(smallPane.chargeableAreaSqFt).toBeCloseTo(13.4549, 3);
  26 | 
  27 |     const standardPane = calculateExpectedGlassArea({
  28 |       widthMm: 1200,
  29 |       heightMm: 2400,
  30 |       qty: 4,
  31 |       minChargeableM2: 0.25,
  32 |     });
  33 |     expect(standardPane.actualAreaM2).toBe(11.52);
  34 |     expect(standardPane.chargeableAreaM2).toBe(11.52);
  35 | 
  36 |     const custRes = await api.post('/api/v1/customers', estimator.accessToken, buildCustomerPayload('EST'));
  37 |     expect([200, 201]).toContain(custRes.status());
  38 |   });
  39 | });
  40 | 
```