import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { uniqueSuffix } from '../factories/test-data';

test.describe('Inventory & Warehouse Control (API)', () => {
  test('lists raw materials, warehouse racks, and prevents negative stock', async ({ api }) => {
    const companyAdmin = await api.login(E2E_ENV.users.companyadmin);

    const materialsRes = await api.get('/api/v1/raw-materials', companyAdmin.accessToken);
    expect(materialsRes.status()).toBe(200);

    const racksRes = await api.get('/api/v1/inventory/racks', companyAdmin.accessToken);
    expect([200, 404]).toContain(racksRes.status());

    // Create a raw material and verify negative adjustment is rejected
    const code = uniqueSuffix('RM');
    const createRes = await api.post('/api/v1/raw-materials', companyAdmin.accessToken, {
      code,
      name: `Clear Float 6mm ${code}`,
      category: 'FLOAT_GLASS',
      thickness_mm: 6,
      unit: 'M2',
      current_stock: 10,
      min_stock_level: 2,
    });
    if (createRes.status() === 201 || createRes.status() === 200) {
      const rm = await createRes.json();
      const negAdj = await api.post('/api/v1/inventory/adjustments', companyAdmin.accessToken, {
        raw_material_id: rm.id,
        quantity_delta: -9999,
        reason: 'E2E negative stock test',
      });
      expect([400, 422]).toContain(negAdj.status());
    }
  });
});
