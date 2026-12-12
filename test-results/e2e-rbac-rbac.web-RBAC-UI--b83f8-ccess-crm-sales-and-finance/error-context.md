# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: e2e\rbac\rbac.web.spec.ts >> RBAC UI Route & Navigation Enforcement (Web) >> allows company owner to access /crm, /sales, and /finance
- Location: e2e\rbac\rbac.web.spec.ts:17:3

# Error details

```
TimeoutError: page.waitForURL: Timeout 15000ms exceeded.
=========================== logs ===========================
waiting for navigation until "load"
============================================================
```

# Page snapshot

```yaml
- generic [ref=e2]:
  - link "Skip to main content" [ref=e3] [cursor=pointer]:
    - /url: "#main-content"
  - generic [ref=e6]:
    - generic [ref=e7]:
      - generic [ref=e13]:
        - generic [ref=e14]: YASRAH
        - generic [ref=e15]: Glass Manufacturing Enterprise ERP
      - generic [ref=e16]: Enterprise Suite v2.0
    - generic [ref=e18]:
      - generic [ref=e20]:
        - heading "Sign in to your manufacturing workspace" [level=2] [ref=e21]
        - paragraph [ref=e22]: Enter your credentials or choose from 20 pre-configured role personas below for 1-click access
      - generic [ref=e23]:
        - generic [ref=e24]: Too many requests. Please try again shortly.
        - generic [ref=e28]:
          - generic [ref=e29]:
            - generic [ref=e30]: Username
            - textbox "Username" [ref=e35]:
              - /placeholder: e.g. ahmed, superadmin, rashid
              - text: owner
          - generic [ref=e36]:
            - generic [ref=e37]: Password
            - textbox "Password" [ref=e42]:
              - /placeholder: Enter password
              - text: password123
        - button "Sign in to Dashboard" [ref=e43] [cursor=pointer]
      - generic [ref=e44]:
        - generic [ref=e45]:
          - generic [ref=e46]: 1-Click Demo Persona Directory (20 Role Profiles)
          - textbox "Filter personas by name or role..." [ref=e54]
        - generic [ref=e55]:
          - button "All Roles (20)" [ref=e56] [cursor=pointer]
          - button "Platform & Admin (3)" [ref=e57] [cursor=pointer]
          - button "Executive & Sales (5)" [ref=e58] [cursor=pointer]
          - button "Shop-Floor Operators (4)" [ref=e59] [cursor=pointer]
          - button "Quality, Supply & Finance (8)" [ref=e60] [cursor=pointer]
        - generic [ref=e61]:
          - button "Platform Super Admin @superadmin Platform Level (All Access) Platform 1-Click Sign In →" [ref=e62] [cursor=pointer]:
            - generic [ref=e63]:
              - generic [ref=e64]:
                - generic [ref=e65]: Platform Super Admin
                - generic [ref=e66]: "@superadmin"
              - generic [ref=e67]: Platform Level (All Access)
            - generic [ref=e68]:
              - generic [ref=e69]: Platform
              - generic [ref=e70]: 1-Click Sign In →
          - button "System Administrator @admin Global Platform Governance Platform 1-Click Sign In →" [ref=e71] [cursor=pointer]:
            - generic [ref=e72]:
              - generic [ref=e73]:
                - generic [ref=e74]: System Administrator
                - generic [ref=e75]: "@admin"
              - generic [ref=e76]: Global Platform Governance
            - generic [ref=e77]:
              - generic [ref=e78]: Platform
              - generic [ref=e79]: 1-Click Sign In →
          - button "Platform Support Specialist @support Cross-Company Support & Audit Platform 1-Click Sign In →" [ref=e80] [cursor=pointer]:
            - generic [ref=e81]:
              - generic [ref=e82]:
                - generic [ref=e83]: Platform Support Specialist
                - generic [ref=e84]: "@support"
              - generic [ref=e85]: Cross-Company Support & Audit
            - generic [ref=e86]:
              - generic [ref=e87]: Platform
              - generic [ref=e88]: 1-Click Sign In →
          - button "Tariq Al-Mansoor @owner Company Owner / Director Executive 1-Click Sign In →" [ref=e89] [cursor=pointer]:
            - generic [ref=e90]:
              - generic [ref=e91]:
                - generic [ref=e92]: Tariq Al-Mansoor
                - generic [ref=e93]: "@owner"
              - generic [ref=e94]: Company Owner / Director
            - generic [ref=e95]:
              - generic [ref=e96]: Executive
              - generic [ref=e97]: 1-Click Sign In →
          - button "Sarah Jenkins @companyadmin Company Administrator Executive 1-Click Sign In →" [ref=e98] [cursor=pointer]:
            - generic [ref=e99]:
              - generic [ref=e100]:
                - generic [ref=e101]: Sarah Jenkins
                - generic [ref=e102]: "@companyadmin"
              - generic [ref=e103]: Company Administrator
            - generic [ref=e104]:
              - generic [ref=e105]: Executive
              - generic [ref=e106]: 1-Click Sign In →
          - button "Ahmed Khan @ahmed Production Plant Manager Manufacturing 1-Click Sign In →" [ref=e107] [cursor=pointer]:
            - generic [ref=e108]:
              - generic [ref=e109]:
                - generic [ref=e110]: Ahmed Khan
                - generic [ref=e111]: "@ahmed"
              - generic [ref=e112]: Production Plant Manager
            - generic [ref=e113]:
              - generic [ref=e114]: Manufacturing
              - generic [ref=e115]: 1-Click Sign In →
          - button "Khalid Mansoor @sales Sales & CRM Manager Commercial 1-Click Sign In →" [ref=e116] [cursor=pointer]:
            - generic [ref=e117]:
              - generic [ref=e118]:
                - generic [ref=e119]: Khalid Mansoor
                - generic [ref=e120]: "@sales"
              - generic [ref=e121]: Sales & CRM Manager
            - generic [ref=e122]:
              - generic [ref=e123]: Commercial
              - generic [ref=e124]: 1-Click Sign In →
          - button "Zainab Ali @estimator Glass Estimator & Costing Commercial 1-Click Sign In →" [ref=e125] [cursor=pointer]:
            - generic [ref=e126]:
              - generic [ref=e127]:
                - generic [ref=e128]: Zainab Ali
                - generic [ref=e129]: "@estimator"
              - generic [ref=e130]: Glass Estimator & Costing
            - generic [ref=e131]:
              - generic [ref=e132]: Commercial
              - generic [ref=e133]: 1-Click Sign In →
          - button "Rashid (OP-001) @rashid Cutting Operator (WC-CUT-01) Work Center 1 1-Click Sign In →" [ref=e134] [cursor=pointer]:
            - generic [ref=e135]:
              - generic [ref=e136]:
                - generic [ref=e137]: Rashid (OP-001)
                - generic [ref=e138]: "@rashid"
              - generic [ref=e139]: Cutting Operator (WC-CUT-01)
            - generic [ref=e140]:
              - generic [ref=e141]: Work Center 1
              - generic [ref=e142]: 1-Click Sign In →
          - button "Joseph (OP-002) @joseph Grinding Operator (WC-EDG-01) Work Center 2 1-Click Sign In →" [ref=e143] [cursor=pointer]:
            - generic [ref=e144]:
              - generic [ref=e145]:
                - generic [ref=e146]: Joseph (OP-002)
                - generic [ref=e147]: "@joseph"
              - generic [ref=e148]: Grinding Operator (WC-EDG-01)
            - generic [ref=e149]:
              - generic [ref=e150]: Work Center 2
              - generic [ref=e151]: 1-Click Sign In →
          - button "Arun (OP-003) @arun Tempering Operator (WC-TMP-01) Work Center 3 1-Click Sign In →" [ref=e152] [cursor=pointer]:
            - generic [ref=e153]:
              - generic [ref=e154]:
                - generic [ref=e155]: Arun (OP-003)
                - generic [ref=e156]: "@arun"
              - generic [ref=e157]: Tempering Operator (WC-TMP-01)
            - generic [ref=e158]:
              - generic [ref=e159]: Work Center 3
              - generic [ref=e160]: 1-Click Sign In →
          - button "Imran (OP-004) @imran IGU Assembly (WC-IGU-01) Work Center 4 1-Click Sign In →" [ref=e161] [cursor=pointer]:
            - generic [ref=e162]:
              - generic [ref=e163]:
                - generic [ref=e164]: Imran (OP-004)
                - generic [ref=e165]: "@imran"
              - generic [ref=e166]: IGU Assembly (WC-IGU-01)
            - generic [ref=e167]:
              - generic [ref=e168]: Work Center 4
              - generic [ref=e169]: 1-Click Sign In →
          - button "Mohammed (OP-005) @mohammed Quality Control Inspector Quality Assurance 1-Click Sign In →" [ref=e170] [cursor=pointer]:
            - generic [ref=e171]:
              - generic [ref=e172]:
                - generic [ref=e173]: Mohammed (OP-005)
                - generic [ref=e174]: "@mohammed"
              - generic [ref=e175]: Quality Control Inspector
            - generic [ref=e176]:
              - generic [ref=e177]: Quality Assurance
              - generic [ref=e178]: 1-Click Sign In →
          - button "Dr. Hassan Qasimi @qcmgr Quality Assurance Manager Quality Assurance 1-Click Sign In →" [ref=e179] [cursor=pointer]:
            - generic [ref=e180]:
              - generic [ref=e181]:
                - generic [ref=e182]: Dr. Hassan Qasimi
                - generic [ref=e183]: "@qcmgr"
              - generic [ref=e184]: Quality Assurance Manager
            - generic [ref=e185]:
              - generic [ref=e186]: Quality Assurance
              - generic [ref=e187]: 1-Click Sign In →
          - button "Suresh (OP-006) @suresh Packing & Staging Operator Packing & Dispatch 1-Click Sign In →" [ref=e188] [cursor=pointer]:
            - generic [ref=e189]:
              - generic [ref=e190]:
                - generic [ref=e191]: Suresh (OP-006)
                - generic [ref=e192]: "@suresh"
              - generic [ref=e193]: Packing & Staging Operator
            - generic [ref=e194]:
              - generic [ref=e195]: Packing & Dispatch
              - generic [ref=e196]: 1-Click Sign In →
          - button "Nasser Al-Nuaimi @dispatch Dispatch & Logistics Officer Packing & Dispatch 1-Click Sign In →" [ref=e197] [cursor=pointer]:
            - generic [ref=e198]:
              - generic [ref=e199]:
                - generic [ref=e200]: Nasser Al-Nuaimi
                - generic [ref=e201]: "@dispatch"
              - generic [ref=e202]: Dispatch & Logistics Officer
            - generic [ref=e203]:
              - generic [ref=e204]: Packing & Dispatch
              - generic [ref=e205]: 1-Click Sign In →
          - button "Bilal Siddiqui @warehouse Store & Inventory Manager Supply Chain 1-Click Sign In →" [ref=e206] [cursor=pointer]:
            - generic [ref=e207]:
              - generic [ref=e208]:
                - generic [ref=e209]: Bilal Siddiqui
                - generic [ref=e210]: "@warehouse"
              - generic [ref=e211]: Store & Inventory Manager
            - generic [ref=e212]:
              - generic [ref=e213]: Supply Chain
              - generic [ref=e214]: 1-Click Sign In →
          - button "Faisal Al-Zaabi @procurement Procurement & Purchase Officer Supply Chain 1-Click Sign In →" [ref=e215] [cursor=pointer]:
            - generic [ref=e216]:
              - generic [ref=e217]:
                - generic [ref=e218]: Faisal Al-Zaabi
                - generic [ref=e219]: "@procurement"
              - generic [ref=e220]: Procurement & Purchase Officer
            - generic [ref=e221]:
              - generic [ref=e222]: Supply Chain
              - generic [ref=e223]: 1-Click Sign In →
          - button "Fatima Al-Marzooqi @finance Finance Manager & VAT Accountant Finance & Accounts 1-Click Sign In →" [ref=e224] [cursor=pointer]:
            - generic [ref=e225]:
              - generic [ref=e226]:
                - generic [ref=e227]: Fatima Al-Marzooqi
                - generic [ref=e228]: "@finance"
              - generic [ref=e229]: Finance Manager & VAT Accountant
            - generic [ref=e230]:
              - generic [ref=e231]: Finance & Accounts
              - generic [ref=e232]: 1-Click Sign In →
          - button "Kareem Audit @auditor Internal & ISO Quality Auditor Compliance 1-Click Sign In →" [ref=e233] [cursor=pointer]:
            - generic [ref=e234]:
              - generic [ref=e235]:
                - generic [ref=e236]: Kareem Audit
                - generic [ref=e237]: "@auditor"
              - generic [ref=e238]: Internal & ISO Quality Auditor
            - generic [ref=e239]:
              - generic [ref=e240]: Compliance
              - generic [ref=e241]: 1-Click Sign In →
    - generic [ref=e242]: Yasrah GLASS MANUFACTURING ENTERPRISE · VAT Compliant · GST (UTC+4)
```

# Test source

```ts
  1  | import { test as base, Page, expect } from '@playwright/test';
  2  | import { ApiHelper, AuthSession } from '../helpers/api-client';
  3  | import { E2E_ENV } from '../config/env';
  4  | 
  5  | type E2eFixtures = {
  6  |   api: ApiHelper;
  7  |   loginAs: (username: string, password?: string) => Promise<AuthSession>;
  8  |   uiLogin: (page: Page, username: string, password?: string) => Promise<void>;
  9  | };
  10 | 
  11 | export const test = base.extend<E2eFixtures>({
  12 |   api: async ({ request }, use) => {
  13 |     await use(new ApiHelper(request));
  14 |   },
  15 |   loginAs: async ({ request }, use) => {
  16 |     const helper = new ApiHelper(request);
  17 |     await use((username: string, password?: string) => helper.login(username, password));
  18 |   },
  19 |   uiLogin: async ({}, use) => {
  20 |     await use(async (page: Page, username: string, password: string = E2E_ENV.defaultPassword) => {
  21 |       await page.goto(`${E2E_ENV.webUrl}/login`);
  22 |       await page.locator('input[name="username"]').fill(username);
  23 |       await page.locator('input[name="password"]').fill(password);
  24 |       await page.locator('button[type="submit"]').click();
> 25 |       await page.waitForURL((url) => !url.pathname.endsWith('/login'), { timeout: 15_000 });
     |                  ^ TimeoutError: page.waitForURL: Timeout 15000ms exceeded.
  26 |       await expect(page).not.toHaveURL(/\/login$/);
  27 |     });
  28 |   },
  29 | });
  30 | 
  31 | export { expect };
  32 | 
```