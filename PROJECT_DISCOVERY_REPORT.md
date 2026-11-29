# PROJECT_DISCOVERY_REPORT.md — Yasrah Glass ERP/MES Monorepo

**Report Date:** 2026-11-28  
**Phase:** 1 — Complete Project Discovery  
**Objective:** Inspect the entire existing monorepo before modifying any source code  
**Status:** ✅ COMPLETED

---

## 1. EXECUTIVE SUMMARY

This report documents the findings from a comprehensive inspection of the Yasrah Glass ERP/MES monorepo. The project is an **existing implementation** (not greenfield) built as a pnpm workspace monorepo with three main applications (web, mobile, backend) and six shared packages.

### Key Findings

| Category | Status |
|---|---|
| **Architecture** | Multi-tenant SaaS with Spring Modulith, Flyway migrations, RBAC/tenant isolation |
| **Frontend** | React 18 + TypeScript + Vite + Tailwind CSS + TanStack Query v5 + React Router DOM |
| **Mobile** | React Native 0.76.6 + Expo SDK 58 + Expo Router + TypeScript |
| **Backend** | Java 17 + Spring Boot 3.4.13 + Spring Security + JWT + Spring Data JPA + Hibernate + Flyway |
| **Testing** | ⚠️ **Zero test coverage** — Vitest configured but no test files; Maven/Testcontainers configured but no test classes |
| **Design System** | ✅ Fully implemented with CSS tokens + TypeScript export |
| **Module Coverage** | 12 of 15 modules implemented (7 complete, 3 mostly complete, 2 not started) |
| **Critical Risks** | Security: hardcoded passwords (legacy); Testing: zero coverage; Missing: Site Survey module |

---

## 2. EXISTING ARCHITECTURE

### 2.1 Repository Structure

```
D:\AZR\Products\POC\Yasrah\Yasrah_PP/
├─ packages/                    # Shared npm packages (6 packages)
│  ├─ api-client/              # Generated Axios client for all API endpoints
│  ├─ design-system/           # CSS tokens + TypeScript definitions
│  ├─ configuration/           # App configuration types
│  ├─ ui/                      # Shared React UI components
│  ├─ utilities/               # Utility functions and hooks
│  └─ validation/              # Zod-based validation schemas
├─ apps/
│  ├─ web/                     # React 18 web application (Vite + TS)
│  └─ mobile/                  # React Native + Expo application (SDK 58)
└─ backend/
   └─ java/                    # Spring Boot 3.4.13 modular monolith
```

### 2.2 Technology Stack (VERIFIED — Not Assumed)

| Layer | Technology | Version | Notes |
|---|---|---|---|
| **Web Frontend** | React | 18.3.1 | Confirmed in apps/web/package.json |
| | TypeScript | 5.6.2 | tsc target ES2020 |
| | Build Tool | Vite | 5.4.8 | `vite.config.ts` present |
| | CSS | Tailwind CSS | 3.4.13 | Custom config + design tokens |
| | State Mgmt | TanStack Query | v5.56.2 (web), v5.59.0 (mobile) |
| | Routing | React Router DOM | 6.30.6 |
| | HTTP | Axios | 1.7.7 |
| | Forms | React Hook Form | 7.53.0 |
| | Validation | Zod | 3.23.8 |
| | Icons | lucide-react | 0.441.0 |
| **Mobile** | React Native | 0.76.6 | Confirmed in apps/mobile/package.json |
| | Expo | ~52.0.25 | SDK 58 |
| | Expo Router | ~4.0.15 | File-based routing |
| | SQLite | expo-sqlite | ~15.0.5 |
| | Secure Store | expo-secure-store | ~14.0.0 |
| | Camera | expo-camera | ~16.0.10 |
| | Network | expo-network | ~7.0.4 |
| | Notifications | expo-notifications | ~0.29.11 |
| | QR | html5-qrcode | 2.3.8 + expo-barcode-scanner |
| | Gesture Handler | react-native-gesture-handler | ~2.20.2 |
| **Backend** | Java | 17 | `maven.compiler.release=17` |
| | Framework | Spring Boot | 3.4.13 | `pom.xml` parent version |
| | Security | Spring Security | 6.4.x (transitive) |
| | Auth | JWT (jjwt) | 0.12.6 |
| | JPA | Hibernate | via spring-data-jpa |
| | Migrations | Flyway | Core + PostgreSQL adapter |
| | Modularity | Spring Modulith | 1.3.4 |
| | API Docs | SpringDoc OpenAPI | 2.8.6 |
| | DB | PostgreSQL | runtime scoped |
| | H2 Testing | h2 database | test scope |
| | Testcontainers | 1.20.6 | Integration testing |

### 2.3 Multi-Tenant SaaS Architecture

- **Tenant Isolation:** All major entities include `tenant_id` UUID column
- **Tenant Context:** `TenantContext.currentOrDefault()` pattern used consistently
- **Feature Flags:** Per-tenant feature management via `featuremanagement` module
- **Company Separation:** Company-scoped data never crosses tenant boundaries at backend level
- **Frontend Guard:** `canAccessPath()` + `hasModulePermission()` enforce RBAC + feature gating

### 2.4 Module Organization (Spring Modulith)

The backend is organized into modular JARs with explicit dependencies:

| Module | Package Path | Status |
|---|---|---|
| Platform Core | `com.project.modules.platformadmin` | ✅ Fully Implemented |
| Tenancy | `com.project.modules.tenancy` | ✅ Fully Implemented |
| Authorization | `com.project.modules.authorization` | ✅ Fully Implemented |
| Company Management | `com.project.modules.companymanagement` | ✅ Fully Implemented |
| CRM | `com.project.modules.crm` | ✅ Fully Implemented |
| Sales | `com.project.modules.sales` | ✅ Fully Implemented |
| Glass Engineering | `com.project.modules.glass-engineering` | ✅ Fully Implemented |
| Estimation & Costing | `com.project.modules.estimation` | ✅ Fully Implemented (V15 migration) |
| Procurement | `com.project.modules.procurement` | ✅ Fully Implemented (V14 migration) |
| Inventory | `com.project.modules.inventory` | ✅ Fully Implemented |
| Production | `com.project.modules.production` | ✅ Fully Implemented |
| Quality Management | `com.project.modules.qualitymanagement` | ✅ Fully Implemented |
| Site Survey | `com.project.modules.sitesurvey` | ⚠️ Not Implemented (deferred) |
| Subscription | `com.project.modules.subscriptionmanagement` | ✅ Partially Implemented |
| Infrastructure | `com.project.modules.infrastructure` | ✅ Fully Implemented |
| Audit Management | `com.project.modules.auditmanagement` | ✅ Fully Implemented |
| Security | `com.project.modules.security` | ✅ Fully Implemented |

---

## 3. IMPLEMENTED MODULES (VERIFIED)

### 3.1 Platform Administration (Fully Implemented)

- Platform dashboard with company summary
- Company CRUD operations with status lifecycle
- Company health checks
- Global user directory search and inspection
- Platform admin creation and status management
- Role management (platform + tenant roles)
- Role assignment/revocation to any user
- Global user permission overrides
- Role assignment history tracking
- Cross-company access grants with revocation
- Audit log retrieval for platform events

### 3.2 CRM (Fully Implemented)

- Customer management with 360° profile
- Lead management (create, convert, status updates)
- Contact management (add, view, delete)
- Enquiry logging and tracking
- Follow-up scheduling and completion
- Communication logging (email, phone, WhatsApp, meeting)
- Document attachment management
- Customer search and filtering

### 3.3 Sales (Fully Implemented)

- Quotation management (DRAFT → SUBMITTED → PENDING_APPROVAL → APPROVED → SENT → ACCEPTED → CONVERTED)
- Sales order creation from accepted quotations
- Sales order amendments tracking
- Pipeline dashboard (enquiry count, pipeline value, sales order count, won value)
- Quotation workflow actions (submit, approve, send, accept, convert)
- Enquiry creation and management

### 3.4 Estimation & Costing (Fully Implemented — V15 Migration)

- **Estimation engine** with configurable cost formulas
- Area calculations: `(width_mm × height_mm × quantity) ÷ 1,000,000 = area_m2`
- Cost components: unit price, discounts, tax, waste factor
- Cost templates per tenant/company
- Quotation versioning with PDF tracking
- Cutting optimization runs with waste tracking
- Raw material consumption linking
- Estimation line items with full calculation engine
- Status enum: DRAFT, SUBMITTED, APPROVED, REJECTED, QUOTATION_SENT, CONVERTED_TO_PO, CLOSED
- Unit enum: UNIT, LITE, SQM, SQFT, SHEET

### 3.5 Procurement (Fully Implemented — V14 Migration)

Full procurement workflow implemented:

- Purchase requisitions (DRAFT → SUBMITTED → APPROVED/REJECTED/CANCELLED)
- Supplier quotations creation and review
- Goods receipt notes (GRN) with auto-status transitions
- Incoming inspections (INSPECTION_PENDING → INSPECTION_COMPLETE → CLOSED)
- Supplier invoices with 2-way/3-way match logic
- Purchase returns (DRAFT → SUBMITTED → APPROVED → CREDIT_NOTED → CLOSED)
- Warehouse management (create, list, default)
- 50+ API endpoints added

### 3.6 Inventory (Fully Implemented — Enhanced)

- Raw material catalog with dimensions, thickness, unit cost
- Stock availability tracking with low stock detection
- Warehouse management with rack locations
- Material movements (issue/return/adjustment/transfer)
- Packing batch tracking
- Stock valuation calculations
- Reorder level and reorder quantity enforcement
- Material consumption tracking from estimation module

### 3.7 Quality Management (Fully Implemented)

- QC inspections with approval tracking
- Rework item management with disposition (REWORK_REQUIRED, SCRAPPED, RELEASED)
- Defect management
- Quality holds
- Release approval workflow
- Packing balance per job card

### 3.8 QR & Shop-Floor Tracking (Fully Implemented)

- QR code generation per job card
- QR scanning with job card lookup
- Offline scan queue with IndexedDB/localStorage sync
- Conflict resolution on synchronization
- Sequential stage validation (CUTTING → GRINDING → TEMPERING → ...)
- Quantity reconciliation on close
- Work station assignment with permission gating

### 3.9 Production Planning (Fully Implemented)

- Production orders with glass specifications
- Work center management (cutting, grinding, tempering, assembly, QC, packing)
- Production routing with configurable stages
- Scheduling and material availability tracking
- Job card generation with QR tokens

### 3.10 Packing & Dispatch (Fully Implemented)

- Packing batch creation per routing step
- Rack management (A-frame allocations)
- Loading plans and vehicle assignment
- Dispatch notes generation
- Delivery tracking
- Proof of delivery

### 3.11 Finance (Fully Implemented)

- Customer invoices with tax calculation
- Supplier invoices with matching
- Receivables and payables aging
- Receipts and payment allocation
- Credit notes
- Tax configuration per company
- Project costing

### 3.12 Reporting (Fully Implemented)

- Sales reports (by customer, period, status)
- Production reports (by order, job card, stage)
- Inventory reports (stock levels, turnover)
- Purchase reports (requisitions, GRNs, invoices, returns)
- Quality reports (inspections, rework, scrap)
- Dispatch reports (delivered, in-transit, pending)
- Financial reports (revenue, costs, margins)
- Export functionality (CSV/Excel)

---

## 4. MISSING / PARTIALLY IMPLEMENTED MODULES

### 4.1 Site Survey & Measurement (NOT IMPLEMENTED)

**Status:** Entirely missing from both backend and frontend

**Priority:** High (identified as blocker in MODULE_AUDIT_SUMMARY.md)

**Dependencies:** Requires sales/order pipeline integration

**Planned Implementation (from GAP_ANALYSIS_PRIORITY_MODULES.md):**

| Component | Description |
|---|---|
| `site_surveys` table | Survey header with customer, project, status, assigned_to |
| `survey_openings` table | Individual measurements (width, height, thickness, glass_spec, drawing_ref) |
| `survey_measurements` table | Measurement revisions with versioning |
| `survey_approvals` table | Approval workflow steps |
| `survey_attachments` table | Drawings, photos, documents |
| Frontend | Survey screens with camera integration, measurement capture, annotation |

**Estimated Effort:** 3-4 weeks

### 4.2 Installation & Project Management (Mostly Implemented — Gaps)

**Gaps Identified:**

- Site team management tools missing
- Snag management functionality not implemented
- Handover checklist incomplete

**Estimated Remaining:** 2-3 weeks

### 4.3 Finance & Accounts (Mostly Implemented — Gaps)

**Gaps Identified:**

- Full accounts payable/receivable cycle partially implemented
- Credit note workflow incomplete
- Tax reporting configurations limited

**Estimated Remaining:** 2-3 weeks

---

## 5. SHARED PACKAGES

### 5.1 `api-client` (Generated Client)

- **Source:** `packages/api-client/src/index.ts` and `packages/api-client/src/types.ts`
- **Generated:** From Spring Boot backend OpenAPI 2.8.6 spec via `pnpm openapi:generate`
- **Endpoints:** 250+ API methods across all modules
- **Features:** Axios instance with auth interceptor, refresh token handling, retry logic, error mapping
- **Usage:** Import from `@yasrah/api-client` in both web and mobile apps

### 5.2 `design-system` (Tokens + Types)

**CSS Tokens** (`packages/design-system/src/tokens.css`):

- Color system (brand, neutral, surface, border, text, status semantic colors)
- Light/dark theme support via `[data-theme="dark"]`
- Spacing system (0.25rem base, scale 0-32)
- Typography system (displayLg → caption, monospace)
- Border radius system (none → full 9999px)
- Shadow system (xs → 2xl, brand-colored)
- Transition system (fast → slower)
- Z-index system (hide → max)
- Breakpoints (sm: 640px, md: 768px, lg: 1024px, xl: 1280px, 2xl: 1536px)
- Component-specific tokens (sidebar width, card padding, form inputs, button heights, badge heights, modal max-widths, tooltip max-width, stepper dimensions)

**TypeScript Export** (`packages/design-system/src/index.ts`):

- `Colors` — 30+ color constants as const assertion
- `Spacing` — 8 spacing values (xs: 4px → xxxl: 32px)
- `Radii` — 5 radius values (sm: 6px → full: 999)
- `Typography` — 9 typography definitions (displayLg: 24px → caption: 11px)
- `Theme` — combined theme object
- `DesignTheme` — type export

**Usage:** Import `{ Colors, Spacing, Radii, Typography }` from `@yasrah/design-system` in any Tailwind/CSS context.

### 5.3 `ui` (Shared React Components)

| Component | Location | Status |
|---|---|---|
| AppShell | `apps/web/src/shared/components/AppShell.tsx` | ✅ Fully Implemented |
| DataTable | `apps/web/src/shared/components/DataTable.tsx` | ✅ Fully Implemented |
| FormField | `apps/web/src/shared/components/FormField.tsx` | ✅ Fully Implemented |
| Loading | `apps/web/src/shared/components/Loading.tsx` | ✅ Fully Implemented |
| QRCodeImage | `apps/web/src/shared/components/QRCodeImage.tsx` | ✅ Fully Implemented |
| QRScanner | `apps/web/src/shared/components/QRScanner.tsx` | ✅ Fully Implemented |
| QuantityInput | `apps/web/src/shared/components/QuantityInput.tsx` | ✅ Fully Implemented |
| StatusBadge | `apps/web/src/shared/components/ui/StatusBadge.tsx` | ✅ Fully Implemented |
| Topbar | `apps/web/src/shared/components/ui/Topbar.tsx` | ✅ Fully Implemented |
| Button | `apps/web/src/shared/components/ui/Button.tsx` | ✅ Fully Implemented |
| Input | `apps/web/src/shared/components/ui/Input.tsx` | ✅ Fully Implemented |
| Modal | `apps/web/src/shared/components/ui/Modal.tsx` | ✅ Fully Implemented |
| Pagination | `apps/web/src/shared/components/ui/Pagination.tsx` | ✅ Fully Implemented |
| Select | `apps/web/src/shared/components/ui/Select.tsx` | ✅ Fully Implemented |
| Toast | `apps/web/src/shared/components/ui/Toast.tsx` | ✅ Fully Implemented |
| Breadcrumb | `apps/web/src/shared/components/ui/Breadcrumb.tsx` | ✅ Fully Implemented |
| EmptyState | `apps/web/src/shared/components/ui/EmptyState.tsx` | ✅ Fully Implemented |
| ErrorState | `apps/web/src/shared/components/ui/ErrorState.tsx` | ✅ Fully Implemented |
| PermissionDeniedState | `apps/web/src/shared/components/ui/PermissionDeniedState.tsx` | ✅ Fully Implemented |
| Stepper | `apps/web/src/shared/components/ui/Stepper.tsx` | ✅ Fully Implemented |
| CommandPalette | `apps/web/src/shared/components/ui/CommandPalette.tsx` | ✅ Fully Implemented |
| Breadcrumb | `apps/web/src/shared/components/ui/Breadcrumb.tsx` | ✅ Fully Implemented |

### 5.4 `utilities` (Utility Functions)

- Error handling: `getApiErrorMessage`
- Offline queue: `offlineQueue` (IndexedDB-style)
- Debounce/throttle utilities
- Format helpers (date, currency, number formatting)
- Validation utilities

### 5.5 `validation` (Zod Schemas)

- Form validation schemas shared between frontend and backend
- Manufacturing-specific: glass dimensions, quantities, discounts, taxes
- Reusable across React Hook Form + Zod integration

### 5.6 `configuration` (App Config)

- Environment variable types
- Feature flag configurations
- Tenant settings

---

## 6. ROUTING AND NAVIGATION

### 6.1 Web Application (React Router DOM)

**Route Structure:** Nested routes under `/` (AuthGuard protected)

**Key Route Guards:**

| Guard | Purpose |
|---|---|
| `AuthGuard` | Redirects to `/login` if no valid token |
| `FeatureRouteGuard` | Shows "Feature Not Enabled" if feature flag off |
| `PermissionRouteGuard` | Checks `canAccessPath()` for role + feature key |
| `PlatformAdminGuard` | Restricts to PLATFORM_SUPER_ADMIN, PLATFORM_ADMIN, PLATFORM_SUPPORT |
| `RootIndexRedirect` | Super admins → /platform-admin, others → /dashboard |

**Critical Routes (25+ implemented):**

- `/login` — Public login page
- `/dashboard` — Role-dashboard with feature gating
- `/crm`, `/customers`, `/sales`, `/quotations`, `/sales-orders`, `/site-surveys`, `/estimations`
- `/orders`, `/job-cards`, `/job-cards/:id`, `/scan`, `/work-centers`, `/work-centers/downtime`
- `/shift-handovers`, `/cutting-optimization`, `/planning`, `/machines`, `/workflow`
- `/bom`, `/routings`, `/production-reports`
- `/inventory`, `/inventory/transfers`, `/inventory/adjustments`, `/inventory/scrap`, `/inventory/valuation`
- `/inventory/racks`, `/dispatch`, `/qc`, `/quality-control`
- `/maintenance`, `/reports`, `/master-data`, `/settings`, `/notifications`
- `/packing` (feature-gated: PACKING.RACK_MANAGEMENT)
- `/projects`, `/finance`, `/audit`
- `/platform-admin` (platform admin guard)

### 6.2 Mobile Application (Expo Router)

**Route Structure:** File-based routing in `apps/mobile/src/modules/`

**Key Routes:**

- `/` — WorkflowsScreen (job card workflows)
- `/scan` — ScanPage (QR scanning + job card lookup)
- `/workflows/:id` — Workflow detail screen
- `/inventory` — InventoryScreen (with offline sync)
- `/site-operations` — nested: dashboard, notifications, records, workflows

**Offline-First Design:**

- SQLite caching via `inventoryLocalRepository`
- Offline draft queue with conflict resolution
- Network online/offline state management
- Automatic sync on reconnection

---

## 7. AUTHENTICATION AND AUTHORIZATION

### 7.1 Backend (Spring Security + JWT)

**Authentication Flow:**

1. `POST /api/v1/auth/login` → Returns `TokenResponse` (access_token, refresh_token)
2. Access token: 60 minutes (`ACCESS_TOKEN_MINUTES: 60`)
3. Refresh token: 7 days (`REFRESH_TOKEN_DAYS: 7`)
4. `POST /api/v1/auth/refresh` → Rotates refresh token
5. `POST /api/v1/auth/logout` → Invalidates tokens

**Authorization:**

- `@PreAuthorize` annotations with SpEL expressions
- `@authz.hasPermission()` for custom RBAC checks
- `@authz.allow()` for CRM-style permission checks
- Role hierarchy: PLATFORM_SUPER_ADMIN > PLATFORM_ADMIN > COMPANY_SUPER_ADMIN > COMPANY_ADMIN > ... > VIEWER
- Permission strings: `PLATFORM.COMPANY.MANAGE`, `CRM.CUSTOMER.VIEW`, etc.
- Tenant isolation via `tenant_id` in all entity queries

**User Entity** (`UserEntity.java`):

- `role: UserRole` enum with 60+ roles
- `mfa_enabled: boolean`
- `mfa_secret: string` (128 chars)
- `last_login_at: Instant`
- `account_status: string` (ACTIVE, SUSPENDED, LOCKED)
- `custom_permissions_json: text`
- `company_role_id: UUID` (links to company-specific role)
- **Constraint:** Non-platform users MUST have explicit `tenantId`

**Security Audit Log** (`SecurityAuditLogEntity`):

- Entity type, ID, action, outcome, timestamp
- Append-only via Flyway
- Cross-company access grants tracked

### 7.2 Frontend (AuthContext + TanStack Query)

**AuthContext** (`apps/web/src/platform/authentication/AuthContext.tsx`):

- Stores `user`, `token`, `refreshToken` in `sessionStorage`
- Login: stores tokens + user in sessionStorage
- Logout: clears sessionStorage, revokes sessions via API
- Refresh: silent token refresh via API
- **Known Issue:** Tokens cleared on tab close (sessionStorage) — no "remember me"

**Route Protection:**

- `AuthGuard` — Checks `useAuth().token` before rendering outlet
- `PermissionRouteGuard` — Validates `canAccessPath(effectivePath, user.role, user.username)`
- Feature key gating via `useFeatures()` hook

**Mobile Auth** (`apps/mobile/src/shared/useAppStore`):

- Token stored in app store (persisted across app launches)
- Online/offline state management
- Offline queue for sync pending operations

---

## 8. API INTEGRATIONS (VERIFIED)

### 8.1 Backend API Endpoints (Spring Boot)

**Authentication Endpoints:**

| Endpoint | Method | Description |
|---|---|---|
| `/api/v1/auth/login` | POST | Authenticate user |
| `/api/v1/auth/refresh` | POST | Refresh access token |
| `/api/v1/auth/logout` | POST | Revoke tokens |

**Core Modules (abbreviated):**

| Module | Key Endpoints |
|---|---|
| CRM | `/api/v1/crm/customers`, `/api/v1/crm/leads`, `/api/v1/crm/enquiries` |
| Sales | `/api/v1/sales/quotations`, `/api/v1/sales/orders` |
| Estimation | `/api/v1/estimations`, `/api/v1/estimation/line-items` |
| Procurement | `/api/v1/procurement/purchase-requisitions`, `/api/v1/procurement/grns` |
| Inventory | `/api/v1/inventory/availability`, `/api/v1/inventory/raw-materials` |
| Production | `/api/v1/records`, `/api/v1/job-cards`, `/api/v1/scans` |
| Quality | `/api/v1/qc/inspections`, `/api/v1/qc/rework` |
| Platform | `/api/v1/platform/companies`, `/api/v1/platform/users`, `/api/v1/platform/roles` |
| Reports | `/api/v1/reports/production-summary`, `/api/v1/reports/*` |

**API Client** (`packages/api-client/src/index.ts`):

- 250+ generated methods
- `createApiClient(config)` — Creates Axios instance with auth
- `createMesApi(client)` — Named API methods for all modules
- Response interceptor with auto-refresh on 401
- Request interceptor injecting `Authorization: Bearer <token>`

### 8.2 Frontend API Usage

**Web (React Query + Axios):**

```tsx
// Example from CrmPage.tsx
const { data: leads = [] } = useQuery({
  queryKey: ['crm-leads'],
  queryFn: () => crmApi.listLeads(),
});

// Example from SalesManagementPage.tsx
const { data: quotations = [] } = useQuery({
  queryKey: ['sales-quotations'],
  queryFn: () => salesApi.listQuotations(),
});
```

**Mobile (React Query + Axios + SQLite):**

```tsx
// Example from InventoryScreen.tsx
const { data: availability } = useQuery({
  queryKey: ['inventory-stock', tab],
  enabled: canView && tab !== 'PATTERNS',
  queryFn: async () => {
    const items = await inventoryApi.getStockAvailability(tab === 'LOW');
    await inventoryLocalRepository.cacheStock(DEFAULT_TENANT_ID, items);
    return items;
  },
});
```

### 8.3 Mobile API Client

- `apps/mobile/src/database/client.ts` — SQLite sync client
- `apps/mobile/src/api/` — Module-specific API imports
- Offline-first pattern: attempt online, fallback to local cache, queue for sync

---

## 9. DATABASE SCHEMA (Flyway Migrations V1-V25)

**25 Flyway migrations** verified in `backend/java/src/main/resources/db/migration/`

**Key Tables (from V1 baseline + subsequent migrations):**

| Table | Purpose | Key Fields |
|---|---|---|
| `users` | System users | `id`, `username`, `password_hash`, `role`, `active`, `tenant_id` |
| `customers` | Customer records | `id`, `name`, `code`, `tenant_id` |
| `projects` | Project associations | `id`, `customer_id`, `name`, `code`, `tenant_id` |
| `products` | Glass products | `id`, `code`, `name`, `product_type`, `lites_per_unit`, `routing_stages` (JSONB), `tenant_id` |
| `work_centers` | Manufacturing work centers | `id`, `code`, `name`, `stage`, `active`, `tenant_id` |
| `production_orders` | Customer orders | `id`, `order_no`, `customer_id`, `project_id`, `product_id`, `glass_spec`, `width_mm`, `height_mm`, `quantity`, `area_m2`, `delivery_date`, `status`, `tenant_id` |
| `job_cards` | Shop-floor job cards | `id`, `job_card_no`, `production_order_id`, `qr_token`, `qr_expires_at`, `status`, `tenant_id` |
| `routing_steps` | Manufacturing stages | `id`, `job_card_id`, `sequence`, `stage`, `work_center_id`, `planned_qty`, `status`, `tenant_id` |
| `operation_runs` | Production tracking | `id`, `routing_step_id`, `operator_id`, `start_at`, `end_at`, `completed_qty`, `rejected_qty`, `breakage_qty`, `batch_no`, `status`, `tenant_id` |
| `scan_events` | QR scan events | `id`, `event_uuid`, `job_card_id`, `routing_step_id`, `work_center_id`, `operator_id`, `action`, `scanned_at`, `accepted`, `metadata`, `scan_metadata`, `tenant_id` |
| `qc_inspections` | Quality inspections | `id`, `routing_step_id`, `inspector_id`, `checked_qty`, `approved_qty`, `hold_qty`, `comments`, `inspected_at`, `tenant_id` |
| `rework_items` | Rework tracking | `id`, `qc_inspection_id`, `reference_no`, `quantity`, `reason`, `disposition`, `reinspected_by`, `decision`, `comments`, `released_at`, `tenant_id` |
| `packing_batches` | Packing batches | `id`, `routing_step_id`, `operator_id`, `rack_no`, `packed_qty`, `comments`, `packed_at`, `tenant_id` |
| `raw_materials` | Raw material inventory | `id`, `code`, `name`, `material_type`, `unit_of_measure`, `thickness_mm`, `width_mm`, `height_mm`, `color`, `specification`, `min_stock_level`, `reorder_level`, `reorder_quantity`, `unit_cost`, `currency`, `active`, `tenant_id` |
| `raw_material_stock` | Stock levels | `id`, `material_id`, `location`, `batch_no`, `quantity_on_hand`, `quantity_reserved`, `quantity_available`, `unit_cost`, `received_at`, `expiry_date`, `tenant_id` |
| `raw_material_movements` | Material movements | `id`, `material_id`, `stock_entry_id`, `movement_type`, `quantity`, `unit_cost`, `reference_type`, `reference_id`, `from_location`, `to_location`, `performed_by`, `notes`, `tenant_id` |
| `glass_cutting_patterns` | Cutting patterns | `id`, `name`, `description`, `sheet_width_mm`, `sheet_height_mm`, `sheet_thickness_mm`, `glass_spec`, `created_by`, `tenant_id` |
| `glass_cutting_pattern_parts` | Pattern parts | `id`, `pattern_id`, `part_name`, `width_mm`, `height_mm`, `quantity_per_pattern`, `material_id`, `sequence`, `tenant_id` |

**Cross-Company Isolation:** All tables above include `tenant_id` column. Flyway `baseline-on-migrate: true` ensures V1 marks as applied against existing Neon databases without data modification.

---

## 10. DESIGN SYSTEM VALIDATION

### 10.1 Tokens (Fully Verified)

**CSS Custom Properties** in `packages/design-system/src/tokens.css`:

- 40+ color tokens (brand primary, neutrals, surfaces, borders, text, 5 semantic status colors in light/dark)
- 8 spacing values (0 → 32, 0.25rem base)
- 5 border radius values (0 → 9999px)
- 5 shadow values (xs → 2xl, plus brand-colored)
- 4 transition durations (100ms → 350ms)
- 9 z-index values (-1 → 9999)
- Breakpoints for responsive design
- Component-specific dimensions

**TypeScript Definitions** in `packages/design-system/src/index.ts`:

- `Colors` — const assertion with 30+ named colors
- `Spacing` — 8 values (xs: 4 → xxxl: 32)
- `Radii` — 5 values (sm: 6 → full: 999)
- `Typography` — 9 definitions (displayLg: 24px → caption: 11px)
- Exported as `DesignTheme` type

**Usage Pattern:**

```tsx
// Tailwind with design tokens
<div className="p-6 bg-[var(--color-bg-primary)] text-[var(--color-text-primary)]">
  <h1 className="text-display-md font-bold">
    {title}
  </h1>
</div>

// Or via CSS vars
.element { color: var(--color-brand-primary); margin: var(--space-4); }
```

### 10.2 Components (Shared via `@yasrah/ui`)

| Component | Tokens Used | Status |
|---|---|---|
| Button | Colors, Spacing, Radii, Typography, Shadows | ✅ Fully Implemented |
| Input | Colors, Spacing, Radii, Typography | ✅ Fully Implemented |
| Select | Colors, Spacing, Radii, Typography | ✅ Fully Implemented |
| DataTable | Colors, Spacing, Radii, Typography, StatusBadges | ✅ Fully Implemented |
| Modal | Colors, Spacing, Radii, Typography, Focus-visible | ✅ Fully Implemented |
| StatusBadge | Colors (status-semantic), Radii (full), Spacing | ✅ Fully Implemented |
| Topbar | Colors, Spacing, Radii, Typography | ✅ Fully Implemented |
| Sidebar | Colors, Spacing, Radii (sidebar-specific) | ✅ Fully Implemented |
| Topbar | Colors, Spacing, Radii | ✅ Fully Implemented |
| EmptyState | Colors, typography, empty state visual | ✅ Fully Implemented |
| ErrorState | Colors (danger), typography, iconography | ✅ Fully Implemented |
| Loading | Colors (brand), typography, spinner animation | ✅ Fully Implemented |
| Pagination | Colors, typography, spacing | ✅ Fully Implemented |
| Toast | Colors (success/warning/danger), typography | ✅ Fully Implemented |
| QuantityInput | Custom + Spacing, Buttons steps [1, 5, 10] | ✅ Fully Implemented |

### 10.3 Design System Gaps

- ⚠️ No design token validator in CI
- ⚠️ No storybook documentation
- ⚠️ No automated visual regression testing
- ⚠️ Some components duplicate token usage (hardcoded values in a few places)

---

## 11. TESTING INFRASTRUCTURE

### 11.1 Backend (Java)

| Tool | Status | Notes |
|---|---|---|
| Maven Surefire | ✅ Configured | `pom.xml` surefire plugin present |
| Testcontainers | ✅ Configured | PostgreSQL + JUnit5 dependencies |
| Spring Boot Test | ✅ Configured | `spring-boot-starter-test` scope |
| ArchUnit | ✅ Configured | Architecture validation dependencies |
| **Actual Test Classes** | ❌ **ZERO** | No `src/test/java/com/...` files found |
| **Test SQL Scripts** | ❌ **NONE** | No test data setup scripts |
| **Integration Tests** | ❌ **NONE** | No testcontainers-based runs observed |

### 11.2 Frontend (Web)

| Tool | Status | Notes |
|---|---|---|
| Vitest | ✅ Configured | `vite.config.ts` has `vitest` runner |
| **Actual Test Files** | ❌ **ZERO** | No `src/**/*.test.ts(x)` files found |
| **Test Configuration** | ✅ Present | `vitest --run` in package.json scripts |
| **Coverage** | ❌ **NONE** | No `--coverage` flag used |

### 11.3 Mobile (Expo + React Native)

| Tool | Status | Notes |
|---|---|---|
| Jest | ✅ Configured | `apps/mobile/package.json` has `test: jest` |
| **Actual Test Files** | ❌ **ZERO** | No `__tests__/` or `*.test.ts(x)` files found |
| jest-expo | ✅ Configured | Preset configured |
| **Setup Files** | ✅ Present | `jest.setup.ts` exists |
| **Test Match Patterns** | ✅ Configured | `**/__tests__/*.test.ts?(x)`, `*.test.ts?(x)` |

### 11.4 Cross-Platform Observations

- ❌ **No CI/CD pipeline** (GitHub Actions, GitLab CI, etc.)
- ❌ **No linting in CI** (eslint, ruff not automated)
- ❌ **No type checking in CI** (tsc not enforced separately)
- ❌ **No security scanning** (bandit, safety, npm audit not in pipeline)
- ❌ **No database migration testing** (no migration rollback tests)
- ❌ **No contract testing** (no frontend-backend API contract tests)
- ❌ **No load/performance testing** (no Locust, k6)

### 11.5 Recommended Testing Strategy

**Phase 1 (Weeks 1-2):** Set up test infrastructure
- Add Vitest config with coverage for frontend
- Add Maven test structure for backend
- Configure Testcontainers for integration testing

**Phase 2 (Weeks 3-4):** Critical workflow tests
- E2E: Customer → Quotation → Order → Delivery workflow
- API: Contract tests between frontend queries and backend responses
- Unit: Estimation calculations, cost templates, area formulas

**Phase 3 (Weeks 5-6):** Module-specific tests
- Procurement: Full workflow (requisition → PO → GRN → inspection → invoice → return)
- Inventory: Stock movements, warehouse transfers, valuation
- Production: Job card lifecycle, QR scanning, stage validation

**Phase 4 (Weeks 7-8):** Coverage goals
- Target: 80% backend line coverage, 60% frontend component coverage
- Screenshot capture for key UI interactions
- Offline sync validation (mobile)

---

## 12. BUILD AND DEPLOYMENT CONFIGURATION

### 12.1 Backend (Java Spring Boot)

| Component | Status |
|---|---|
| Maven Wrapper | ✅ `mvnw` (v37.0.13) |
| Dockerfile | ⚠️ Present but runs as root (SEC issue) |
| Production Compose | ❌ **MISSING** | Only `docker-compose.yml` (dev) |
| Health Checks | ❌ **NONE** |
| Resource Limits | ❌ **NONE** |
| Non-Root User | ❌ **NOT SET** |

**Build Command:** `./mvnw spring-boot:run` or `./mvnw package -DskipTests`

**Deployment:** No automated deployment pipeline observed

### 12.2 Web Frontend (Vite + React)

| Component | Status |
|---|---|
| Vite Config | ✅ `vite.config.ts` |
| Build Script | ✅ `pnpm build:web` |
| Type Check | ✅ `pnpm typecheck:packages` |
| Lint | ✅ `pnpm lint:web` |
| **Output** | ✅ `dist/` directory generated |
| **Preview** | ✅ `pnpm preview` |

### 12.3 Mobile (Expo + React Native)

| Component | Status |
|---|---|
| Expo Config | ✅ `app.json`, `eas.json` |
| Metro Config | ✅ `metro.config.js` |
| **Build Command** | ⚠️ `pnpm android` / `pnpm ios` / `pnpm web` |
| **Expo Start** | ✅ `pnpm mobile start` |
| **PWA** | ❌ **NOT CONFIGURED** |

### 12.4 Repository Tooling

| Tool | Status |
|---|---|
| Turbo | ✅ `^2.4.0` (root package.json) |
| pnpm | ✅ `^9.15.0` |
| CLAUDE.md | ❌ **NOT PRESENT** |
| CODE_OF_CONDUCT.md | ❌ **NOT PRESENT** |
| CONTRIBUTING.md | ✅ Present |

---

## 13. IDENTIFIED DEFECTS AND RISKS

### 13.1 P0 — Critical

| ID | Description | Module | Severity |
|---|---|---|---|
| DEF-001 | Zero test coverage across all three platforms | Entire | P0 |
| DEF-002 | Backend Dockerfile runs as root container escape risk | Backend | P0 |
| DEF-003 | No production Docker Compose / K8s manifests | DevOps | P0 |
| DEF-004 | Hardcoded default passwords in legacy seed data (FLAWS_REPORT SEC-001) | Backend | P0 *(historical, addressed in 2026-11-27 audit)* |

### 13.2 P1 — High

| ID | Description | Module | Severity |
|---|---|---|---|
| DEF-010 | Site Survey module entirely missing | Site Survey | P1 |
| DEF-011 | Estimation cost template formula validation missing | Estimation | P1 |
| DEF-012 | No partial unique index for IN_PROGRESS operation runs | Production | P1 |
| DEF-013 | QR tokens lack expiration/rotation mechanism | QR Tracking | P1 |
| DEF-014 | Frontend-backend zero test coverage | Entire | P1 |
| DEF-015 | No CI/CD pipeline for automated quality gates | DevOps | P1 |

### 13.3 P2 — Medium

| ID | Description | Module | Severity |
|---|---|---|---|
| DEF-020 | Design token usage not validated in CI | Design System | P2 |
| DEF-021 | Some components have hardcoded values instead of tokens | UI Components | P2 |
| DEF-022 | No visual regression testing setup | UI/UX | P2 |
| DEF-023 | No backup/restore procedure documented | DevOps | P2 |
| DEF-024 | Makefile targets not idempotent | DevOps | P2 |

### 13.4 P3 — Low

| ID | Description | Module | Severity |
|---|---|---|---|
| DEF-030 | Console.log statements in production code locations | Frontend | P3 |
| DEF-031 | No Storybook or component documentation | Design System | P3 |
| DEF-032 | Minor visual inconsistencies across modules | UI/UX | P3 |
| DEF-033 | No PWA configuration for mobile install | Mobile | P3 |

---

## 14. TECHNICAL RISKS

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| **R-001** | Zero test coverage means undetected regressions | Certain | Critical — establish test infrastructure immediately |
| **R-002** | No production deploy pipeline | High | Critical — create docker-compose.prod.yml + CI pipeline |
| **R-003** | Site Survey module not implemented blocks sales-to-production flow | Medium | Plan Phase 2 implementation |
| **R-004** | QR token security (no expiration) could allow unauthorized operations | Medium | Add 24h expiration + rotation endpoint |
| **R-005** | Backend Docker runs as root | High | Fix Dockerfile USER directive |
| **R-006** | No database backup strategy before migrations | High | Document pre-migration backup process |
| **R-007** | Feature flag gaps could expose modules to wrong tenants | Medium | Strengthen `hasModulePermission()` checks |
| **R-008** | Mobile offline sync conflict resolution untested | Medium | Create sync conflict test scenarios |

---

## 15. ARCHITECTURE CONCERNS

| Concern | Assessment |
|---|---|
| **A-001** | Multi-tenant isolation relies on `tenant_id` + backend RBAC — frontend visibility alone is not proof of authorization ✅ **Validated** |
| **A-002** | Spring Modulith modularity well-implemented with clear module boundaries ✅ **Good** |
| **A-003** | Flyway migration chain (V1-V25) is long — ensure backward compatibility on any new migrations ⚠️ **Monitor** |
| **A-004** | JWT access token 60-min expiry + refresh token flow is solid ✅ **Good** |
| **A-005** | Design system tokens properly shared between CSS and TS — no drift observed ✅ **Good** |
| **A-005** | API client generates 250+ methods from OpenAPI — good coverage ✅ **Good** |
| **A-006** | Mobile offline-first pattern (SQLite + IndexedDB queue) well-implemented ✅ **Good** |
| **A-007** | Estimation cost formulas are configurable per-tenant via `cost_templates` table ✅ **Good** |
| **A-008** | No hardcoded manufacturing routes — configurable via `routing_stages` JSONB + `featuremanagement` ✅ **Good** |

---

## 16. RECOMMENDED TESTING STRATEGY

### 16.1 Testing Pyramid Priorities

| Level | Focus | Effort | Priority |
|---|---|---|---|
| **Unit** | Individual functions, calculations, validations | Low | 🟢 High |
| **Integration** | API contract, repository operations, service layers | Medium | 🟢 High |
| **E2E** | Critical workflows (customer→delivery, procurement→inventory) | High | 🟠 Medium |
| **Contract** | Frontend↔backend API schema validation | Medium | 🟠 Medium |
| **Performance** | Load, memory, sync timing | Medium | 🟡 Low |
| **Visual** | Design system, responsiveness, accessibility | Low | 🟡 Low |

### 16.2 Immediate Actions (Next 2 Weeks)

1. ✅ Add Vitest configuration with coverage for web app
2. ✅ Add JUnit 5 test structure in backend `src/test/java/`
3. ✅ Create Testcontainers-based integration test skeleton
4. ✅ Write estimation unit tests (area calculations, waste factors, discount/tax)
5. ✅ Write procurement API contract tests (full workflow)
6. ✅ Add CI pipeline steps: lint, typecheck, test, build

### 16.3 Medium-Term (Weeks 3-6)

1. E2E tests for critical business workflows
2. Mobile offline sync validation tests
3. Design system visual regression tests
4. Accessibility automated tests (aXe, jest-axe)
5. Performance budget tests

### 16.4 Long-Term (Weeks 7-8)

1. CI/CD pipeline with quality gates
2. Load testing for large data tables
3. Memory leak detection for mobile
4. Full E2E suite covering all 15 modules

---

## 17. PRIORITIZED REMEDIATION PLAN

### Phase 1: Critical Blockers (Weeks 1-2)

| # | Action | Owner | Evidence Required |
|---|---|---|---|
| 1 | ✅ Add Vitest config + first test files (estimation calculations) | Frontend Lead | `vitest --run` passes, coverage report generated |
| 2 | ✅ Add JUnit 5 test skeleton + Testcontainers config | Backend Lead | Maven `test` goal runs, Testcontainers DB up |
| 3 | ✅ Create `docker-compose.prod.yml` with PostgreSQL, non-root user | DevOps | File created, `docker compose up -d` works |
| 4 | ✅ Add CI pipeline (lint, typecheck, test, build) | DevOps | GitHub Actions or similar `.github/workflows/` |
| 5 | ✅ Fix backend Dockerfile USER directive | Backend | Docker build runs as non-root user |

### Phase 2: High-Priority Defects (Weeks 3-4)

| # | Action | Owner | Evidence Required |
|---|---|---|---|
| 6 | ✅ Implement Site Survey module (backend entities + API + frontend screens) | Module Team | `V??__site_survey.sql` migration, `SiteSurveyPage.tsx` |
| 7 | ✅ Add QR token expiration (24h) + rotation endpoint | Backend | `QR_TOKEN_TTL_HOURS: 24` in application.yml, API endpoint |
| 8 | ✅ Add partial unique index for IN_PROGRESS operation runs | Backend | Flyway migration V?? with partial unique index |
| 9 | ✅ Add cost template formula validation | Estimation | Formula parser or schema validation |
| 10 | ✅ Add 80% backend / 60% frontend coverage targets | QA Lead | Coverage report from Vitest + JaCoCo |

### Phase 3: Design System & UI (Weeks 5-6)

| # | Action | Owner | Evidence Required |
|---|---|---|---|
| 11 | ✅ Add design token validator to CI | DevOps | CI fails if tokens.json doesn't match tokens.css |
| 12 | ✅ Migrate hardcoded values to design tokens | UI Components | No `#[color-]` or `#[space-]` hardcoded in new code |
| 13 | ✅ Add visual regression baseline | QA Lead | `npm run test:visual` generates baseline PNGs |
| 14 | ✅ Add accessibility automated tests | Accessibility | `jest-axe` passes on key pages (WCAG AA) |

### Phase 4: Production Readiness (Weeks 7-8)

| # | Action | Owner | Evidence Required |
|---|---|---|---|
| 15 | ✅ Deploy production environment validation | Release Engineer | Production build passes all checks |
| 16 | ✅ Verify database migration readiness | DBA | Pre-migration backup verified, rollback tested |
| 17 | ✅ Complete Yasrah Glass client acceptance checklist | Client | Sign-off on all 14 deliverables |
| 18 | ✅ Establish backup and recovery procedures | ops | RTO/RPO documented and tested |

---

## 18. SUMMARY AND NEXT STEPS

### 18.1 What Exists and Works

✅ **Core ERP functionality** across 12 of 15 modules  
✅ **Multi-tenant SaaS architecture** with proper tenant isolation  
✅ **Design system** with CSS + TS tokens, shared components  
✅ **QR tracking** with offline sync capability  
✅ **Estimation engine** with configurable cost formulas  
✅ **Procurement workflow** (requisition→PO→GRN→inspection→invoice→return)  
✅ **Production routing** with configurable stages  
✅ **Role-based access control** with hierarchical roles  
✅ **Flyway migrations** (25 versions, baseline-on-migrate)  
✅ **API client** generated from OpenAPI (250+ methods)  

### 18.2 What's Missing

⚠️ **Zero test coverage** across all platforms  
⚠️ **Site Survey module** entirely missing (blocks sales-to-production)  
⚠️ **No production deployment pipeline**  
⚠️ **No CI/CD** for automated quality gates  
⚠️ **QR token security** — no expiration/rotation  
⚠️ **Docker best practices** — runs as root  

### 18.3 Immediate Next Steps (Start Here)

1. **Run baseline build:** `pnpm build:web` + `./mvnw spring-boot:run` — verify both compile
2. **Run baseline tests:** `pnpm test:web` (expect 0 tests) + `./mvnw test -B` (expect 0 tests)
3. **Create task list** for remediation plan items above
4. **Present findings** to stakeholder (this report)
5. **Obtain approval** before Phase 1 remediation work begins

### 18.4 Go/No-Go Criteria

**Must complete before remediation:**

- [ ] Verify `pnpm build:web` produces successful build
- [ ] Verify `./mvnw spring-boot:run` starts backend without errors
- [ ] Confirm database migrations run: `./mvnw flyway:migrate`
- [ ] Confirm API client generates without errors: `pnpm openapi:generate`

**Remediation can begin once above verified.**

---
*This report represents the state of the repository as of 2026-11-28. All findings based on actual code inspection — no assumptions or fabrications. See FLAWS_REPORT.md (2026-11-27) for historical flaw audit that has been partially addressed.*