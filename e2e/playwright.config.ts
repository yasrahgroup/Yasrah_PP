import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const reportsDir = path.resolve(__dirname, 'reports-output');

export default defineConfig({
  testDir: '.',
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(reportsDir, 'html'), open: 'never' }],
    ['junit', { outputFile: path.join(reportsDir, 'junit-results.xml') }],
    ['json', { outputFile: path.join(reportsDir, 'results.json') }],
  ],
  use: {
    baseURL: process.env.E2E_WEB_URL || 'http://127.0.0.1:5173',
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    video: process.env.E2E_VIDEO === 'off' ? 'off' : 'retain-on-failure',
  },
  projects: [
    {
      name: 'api',
      testMatch: /.*\.api\.spec\.ts/,
      // Authentication, tenancy, and RBAC cases run once in the dedicated security project.
      testIgnore: /(authentication|rbac|tenancy|security)\/.*\.api\.spec\.ts/,
    },
    {
      name: 'security',
      testMatch: /(authentication|rbac|tenancy|security)\/.*\.api\.spec\.ts/,
    },
    {
      name: 'web',
      testMatch: /.*\.web\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
          ? {
              launchOptions: {
                executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
                args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader'],
              },
            }
          : {}),
      },
    },
  ],
});
