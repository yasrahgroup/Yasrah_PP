import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { buildCustomerPayload } from '../factories/test-data';

test.describe('Site Survey Workflow (API)', () => {
  test('creates survey, captures openings, attaches photo metadata, submits, and approves', async ({ api }) => {
    const sales = await api.login(E2E_ENV.users.salesManager);
    const owner = await api.login(E2E_ENV.users.owner);

    const custRes = await api.post('/api/v1/customers', sales.accessToken, buildCustomerPayload('SURV'));
    expect([200, 201]).toContain(custRes.status());
    const customer = await custRes.json();

    const createSurveyRes = await api.post('/api/v1/surveys', sales.accessToken, {
      customer_id: customer.id,
      site_name: 'Marina Tower Curtain Wall',
      site_address: 'Dubai Marina Plot 42',
      assigned_to: E2E_ENV.users.salesExec,
      notes: 'E2E site survey',
    });
    expect(createSurveyRes.status()).toBe(201);
    const survey = await createSurveyRes.json();

    const openingRes = await api.post(`/api/v1/surveys/${survey.id}/openings`, sales.accessToken, {
      opening_code: 'OP-101',
      floor_location: 'Level 12 East',
      width: 1450,
      height: 2600,
      unit: 'MM',
      thickness_mm: 12,
      glass_type: 'TEMPERED_DGU',
      glass_spec: '6mm Clear + 12mm Air + 6mm Low-E',
      quantity: 4,
    });
    expect(openingRes.status()).toBe(201);

    const attachRes = await api.post(`/api/v1/surveys/${survey.id}/attachments`, sales.accessToken, {
      title: 'Elevation Photo',
      file_type: 'image/jpeg',
      file_url: 'https://e2e.local/photos/elevation-101.jpg',
    });
    expect(attachRes.status()).toBe(201);

    const submitRes = await api.post(`/api/v1/surveys/${survey.id}/submit`, sales.accessToken, {});
    expect(submitRes.status()).toBe(200);

    const approveRes = await api.post(`/api/v1/surveys/${survey.id}/approve`, owner.accessToken, {});
    expect(approveRes.status()).toBe(200);
  });
});
