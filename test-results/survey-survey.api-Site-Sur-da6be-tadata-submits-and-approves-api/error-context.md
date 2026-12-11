# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: survey\survey.api.spec.ts >> Site Survey Workflow (API) >> creates survey, captures openings, attaches photo metadata, submits, and approves
- Location: e2e\survey\survey.api.spec.ts:6:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 201
Received: 403
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | import { buildCustomerPayload } from '../factories/test-data';
  4  | 
  5  | test.describe('Site Survey Workflow (API)', () => {
  6  |   test('creates survey, captures openings, attaches photo metadata, submits, and approves', async ({ api }) => {
  7  |     const sales = await api.login(E2E_ENV.users.salesManager);
  8  |     const owner = await api.login(E2E_ENV.users.owner);
  9  | 
  10 |     const custRes = await api.post('/api/v1/customers', sales.accessToken, buildCustomerPayload('SURV'));
  11 |     expect([200, 201]).toContain(custRes.status());
  12 |     const customer = await custRes.json();
  13 | 
  14 |     const createSurveyRes = await api.post('/api/v1/surveys', sales.accessToken, {
  15 |       customer_id: customer.id,
  16 |       site_name: 'Marina Tower Curtain Wall',
  17 |       site_address: 'Dubai Marina Plot 42',
  18 |       assigned_to: E2E_ENV.users.salesExec,
  19 |       notes: 'E2E site survey',
  20 |     });
> 21 |     expect(createSurveyRes.status()).toBe(201);
     |                                      ^ Error: expect(received).toBe(expected) // Object.is equality
  22 |     const survey = await createSurveyRes.json();
  23 | 
  24 |     const openingRes = await api.post(`/api/v1/surveys/${survey.id}/openings`, sales.accessToken, {
  25 |       opening_code: 'OP-101',
  26 |       floor_location: 'Level 12 East',
  27 |       width: 1450,
  28 |       height: 2600,
  29 |       unit: 'MM',
  30 |       thickness_mm: 12,
  31 |       glass_type: 'TEMPERED_DGU',
  32 |       glass_spec: '6mm Clear + 12mm Air + 6mm Low-E',
  33 |       quantity: 4,
  34 |     });
  35 |     expect(openingRes.status()).toBe(201);
  36 | 
  37 |     const attachRes = await api.post(`/api/v1/surveys/${survey.id}/attachments`, sales.accessToken, {
  38 |       title: 'Elevation Photo',
  39 |       file_type: 'image/jpeg',
  40 |       file_url: 'https://e2e.local/photos/elevation-101.jpg',
  41 |     });
  42 |     expect(attachRes.status()).toBe(201);
  43 | 
  44 |     const submitRes = await api.post(`/api/v1/surveys/${survey.id}/submit`, sales.accessToken, {});
  45 |     expect(submitRes.status()).toBe(200);
  46 | 
  47 |     const approveRes = await api.post(`/api/v1/surveys/${survey.id}/approve`, owner.accessToken, {});
  48 |     expect(approveRes.status()).toBe(200);
  49 |   });
  50 | });
  51 | 
```