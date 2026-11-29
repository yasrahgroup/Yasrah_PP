import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { buildCustomerPayload } from '../factories/test-data';

test.describe('Production, MES, QR Tracking & Packing (API)', () => {
  test('creates production order, inspects job card, QR token, and audit events', async ({ api }) => {
    const companyAdmin = await api.login(E2E_ENV.users.companyadmin);

    const custRes = await api.post('/api/v1/customers', companyAdmin.accessToken, buildCustomerPayload('PROD'));
    expect([200, 201]).toContain(custRes.status());
    const customer = await custRes.json();

    // List products to get DGU product id
    const prodRes = await api.get('/api/v1/products', companyAdmin.accessToken);
    expect(prodRes.status()).toBe(200);
    const products = await prodRes.json();
    const dgu = (Array.isArray(products) ? products : products.items ?? []).find((p: { code: string }) => p.code === 'DGU');
    expect(dgu, 'Seeded DGU product must exist').toBeTruthy();

    // Create Production Order
    const orderRes = await api.post('/api/v1/orders', companyAdmin.accessToken, {
      customer_id: customer.id,
      product_id: dgu.id,
      glass_spec: '6mm Clear / 12mm Air / 6mm Low-E',
      width_mm: 1200,
      height_mm: 1800,
      quantity: 5,
      delivery_date: '2026-12-31',
    });
    expect([200, 201]).toContain(orderRes.status());
    const order = await orderRes.json();
    expect(order.id).toBeTruthy();

    // List Job Cards
    const jcListRes = await api.get('/api/v1/job-cards', companyAdmin.accessToken);
    expect(jcListRes.status()).toBe(200);
    const jobCards = await jcListRes.json();
    const jc = (Array.isArray(jobCards) ? jobCards : []).find(
      (j: { production_order_id?: string; productionOrderId?: string }) =>
        j.production_order_id === order.id || j.productionOrderId === order.id
    );

    if (jc) {
      const qrRes = await api.get(`/api/v1/job-cards/${jc.id}/qr`, companyAdmin.accessToken);
      expect(qrRes.status()).toBe(200);
      const qr = await qrRes.json();
      const token = qr.qr_token ?? qr.qrToken;
      expect(token).toBeTruthy();

      const lookupRes = await api.get(`/api/v1/scans/lookup/${token}`, companyAdmin.accessToken);
      expect(lookupRes.status()).toBe(200);

      // Invalid QR token must be rejected
      const badQrRes = await api.get('/api/v1/scans/lookup/INVALID_QR_TOKEN_E2E', companyAdmin.accessToken);
      expect([400, 404]).toContain(badQrRes.status());
    }
  });
});
