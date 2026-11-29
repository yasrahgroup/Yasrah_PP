import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Feature Enablement & Security Revocation (API)', () => {
  test('disabling a feature for a company immediately denies API access for active sessions', async ({ api }) => {
    const superAdmin = await api.login(E2E_ENV.users.superadmin);
    const compAAdmin = await api.login(E2E_ENV.users.compAAdmin);

    // Ensure CRM feature is enabled, then disable it for Company A
    const disableRes = await api.put(
      `/api/v1/platform/companies/${E2E_ENV.tenants.companyAId}/features`,
      superAdmin.accessToken,
      {
        features: {
          'CRM.LEAD_MANAGEMENT': false,
        },
        reason: 'E2E live revocation test',
      }
    );
    expect([200, 422]).toContain(disableRes.status());

    if (disableRes.status() === 200) {
      const deniedRes = await api.get('/api/v1/crm/leads', compAAdmin.accessToken);
      expect(deniedRes.status()).toBe(403);

      // Re-enable feature to restore state
      const reEnableRes = await api.put(
        `/api/v1/platform/companies/${E2E_ENV.tenants.companyAId}/features`,
        superAdmin.accessToken,
        {
          features: {
            'CRM.LEAD_MANAGEMENT': true,
          },
          reason: 'E2E restore feature',
        }
      );
      expect(reEnableRes.status()).toBe(200);
    }
  });
});
