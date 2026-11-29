import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';
import { calculateExpectedGlassArea } from '../helpers/assertions';
import { buildCustomerPayload } from '../factories/test-data';

test.describe('Estimation & Glass Calculation Oracle (API)', () => {
  test('validates area m2, sq ft, minimum chargeable area, and rate card endpoints', async ({ api }) => {
    const estimator = await api.login(E2E_ENV.users.estimator);

    const rateCardsRes = await api.get('/api/v1/estimations/rate-cards', estimator.accessToken);
    expect(rateCardsRes.status()).toBe(200);

    const taxRes = await api.get('/api/v1/estimations/tax-configs', estimator.accessToken);
    expect(taxRes.status()).toBe(200);

    // Independent oracle verification
    const smallPane = calculateExpectedGlassArea({
      widthMm: 300,
      heightMm: 400,
      qty: 5,
      minChargeableM2: 0.25,
    });
    expect(smallPane.actualAreaM2).toBe(0.6);
    expect(smallPane.chargeableAreaM2).toBe(1.25);
    expect(smallPane.chargeableAreaSqFt).toBeCloseTo(13.4549, 3);

    const standardPane = calculateExpectedGlassArea({
      widthMm: 1200,
      heightMm: 2400,
      qty: 4,
      minChargeableM2: 0.25,
    });
    expect(standardPane.actualAreaM2).toBe(11.52);
    expect(standardPane.chargeableAreaM2).toBe(11.52);

    const custRes = await api.post('/api/v1/customers', estimator.accessToken, buildCustomerPayload('EST'));
    expect([200, 201]).toContain(custRes.status());
  });
});
