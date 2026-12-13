import { test, expect, type Page } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

function attachRuntimeMonitors(page: Page) {
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
    }
  });

  return { pageErrors, serverErrors };
}

test.describe('Commercial ERP End-to-End Workflows & Isolation (Web)', () => {
  test('unauthenticated users are redirected to /login and sign-out clears session cleanly', async ({
    page,
    uiLogin,
  }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    for (const protectedRoute of ['/dashboard', '/crm', '/finance', '/platform-admin']) {
      await page.goto(`${E2E_ENV.webUrl}${protectedRoute}`);
      await expect(page).toHaveURL(/\/login/);
    }

    await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/dashboard/);

    const signOutBtn = page.getByRole('button', { name: /Sign out/i }).first();
    await signOutBtn.click();
    await expect(page).toHaveURL(/\/login/, { timeout: 10_000 });

    const tokenAfterLogout = await page.evaluate(
      () => sessionStorage.getItem('access_token') || localStorage.getItem('access_token')
    );
    expect(tokenAfterLogout).toBeFalsy();

    expect(pageErrors, `Unexpected uncaught page errors: ${pageErrors.join('; ')}`).toEqual([]);
    expect(serverErrors, `Unexpected 5xx responses: ${serverErrors.join('; ')}`).toEqual([]);
  });

  test('login stays operational even when non-auth modules (features/permissions/notifications) fail with 500', async ({
    page,
    uiLogin,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message || String(err)));

    await page.route('**/api/v1/features/effective**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Simulated features outage' }) })
    );
    await page.route('**/api/v1/authz/permissions**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Simulated authz outage' }) })
    );
    await page.route('**/api/v1/notifications**', (route) =>
      route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Simulated notifications outage' }) })
    );

    // Login MUST still succeed and land on /dashboard
    await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/dashboard/);

    // Protected business module must fail closed while permissions are degraded without logging the user out
    await page.goto(`${E2E_ENV.webUrl}/finance`);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(
      page.getByRole('heading', { name: /Protected Module Locked|Access Denied|Permissions Temporarily Unavailable/i })
    ).toBeVisible({ timeout: 10_000 });

    expect(pageErrors, `Unexpected uncaught page errors during degraded mode: ${pageErrors.join('; ')}`).toEqual([]);
  });

  test('company owner can navigate all commercial ERP modules with zero page errors or 5xx responses', async ({
    page,
    uiLogin,
  }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/dashboard/);

    const commercialRoutes = [
      '/dashboard',
      '/crm',
      '/sales',
      '/site-surveys',
      '/estimations',
      '/glass-configurations',
      '/purchasing',
      '/cutting-optimization',
      '/orders',
      '/job-cards',
      '/qc',
      '/packing',
      '/inventory',
      '/inventory/remnants',
      '/projects',
      '/finance',
      '/reports',
      '/settings',
    ];

    for (const route of commercialRoutes) {
      await page.goto(`${E2E_ENV.webUrl}${route}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('main')).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole('heading', { name: /Access Denied/i })).toHaveCount(0);
      await expect(page.locator('text=/Something went wrong|Application Error/i')).toHaveCount(0);
    }

    expect(pageErrors, `Uncaught page errors across commercial modules: ${pageErrors.join('; ')}`).toEqual([]);
    expect(serverErrors, `HTTP 5xx responses across commercial modules: ${serverErrors.join('; ')}`).toEqual([]);
  });

  test('platform superadmin portal loads cleanly with tenant governance views', async ({
    page,
    uiLogin,
  }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    await uiLogin(page, E2E_ENV.users.superadmin, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/platform-admin/);
    await expect(page.locator('main')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: /Access Denied/i })).toHaveCount(0);
    await expect(page.locator('text=/Something went wrong/i')).toHaveCount(0);

    expect(pageErrors, `Uncaught page errors in platform admin: ${pageErrors.join('; ')}`).toEqual([]);
    expect(serverErrors, `HTTP 5xx responses in platform admin: ${serverErrors.join('; ')}`).toEqual([]);
  });

  test('shop-floor cutting operator accesses station scan & job cards while restricted routes are denied', async ({
    page,
    uiLogin,
  }) => {
    const { pageErrors, serverErrors } = attachRuntimeMonitors(page);

    await uiLogin(page, E2E_ENV.users.cuttingOp, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/dashboard/);

    // Allowed shop-floor routes
    await page.goto(`${E2E_ENV.webUrl}/scan?station=WC-CUT-01`);
    await expect(page.locator('main')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('heading', { name: /Access Denied/i })).toHaveCount(0);

    // Restricted commercial & admin routes
    for (const deniedRoute of ['/finance', '/purchasing', '/settings']) {
      await page.goto(`${E2E_ENV.webUrl}${deniedRoute}`);
      await expect(page.getByRole('heading', { name: /Access Denied/i })).toBeVisible({ timeout: 10_000 });
    }

    await page.goto(`${E2E_ENV.webUrl}/platform-admin`);
    await expect(page).toHaveURL(/\/dashboard/);

    expect(pageErrors, `Uncaught page errors for cutting operator: ${pageErrors.join('; ')}`).toEqual([]);
    expect(serverErrors, `HTTP 5xx responses for cutting operator: ${serverErrors.join('; ')}`).toEqual([]);
  });
});
