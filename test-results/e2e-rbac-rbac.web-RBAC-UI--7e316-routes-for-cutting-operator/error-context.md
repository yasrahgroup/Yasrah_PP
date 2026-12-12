# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e\rbac\rbac.web.spec.ts >> RBAC UI Route & Navigation Enforcement (Web) >> hides platform admin and denies unauthorized direct routes for cutting operator
- Location: e2e\rbac\rbac.web.spec.ts:5:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: locator('text=/Access Denied|not have permission/i')
Expected: visible
Error: strict mode violation: locator('text=/Access Denied|not have permission/i') resolved to 2 elements:
    1) <h2 class="text-lg font-semibold text-slate-900">Access Denied</h2> aka getByRole('heading', { name: 'Access Denied' })
    2) <p class="text-sm text-slate-500 mt-2">…</p> aka getByText('Your role does not have')

Call log:
  - Expect "toBeVisible" locator('text=/Access Denied|not have permission/i') with timeout 10000ms
  - waiting for locator('text=/Access Denied|not have permission/i')

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - link "Skip to main content" [ref=f1e3] [cursor=pointer]:
    - /url: "#main-content"
  - generic [ref=f1e5]:
    - link "Skip to main content" [ref=f1e6] [cursor=pointer]:
      - /url: "#main-content"
    - complementary "Primary ERP Navigation" [ref=f1e7]:
      - generic [ref=f1e8]:
        - generic [ref=f1e14]:
          - generic [ref=f1e15]: YASRAH
          - generic [ref=f1e16]: Glass Manufacturing
        - button "Collapse sidebar" [ref=f1e17] [cursor=pointer]
      - generic [ref=f1e22]:
        - textbox "Search navigation modules" [ref=f1e23]:
          - /placeholder: Search
        - generic: /
      - navigation [ref=f1e24]:
        - generic [ref=f1e25]:
          - button "Workspace" [expanded] [ref=f1e26] [cursor=pointer]
          - generic [ref=f1e39]:
            - link "Dashboard" [ref=f1e40] [cursor=pointer]:
              - /url: /dashboard
            - link "Notifications" [ref=f1e48] [cursor=pointer]:
              - /url: /notifications
        - generic [ref=f1e54]:
          - button "Manufacturing Operations" [expanded] [ref=f1e55] [cursor=pointer]
          - generic [ref=f1e66]:
            - button "Production Operations" [expanded] [ref=f1e67] [cursor=pointer]
            - generic [ref=f1e86]:
              - link "Shift Handover" [ref=f1e87] [cursor=pointer]:
                - /url: /shift-handovers
              - link "Glass Cutting" [ref=f1e93] [cursor=pointer]:
                - /url: /scan?station=WC-CUT-01
        - generic [ref=f1e102]:
          - button "Inventory & Warehouse" [ref=f1e103] [cursor=pointer]
          - generic [ref=f1e112]:
            - link "Glass Stock" [ref=f1e113] [cursor=pointer]:
              - /url: /bom
            - link "Work in Progress" [ref=f1e120] [cursor=pointer]:
              - /url: /routings
            - link "Glass Remnants" [ref=f1e126] [cursor=pointer]:
              - /url: /inventory/remnants
      - generic [ref=f1e135]:
        - generic [ref=f1e136]:
          - generic [ref=f1e137]: R
          - generic [ref=f1e138]:
            - generic [ref=f1e139]: Rashid (OP-001)
            - generic [ref=f1e140]: CUTTING OPERATOR
          - button "Sign Out" [ref=f1e141] [cursor=pointer]
        - generic [ref=f1e145]:
          - generic [ref=f1e146]: ERP Production Server
          - generic [ref=f1e149]: (GST)
    - generic [ref=f1e150]:
      - banner [ref=f1e151]:
        - navigation "Breadcrumb" [ref=f1e153]:
          - generic [ref=f1e154]: Insights & Administration
          - generic [aria-hidden] [ref=f1e155]: /
          - generic [ref=f1e156]: Finance & VAT
        - generic [ref=f1e157]:
          - searchbox "Global search" [ref=f1e163]
          - button "Notifications" [ref=f1e165] [cursor=pointer]
          - generic [ref=f1e169]:
            - generic [aria-hidden] [ref=f1e170]: R(
            - generic [ref=f1e171]:
              - generic [ref=f1e172]: Rashid (OP-001)
              - generic [ref=f1e173]: cutting_operator
          - button "Sign out Rashid (OP-001)" [ref=f1e175] [cursor=pointer]
      - main [ref=f1e179]:
        - generic [ref=f1e180]:
          - heading "Access Denied" [level=2] [ref=f1e181]
          - paragraph [ref=f1e182]: Your role does not have permission to access /finance.
```

# Test source

```ts
  1  | import { test, expect } from '../fixtures/auth.fixture';
  2  | import { E2E_ENV } from '../config/env';
  3  | 
  4  | test.describe('RBAC UI Route & Navigation Enforcement (Web)', () => {
  5  |   test('hides platform admin and denies unauthorized direct routes for cutting operator', async ({ page, uiLogin }) => {
  6  |     await uiLogin(page, E2E_ENV.users.cuttingOp, E2E_ENV.defaultPassword);
  7  | 
  8  |     // Direct URL access to finance should show Access Denied
  9  |     await page.goto(`${E2E_ENV.webUrl}/finance`);
> 10 |     await expect(page.locator('text=/Access Denied|not have permission/i')).toBeVisible({ timeout: 10_000 });
     |                                                                             ^ Error: expect(locator).toBeVisible() failed
  11 | 
  12 |     // Direct URL access to /platform-admin should redirect to /dashboard
  13 |     await page.goto(`${E2E_ENV.webUrl}/platform-admin`);
  14 |     await expect(page).toHaveURL(/\/dashboard/);
  15 |   });
  16 | 
  17 |   test('allows company owner to access /crm, /sales, and /finance', async ({ page, uiLogin }) => {
  18 |     await uiLogin(page, E2E_ENV.users.owner, E2E_ENV.defaultPassword);
  19 |     await page.goto(`${E2E_ENV.webUrl}/crm`);
  20 |     await expect(page.locator('text=/Access Denied/i')).toHaveCount(0);
  21 | 
  22 |     await page.goto(`${E2E_ENV.webUrl}/finance`);
  23 |     await expect(page.locator('text=/Access Denied/i')).toHaveCount(0);
  24 |   });
  25 | });
  26 | 
```