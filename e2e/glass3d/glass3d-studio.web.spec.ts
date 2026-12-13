import { test, expect } from '../fixtures/auth.fixture';
import { E2E_ENV } from '../config/env';

test.describe('Glass 3D Studio - End-to-End Browser Workflow (Web)', () => {
  test('navigates Design Studio, renders 3D canvas, saves design, hands off to Configurator, and approves', async ({
    page,
    uiLogin,
  }) => {
    await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
    await expect(page).toHaveURL(/\/dashboard/);

    // 1. Open Design Studio
    await page.goto(`${E2E_ENV.webUrl}/glass3d/design-studio`);
    await expect(page.getByRole('heading', { name: /Glass 3D Design Studio/i })).toBeVisible();
    // Real Three.js WebGL canvas must render
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15_000 });
    // Non-certified disclaimer must be visible and zero false EN 673 claims
    await expect(page.locator('text=/Preliminary Analytical Estimates/i')).toBeVisible();
    await expect(page.locator('text=/EN 673/i')).toHaveCount(0);

    // 2. Save a parametric design
    const uniqueCode = `E2E-${Date.now().toString().slice(-5)}`;
    const codeInput = page.locator('input[type="text"]').nth(1);
    await codeInput.fill(uniqueCode);
    await page.getByRole('button', { name: /Save Design/i }).click();
    await expect(page.locator('span', { hasText: new RegExp(`Saved design.*${uniqueCode}`, 'i') })).toBeVisible({
      timeout: 10_000,
    });

    // 3. Hand off to Configurator & Approve
    await page.getByRole('button', { name: /Configure & Approve/i }).click();
    await expect(page).toHaveURL(/\/glass3d\/configurator\?configId=/);
    await expect(page.getByRole('heading', { name: /Glass Engineering Configurator/i })).toBeVisible();
    await page.getByRole('button', { name: /Approve & Lock/i }).click();
    await expect(page.locator('text=/APPROVED and locked as immutable/i')).toBeVisible({
      timeout: 10_000,
    });

    // 4. Inspect in Structural Visualizer
    await page.getByRole('button', { name: /Inspect Stack/i }).click();
    await expect(page).toHaveURL(/\/glass3d\/structural\?configId=/);
    await expect(page.getByRole('heading', { name: /Structural Layer Visualizer/i })).toBeVisible();
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 15_000 });

    // 5. Open Model Library and verify live 3D preview & upload modal controls
    await page.goto(`${E2E_ENV.webUrl}/glass3d/library`);
    await expect(page.getByRole('heading', { name: /3D Model Asset Library/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Upload 3D Model/i })).toBeVisible();
  });
});
