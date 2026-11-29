import { test as base, Page, expect } from '@playwright/test';
import { ApiHelper, AuthSession } from '../helpers/api-client';
import { E2E_ENV } from '../config/env';

type E2eFixtures = {
  api: ApiHelper;
  loginAs: (username: string, password?: string) => Promise<AuthSession>;
  uiLogin: (page: Page, username: string, password?: string) => Promise<void>;
};

export const test = base.extend<E2eFixtures>({
  api: async ({ request }, use) => {
    await use(new ApiHelper(request));
  },
  loginAs: async ({ request }, use) => {
    const helper = new ApiHelper(request);
    await use((username: string, password?: string) => helper.login(username, password));
  },
  uiLogin: async ({}, use) => {
    await use(async (page: Page, username: string, password: string = E2E_ENV.defaultPassword) => {
      await page.goto(`${E2E_ENV.webUrl}/login`);
      await page.locator('input[name="username"]').fill(username);
      await page.locator('input[name="password"]').fill(password);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
      await expect(page).not.toHaveURL(/\/login$/);
    });
  },
});

export { expect };
