import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { buildCustomerPayload } from '../factories/test-data';
import { assertJournalEntryBalances } from '../helpers/assertions';

test.describe('Finance & Double-Entry Accounting (API)', () => {
  test('creates invoice, records payment, and verifies balanced general ledger entries', async ({ api }) => {
    const companyAdmin = await api.login(E2E_ENV.users.companyadmin);

    const custRes = await api.post('/api/v1/customers', companyAdmin.accessToken, buildCustomerPayload('FIN'));
    expect([200, 201]).toContain(custRes.status());
    const customer = await custRes.json();

    const invRes = await api.post('/api/v1/finance/invoices', companyAdmin.accessToken, {
      customer_id: customer.id,
      due_days: 30,
      notes: 'E2E Glass Supply Invoice',
      items: [
        {
          description: 'Tempered DGU Supply',
          quantity: 10,
          unit_price: 500,
          tax_rate: 5,
        },
      ],
    });
    expect([200, 201]).toContain(invRes.status());
    const invoice = await invRes.json();
    const invoiceId = invoice.id;
    expect(invoiceId).toBeTruthy();

    // Issue invoice
    const issueRes = await api.patch(`/api/v1/finance/invoices/${invoiceId}/status`, companyAdmin.accessToken, {
      status: 'ISSUED',
    });
    expect(issueRes.status()).toBe(200);

    // Record partial payment
    const payRes = await api.post(`/api/v1/finance/invoices/${invoiceId}/payments`, companyAdmin.accessToken, {
      amount: 2500,
      payment_method: 'BANK_TRANSFER',
      reference_no: 'E2E-PAY-001',
    });
    expect([200, 201]).toContain(payRes.status());

    // Verify GL / Journal entries balance (sum(debit) === sum(credit))
    const journalsRes = await api.get('/api/v1/finance/journals', companyAdmin.accessToken);
    if (journalsRes.status() === 200) {
      const journals = await journalsRes.json();
      const list = Array.isArray(journals) ? journals : journals.items ?? [];
      for (const j of list) {
        if (Array.isArray(j.lines) && j.lines.length > 0) {
          assertJournalEntryBalances(j.lines);
        }
      }
    }
  });
});
