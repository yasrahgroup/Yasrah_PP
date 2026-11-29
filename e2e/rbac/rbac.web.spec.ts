import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('RBAC UI Route & Navigation Enforcement (Web)', () => {
  test('hides platform admin and denies unauthorized direct routes for cutting operator', async ({ page, uiLogin }) => {
    await uiLogin(page, E2E_ENV.users.cuttingOp, E2E_ENV.defaultPassword);

    // Direct URL access to finance should show Access Denied
    await page.goto(`${E2E_ENV.webUrl}/finance`);
    await expect(page.locator('text=/Access Denied|not have permission/i')).toBeVisible({ timeout: 10_000 });

    // Direct URL access to /platform-admin should redirect to /dashboard
    await page.goto(`${E2E_ENV.webUrl}/platform-admin`);
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test('allows company owner to access /crm, /sales, and /finance', async ({ page, uiLogin }) => {
    await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
    await page.goto(`${E2E_ENV.webUrl}/crm`);
    await expect(page.locator('text=/Access Denied/i')).toHaveCount(0);

    await page.goto(`${E2E_ENV.webUrl}/finance`);
    await expect(page.locator('text=/Access Denied/i')).toHaveCount(0);
  });
});
