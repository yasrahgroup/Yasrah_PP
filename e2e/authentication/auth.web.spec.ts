import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Authentication & Session UI (Web)', () => {
  test('logs in via login form, stores token, and redirects to dashboard', async ({ page, uiLogin }) => {
    await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/dashboard/);
    const storedToken = await page.evaluate(
      () =>
        sessionStorage.getItem('access_token') ||
        localStorage.getItem('access_token') ||
        localStorage.getItem('yasrah_token') ||
        sessionStorage.getItem('yasrah_token') ||
        Object.values(sessionStorage).find((v) => v?.startsWith('eyJ')) ||
        Object.values(localStorage).find((v) => v?.startsWith('eyJ'))
    );
    expect(storedToken).toBeTruthy();
  });

  test('rejects invalid password in login form without silent fallback login', async ({ page }) => {
    await page.goto(`${E2E_ENV.webUrl}/login`);
    await page.locator('input[name="username"]').fill(E2E_ENV.users.owner);
    await page.locator('input[name="password"]').fill('DefinitelyWrongPassword!999');
    await page.locator('button[type="submit"]').click();

    await expect(page).toHaveURL(/\/login$/);
    await expect(page.locator('text=/invalid|failed|incorrect/i')).toBeVisible({ timeout: 5000 });
  });

  test('platform superadmin redirects to /platform-admin after login', async ({ page, uiLogin }) => {
    await uiLogin(page, E2E_ENV.users.superadmin, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/platform-admin/);
  });
});
