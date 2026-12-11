# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: finance\finance.api.spec.ts >> Finance & Double-Entry Accounting (API) >> creates invoice, records payment, and verifies balanced general ledger entries
- Location: e2e\finance\finance.api.spec.ts:7:3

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
  3  | import { buildCustomerPayload } from '../factories/test-data';
  4  | import { assertJournalEntryBalances } from '../helpers/assertions';
  5  | 
  6  | test.describe('Finance & Double-Entry Accounting (API)', () => {
  7  |   test('creates invoice, records payment, and verifies balanced general ledger entries', async ({ api }) => {
  8  |     const companyAdmin = await api.login(E2E_ENV.users.companyadmin);
  9  | 
  10 |     const custRes = await api.post('/api/v1/customers', companyAdmin.accessToken, buildCustomerPayload('FIN'));
  11 |     expect([200, 201]).toContain(custRes.status());
  12 |     const customer = await custRes.json();
  13 | 
  14 |     const invRes = await api.post('/api/v1/finance/invoices', companyAdmin.accessToken, {
  15 |       customer_id: customer.id,
  16 |       due_days: 30,
  17 |       notes: 'E2E Glass Supply Invoice',
  18 |       items: [
  19 |         {
  20 |           description: 'Tempered DGU Supply',
  21 |           quantity: 10,
  22 |           unit_price: 500,
  23 |           tax_rate: 5,
  24 |         },
  25 |       ],
  26 |     });
> 27 |     expect([200, 201]).toContain(invRes.status());
     |                        ^ Error: expect(received).toContain(expected) // indexOf
  28 |     const invoice = await invRes.json();
  29 |     const invoiceId = invoice.id;
  30 |     expect(invoiceId).toBeTruthy();
  31 | 
  32 |     // Issue invoice
  33 |     const issueRes = await api.patch(`/api/v1/finance/invoices/${invoiceId}/status`, companyAdmin.accessToken, {
  34 |       status: 'ISSUED',
  35 |     });
  36 |     expect(issueRes.status()).toBe(200);
  37 | 
  38 |     // Record partial payment
  39 |     const payRes = await api.post(`/api/v1/finance/invoices/${invoiceId}/payments`, companyAdmin.accessToken, {
  40 |       amount: 2500,
  41 |       payment_method: 'BANK_TRANSFER',
  42 |       reference_no: 'E2E-PAY-001',
  43 |     });
  44 |     expect([200, 201]).toContain(payRes.status());
  45 | 
  46 |     // Verify GL / Journal entries balance (sum(debit) === sum(credit))
  47 |     const journalsRes = await api.get('/api/v1/finance/journals', companyAdmin.accessToken);
  48 |     if (journalsRes.status() === 200) {
  49 |       const journals = await journalsRes.json();
  50 |       const list = Array.isArray(journals) ? journals : journals.items ?? [];
  51 |       for (const j of list) {
  52 |         if (Array.isArray(j.lines) && j.lines.length > 0) {
  53 |           assertJournalEntryBalances(j.lines);
  54 |         }
  55 |       }
  56 |     }
  57 |   });
  58 | });
  59 | 
```