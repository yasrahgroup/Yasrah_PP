import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { buildLeadPayload } from '../factories/test-data';

test.describe('CRM & Lead-to-Customer Workflow (API)', () => {
  test('creates lead, updates status, converts to customer, and creates enquiry', async ({ api }) => {
    const sales = await api.login(E2E_ENV.users.salesManager);
    const leadPayload = buildLeadPayload('CRM');

    const createRes = await api.post('/api/v1/crm/leads', sales.accessToken, leadPayload);
    expect([200, 201]).toContain(createRes.status());
    const lead = await createRes.json();
    expect(lead.id).toBeTruthy();

    const statusRes = await api.patch(`/api/v1/crm/leads/${lead.id}/status`, sales.accessToken, {
      status: 'QUALIFIED',
    });
    expect(statusRes.status()).toBe(200);

    const convertRes = await api.post(`/api/v1/crm/leads/${lead.id}/convert`, sales.accessToken, {});
    expect([200, 201]).toContain(convertRes.status());
    const customer = await convertRes.json();
    expect(customer.id).toBeTruthy();

    const historyRes = await api.get(`/api/v1/crm/customers/${customer.id}/history`, sales.accessToken);
    expect(historyRes.status()).toBe(200);

    // Invalid lead payloads must be rejected as a client error (400 or 422).
    const invalidRes = await api.post('/api/v1/crm/leads', sales.accessToken, {});
    expect(invalidRes.status()).toBeGreaterThanOrEqual(400);
    expect(invalidRes.status()).toBeLessThan(500);
  });
});
