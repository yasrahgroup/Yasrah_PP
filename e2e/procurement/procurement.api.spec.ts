import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { uniqueSuffix } from '../factories/test-data';

test.describe('Procurement & Inventory Workflow (API)', () => {
  test('creates supplier, purchase order, submits, approves, and inspects inventory', async ({ api }) => {
    const companyAdmin = await api.login(E2E_ENV.users.companyadmin);
    const approver = await api.login(E2E_ENV.users.procurement);
    const code = uniqueSuffix('SUP');

    const supRes = await api.post('/api/v1/procurement/suppliers', companyAdmin.accessToken, {
      code,
      name: `Float Glass Supplier ${code}`,
      contact_name: 'Supplier Contact',
      email: `${code.toLowerCase()}@supplier.test`,
      phone: '+971500001111',
      lead_time_days: 7,
    });
    expect([200, 201]).toContain(supRes.status());
    const supplier = await supRes.json();
    expect(supplier.id).toBeTruthy();

    const poRes = await api.post('/api/v1/procurement/purchase-orders', companyAdmin.accessToken, {
      supplier_id: supplier.id,
      notes: 'E2E PO for 6mm Clear Float',
      items: [
        {
          description: '6mm Clear Float Jumbo Sheet (3210x2250)',
          quantity: 10,
          unit_price: 450,
          unit: 'SHEET',
        },
      ],
    });
    expect([200, 201]).toContain(poRes.status());
    const po = await poRes.json();

    const submitPo = await api.post(`/api/v1/procurement/purchase-orders/${po.id}/submit`, companyAdmin.accessToken, {});
    expect(submitPo.status()).toBe(200);

    // Maker-checker: the PO creator cannot approve their own PO — a different authorized user must approve
    const selfApprove = await api.post(`/api/v1/procurement/purchase-orders/${po.id}/approve`, companyAdmin.accessToken, {});
    expect(selfApprove.status()).toBe(422);

    const approvePo = await api.post(`/api/v1/procurement/purchase-orders/${po.id}/approve`, approver.accessToken, {});
    expect(approvePo.status()).toBe(200);

    const stockRes = await api.get('/api/v1/raw-materials', companyAdmin.accessToken);
    expect(stockRes.status()).toBe(200);
  });
});
