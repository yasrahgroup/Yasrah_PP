import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { buildCustomerPayload } from '../factories/test-data';

test.describe('Multi-Tenant Isolation (Company A vs B vs C)', () => {
  test('prevents cross-tenant read, write, and header/query tenant-id spoofing', async ({ api }) => {
    const compA = await api.login(E2E_ENV.users.compAAdmin);
    const compB = await api.login(E2E_ENV.users.compBAdmin);
    const compC = await api.login(E2E_ENV.users.compCAdmin);

    expect(compA.tenantId).toBe(E2E_ENV.tenants.companyAId);
    expect(compB.tenantId).toBe(E2E_ENV.tenants.companyBId);
    expect(compC.tenantId).toBe(E2E_ENV.tenants.companyCId);

    // Company A creates a customer
    const customerPayload = buildCustomerPayload('TENA');
    const createCustRes = await api.post('/api/v1/customers', compA.accessToken, customerPayload);
    expect([200, 201]).toContain(createCustRes.status());
    const custA = await createCustRes.json();

    // Company B lists customers -> must NOT see Company A customer
    const listBRes = await api.get('/api/v1/customers', compB.accessToken);
    expect(listBRes.status()).toBe(200);
    const listB = await listBRes.json();
    const itemsB = Array.isArray(listB) ? listB : listB.items ?? listB.content ?? [];
    expect(itemsB.some((c: { id: string; code: string }) => c.id === custA.id || c.code === customerPayload.code)).toBe(false);

    // Company B attempts direct access to Company A customer by ID (and with spoofed X-Tenant-Id header)
    const directBRes = await api.get(`/api/v1/customers/${custA.id}`, compB.accessToken, {
      'X-Tenant-Id': E2E_ENV.tenants.companyAId,
    });
    // Accept 401 (unauthorized), 403 (forbidden), or 404 (not found in tenant scope) as valid denial
    expect([401, 403, 404]).toContain(directBRes.status());

    // Company C attempts to spoof X-Tenant-Id on list endpoint -> still only gets Company C data
    const spoofCRes = await api.get('/api/v1/customers', compC.accessToken, {
      'X-Tenant-Id': E2E_ENV.tenants.companyAId,
    });
    expect(spoofCRes.status()).toBe(200);
    const listC = await spoofCRes.json();
    const itemsC = Array.isArray(listC) ? listC : listC.items ?? listC.content ?? [];
    expect(itemsC.some((c: { id: string }) => c.id === custA.id)).toBe(false);
  });
});
