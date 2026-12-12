# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e\authentication\auth.web.spec.ts >> Authentication & Session UI (Web) >> logs in via login form, stores token, and redirects to dashboard
- Location: e2e\authentication\auth.web.spec.ts:5:3

# Error details

```
Error: expect(received).toBeTruthy()

Received: undefined
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - link "Skip to main content" [ref=e3] [cursor=pointer]:
    - /url: "#main-content"
  - generic [ref=e5]:
    - link "Skip to main content" [ref=e6] [cursor=pointer]:
      - /url: "#main-content"
    - complementary "Primary ERP Navigation" [ref=e7]:
      - generic [ref=e8]:
        - generic [ref=e14]:
          - generic [ref=e15]: YASRAH
          - generic [ref=e16]: Glass Manufacturing
        - button "Collapse sidebar" [ref=e17] [cursor=pointer]
      - generic [ref=e22]:
        - textbox "Search navigation modules" [ref=e23]:
          - /placeholder: Search
        - generic: /
      - navigation [ref=e24]:
        - generic [ref=e25]:
          - paragraph [ref=e26]:
            - text: No modules match
            - generic [ref=e27]: "\"\""
          - button "Reset search" [ref=e28] [cursor=pointer]
      - generic [ref=e29]:
        - generic [ref=e30]:
          - generic [ref=e31]: T
          - generic [ref=e32]:
            - generic [ref=e33]: Tariq Al-Mansoor
            - generic [ref=e34]: COMPANY OWNER
          - button "Sign Out" [ref=e35] [cursor=pointer]
        - generic [ref=e39]:
          - generic [ref=e40]: ERP Production Server
          - generic [ref=e43]: (GST)
    - generic [ref=e44]:
      - banner [ref=e45]:
        - navigation "Breadcrumb" [ref=e47]:
          - generic [ref=e48]: Workspace
          - generic [aria-hidden] [ref=e49]: /
          - generic [ref=e50]: Dashboard
        - generic [ref=e51]:
          - searchbox "Global search" [ref=e57]
          - button "Notifications" [ref=e59] [cursor=pointer]
          - generic [ref=e63]:
            - generic [aria-hidden] [ref=e64]: TA
            - generic [ref=e65]:
              - generic [ref=e66]: Tariq Al-Mansoor
              - generic [ref=e67]: company owner
          - button "Sign out Tariq Al-Mansoor" [ref=e69] [cursor=pointer]
      - main [ref=e73]:
        - generic [ref=e74]:
          - generic [ref=e78]:
            - generic [ref=e79]:
              - generic [ref=e80]: COMPANY_OWNER
              - generic [ref=e81]: Logged in as Tariq Al-Mansoor
            - heading "Manufacturing Role Workspace" [level=1] [ref=e82]
            - paragraph [ref=e83]: Displaying only authorized modules and terminals configured for your assigned role.
          - generic [ref=e84]:
            - generic [ref=e85]:
              - generic [ref=e86]: Authorized Modules & Work Stations (0)
              - generic [ref=e87]: Role-Based Access Control Enforced
            - generic [ref=e88]: No authorized modules assigned to this user profile. Please contact your Platform or Company Administrator.
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | test.describe('Authentication & Session UI (Web)', () => {
  5  |   test('logs in via login form, stores token, and redirects to dashboard', async ({ page, uiLogin }) => {
  6  |     await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
  7  |     await expect(page).toHaveURL(/\/dashboard/);
  8  |     const storedToken = await page.evaluate(() => localStorage.getItem('yasrah_token') || sessionStorage.getItem('yasrah_token') || Object.values(localStorage).find((v) => v?.startsWith('eyJ')));
> 9  |     expect(storedToken).toBeTruthy();
     |                         ^ Error: expect(received).toBeTruthy()
  10 |   });
  11 | 
  12 |   test('rejects invalid password in login form without silent fallback login', async ({ page }) => {
  13 |     await page.goto(`${E2E_ENV.webUrl}/login`);
  14 |     await page.locator('input[name="username"]').fill(E2E_ENV.users.owner);
  15 |     await page.locator('input[name="password"]').fill('DefinitelyWrongPassword!999');
  16 |     await page.locator('button[type="submit"]').click();
  17 | 
  18 |     await expect(page).toHaveURL(/\/login$/);
  19 |     await expect(page.locator('text=/invalid|failed|incorrect/i')).toBeVisible({ timeout: 5000 });
  20 |   });
  21 | 
  22 |   test('platform superadmin redirects to /platform-admin after login', async ({ page, uiLogin }) => {
  23 |     await uiLogin(page, E2E_ENV.users.superadmin, E2E_ENV.defaultPassword);
  24 |     await expect(page).toHaveURL(/\/platform-admin/);
  25 |   });
  26 | });
  27 | 
```