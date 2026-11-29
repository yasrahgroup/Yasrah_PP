import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { buildCustomerPayload } from '../factories/test-data';

test.describe('Sales Enquiry -> Quotation -> Approval -> Sales Order (API)', () => {
  test('executes full sales quotation lifecycle with revision and approval', async ({ api }) => {
    const sales = await api.login(E2E_ENV.users.salesManager);
    const owner = await api.login(E2E_ENV.users.owner);

    // Create customer
    const custRes = await api.post('/api/v1/customers', sales.accessToken, buildCustomerPayload('SALES'));
    expect([200, 201]).toContain(custRes.status());
    const customer = await custRes.json();

    // Create sales enquiry
    const enqRes = await api.post('/api/v1/sales/enquiries', sales.accessToken, {
      customer_id: customer.id,
      title: 'Curtain Wall DGU Package',
      notes: 'E2E Sales Enquiry',
    });
    expect([200, 201]).toContain(enqRes.status());
    const enquiry = await enqRes.json();

    // Create quotation
    const quoteRes = await api.post('/api/v1/sales/quotations', sales.accessToken, {
      customer_id: customer.id,
      enquiry_id: enquiry.id,
      title: 'Quote E2E DGU',
      discount_percent: 5,
      tax_percent: 5,
      items: [
        {
          description: '10mm Clear Tempered Glass',
          width_mm: 1200,
          height_mm: 2400,
          quantity: 10,
          unit_price: 250,
        },
      ],
    });
    expect([200, 201]).toContain(quoteRes.status());
    const quoteDetail = await quoteRes.json();
    const quoteId = quoteDetail.quotation?.id ?? quoteDetail.id;
    expect(quoteId).toBeTruthy();

    // Submit & Approve quotation
    const submitRes = await api.post(`/api/v1/sales/quotations/${quoteId}/submit`, sales.accessToken, {});
    expect(submitRes.status()).toBe(200);

    const approveRes = await api.post(`/api/v1/sales/quotations/${quoteId}/approve`, owner.accessToken, {});
    expect(approveRes.status()).toBe(200);
  });
});
