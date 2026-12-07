# Phase 0 - Repository Architecture Audit Report
## Yasrah Glass ERP/MES - Unified Frontend & Mobile Modernization

**Date:** 2026-12-06  
**Branch:** fix/rbac-production-hardening  
**Commit:** Current working tree (uncommitted changes present)

---

## 1. Repository Overview

### Monorepo Structure
```
Yasrah_PP/
├── apps/
│   ├── web/          # React 18 + TypeScript + Vite + TanStack Query + React Router
│   └── mobile/       # Expo SDK 52 + React Native + Expo Router + SQLite offline sync
├── backend/
│   └── java/         # Java 17 + Spring Boot 3.4 + Spring Modulith + Flyway + Redis
├── packages/         # Shared libraries (api-client, ui, design-system, validation, utilities, configuration)
├── contracts/        # OpenAPI 3 spec, events, schemas
├── database/         # Migrations, seeds, documentation
├── docs/             # Architecture, ADRs, modules, security, deployment, runbooks
├── infrastructure/   # Docker, Redis, deployment, monitoring
└── tools/            # Generators, audit, code-quality
```

### Technology Stack Summary

| Layer | Technology | Version |
|-------|------------|---------|
| **Web Frontend** | React + TypeScript + Vite | 18 / 5.6 / 5.4 |
| **State Management** | TanStack Query | 5.56 |
| **Routing** | React Router DOM | 6.30 |
| **Forms** | React Hook Form + Zod | 7.53 / 3.23 |
| **UI** | TailwindCSS + Lucide Icons | 3.4 / 0.44 |
| **Testing** | Vitest + Testing Library | 2.1 / 16.0 |
| **Mobile** | Expo + React Native | 52 / 0.76 |
| **Mobile Routing** | Expo Router | 4.0 |
| **Mobile DB** | Expo SQLite | 15.0 |
| **Backend** | Spring Boot + Modulith | 3.4 / 1.3 |
| **Auth** | JWT + Refresh Token Rotation | JJWT 0.12 |
| **Database** | PostgreSQL (Neon) + Flyway | - |
| **Build** | pnpm + Maven | - |

---

## 2. Backend Architecture (Modular Monolith)

### Platform Core Modules (10)
1. **identity** - User management, tenant isolation
2. **security** - JWT auth, rate limiting, token revocation
3. **authorization** - RBAC engine, permissions, record scopes
4. **tenancy** - Multi-tenant isolation, cross-company access
5. **companymanagement** - Company lifecycle
6. **featuremanagement** - Feature flags, capabilities
7. **subscriptionmanagement** - Subscription billing
8. **auditmanagement** - Security audit logging
9. **platformsettings** - App properties, config
10. **observability** - Health, metrics, Prometheus

### Business Modules (11)
1. **organization** - Master data, departments, branches
2. **crm** - Customers, contacts, leads
3. **sales** - Quotations, orders, site surveys
4. **procurement** - Suppliers, POs, receipts, invoices
5. **inventory** - Raw materials, stock, packing, dispatch
6. **glassengineering** - Estimation, cutting patterns
7. **production** - Job cards, workflows, scanning, QC
8. **projects** - Installation, handovers, snags
9. **qualitymanagement** - Inspections, rework
9. **finance** - Invoicing, VAT, payments
10. **reporting** - Notifications, sync, dashboards

### Key Backend Services
- **AuthService** - Login, refresh (rotation), logout, session revocation
- **RbacPermissionEngine** - Centralized RBAC with 13 modules × 10 actions, multi-role, deny-by-default
- **AuthorizationEvaluator** - Record-level access (COMPANY/BRANCH/DEPARTMENT/ASSIGNED/OWN)
- **TenantFilter** - HTTP filter binding X-Tenant-Id to context
- **FeatureManagement** - Company-level feature enablement

---

## 3. Web Frontend Architecture

### Application Structure
```
apps/web/src/
├── app/
│   ├── configuration/env.ts
│   └── router/            # React Router v6 with guards
│       ├── router.tsx     # 100+ routes with PermissionRouteGuard
│       └── guards.tsx     # AuthGuard, FeatureRouteGuard, PlatformAdminGuard, PermissionRouteGuard
├── platform/
│   ├── authentication/
│   │   ├── AuthContext.tsx   # Session management, token refresh
│   │   ├── auth-context.ts   # Type-safe context
│   │   └── LoginPage.tsx     # Commercial + Demo persona login
│   ├── authorization/
│   │   ├── PermissionContext.tsx  # RBAC context from backend
│   │   ├── permissions.ts         # Frontend role map (30+ roles)
│   │   ├── path-permissions.ts    # Route→permission mapping
│   │   └── navigation/            # Role-based navigation
│   └── features/
│       └── FeatureContext.tsx     # Feature flags from backend
├── modules/              # 20+ business modules
│   ├── dashboard/
│   ├── crm/
│   ├── sales/
│   ├── procurement/
│   ├── inventory/
│   ├── production/
│   ├── quality/
│   ├── reporting/
│   ├── organization/
│   ├── finance/
│   ├── projects/
│   ├── glass-engineering/
│   ├── glass3dstudio/
│   ├── sitesurvey/
│   └── platform-admin/
├── shared/
│   ├── api/
│   │   ├── client.ts      # Axios with interceptors (auth, refresh, feature version)
│   │   └── endpoints/     # Typed API clients per domain
│   ├── components/        # Shared UI (Button, Modal, DataGrid, etc.)
│   ├── hooks/
│   ├── utilities/
│   └── styles/tokens.css  # CSS custom properties (design tokens)
└── __tests__/             # Unit + integration tests
```

### Route Architecture (100+ Routes)
All routes wrapped in `AuthGuard` → `PermissionRouteGuard` with:
- Role-based access (`PLATFORM_SUPER_ADMIN`, `ADMIN`, `MANAGER`, station-specific roles)
- Feature-gated access (`featureKey` prop for company features)
- Platform admin isolation
- Tenant-scoped access via `canAccessPath()`

### Authentication Implementation
**State Machine:** `IDLE → VALIDATING → SUBMITTING → SUCCESS | ERROR`
- Session storage for tokens (not localStorage)
- Automatic refresh token rotation with deduplication
- 401 interceptor with refresh promise deduplication
- Demo persona directory (20 roles) - **dev-only** (`VITE_ENABLE_DEMO_LOGIN`)
- Password clearing on failed auth
- Return URL handling via `/login?redirect=...`

---

## 4. Mobile Application Architecture

### Application Structure
```
apps/mobile/
├── app/                          # Expo Router file-based routing
│   ├── (tabs)/                   # Tab navigation (5 tabs)
│   ├── index.tsx                 # Redirect to login/tabs
│   ├── login.tsx
│   ├── scan.tsx
│   ├── inventory.tsx
│   ├── dispatch.tsx
│   ├── packing.tsx
│   ├── qc.tsx
│   ├── reports.tsx
│   └── operations/
├── src/
│   ├── api/
│   │   └── client.ts             # Shared API client (createApiClient + mesApi)
│   ├── database/                 # SQLite offline persistence
│   │   ├── client.ts
│   │   ├── schema.ts
│   │   ├── migrations/
│   │   └── repositories/
│   ├── offline-sync/             # Offline-first sync engine
│   │   ├── engine/               # push-service, pull-service, sync-manager
│   │   ├── queue/                # queue-manager, draft-manager
│   │   └── conflict-resolution/
│   ├── modules/                  # Feature modules
│   │   ├── inventory/
│   │   └── site-operations/
│   ├── platform/
│   │   ├── authentication/       # LoginScreen, ProfileScreen
│   │   └── authorization/        # PermissionContext, role-access.ts
│   ├── security/
│   │   └── secure-storage.ts     # Expo SecureStore wrapper
│   ├── shared/
│   │   ├── components/           # UI primitives (AppButton, AppInput, etc.)
│   │   ├── tokens.ts             # Design tokens (aligned with web)
│   │   └── useAppStore.ts        # Zustand global store
│   └── notifications/
│       └── push-notifications.ts
└── __tests__/                    # Jest + React Native Testing Library
```

### Offline Sync Architecture (Production-Grade)
```
syncManager (orchestrator)
├── pushService          # Upload pending operations (idempotent)
├── pullService          # Incremental + snapshot hydration
├── queueManager         # Local operation queue (SQLite)
│   ├── draftRepository  # Unsubmitted forms
│   └── queueRepository  # Pending sync operations
├── conflictResolver     # Server-wins / merge strategies
└── metadataRepository   # Sync cursors, timestamps
```

**Key Features:**
- Idempotent operations with unique IDs
- Retry with exponential backoff
- Conflict detection & resolution
- Background sync on app foreground + network change
- Sync status visibility (pending/conflicts/failed)
- Device registration with push notifications

### Mobile Authentication
- Expo SecureStore for token storage
- Device ID generation/registration
- Automatic session restore with offline fallback
- Biometric-ready secure storage wrapper
- Push notification registration on login

---

## 5. Shared Package Architecture

| Package | Purpose | Key Exports |
|---------|---------|-------------|
| **api-client** | Generated OpenAPI types + Axios factory | `createApiClient`, `mesApi`, types |
| **design-system** | CSS tokens (colors, spacing, radii, typography) | `Theme`, `Colors`, `Spacing`, `Radii`, `Typography` |
| **validation** | Shared Zod schemas | `loginSchema`, `passwordSchema`, etc. |
| **ui** | Status/table contracts & helpers | Type definitions, formatters |
| **utilities** | Domain-agnostic helpers | Date formatting, error normalization, idempotency |
| **configuration** | Zod env & contract header schemas | `EnvSchema`, `ContractHeadersSchema` |

**Token Alignment:** Mobile `tokens.ts` mirrors web `tokens.css` 1:1 for consistent theming.

---

## 6. API Integration Layer

### Web (`apps/web/src/shared/api/client.ts`)
- Single Axios instance with interceptors
- Request: injects `Authorization: Bearer <token>`
- Response: handles 401 with refresh token rotation (deduplicated)
- Feature config version detection via `X-Feature-Config-Version` header
- Returns `response.data` directly (unwrapped)

### Mobile (`apps/mobile/src/api/client.ts`)
- `createApiClient(config)` factory with typed callbacks
- `getAccessToken`, `getRefreshToken` async callbacks
- `onTokensRefreshed`, `onUnauthorized` hooks
- Shared `mesApi` object with 20+ domain APIs (auth, dashboard, orders, job-cards, scans, qc, packing, reports, workflows, notifications, devices, sync, raw-materials, shift-handovers, downtime, surveys, dispatch)

### OpenAPI Contract
- Single source: `contracts/openapi/openapi.json`
- Generated via Springdoc → exported in CI
- `openapi-typescript` generates `packages/api-client/src/generated/openapi.ts`
- CI verifies no contract drift (`git diff --exit-code`)

---

## 7. RBAC & Authorization

### Backend (Centralized)
**RbacPermissionEngine** evaluates:
- Base role permissions (13 modules × 10 actions)
- Multi-role assignments (`rbac_user_roles`)
- Explicit user overrides (DENY always wins)
- Data scopes: `NONE < OWN < ASSIGNED < DEPARTMENT < BRANCH < COMPANY`

**Permission Format:** `MODULE.ACTION` (e.g., `PRODUCTION.EXECUTE`, `INVENTORY.READ`)

### Frontend (Web)
- `PermissionContext` fetches effective permissions from `/api/v1/authz/permissions`
- `hasPermission(code)`, `checkModulePermission(modulePerm)`, `canAccessRecord(scope, ...)`
- Role map in `permissions.ts` (30+ roles) for UI visibility
- `path-permissions.ts` maps routes → required permissions
- Station-specific permissions via query params (`/scan?station=WC-EDG-01`)

### Mobile
- `MobilePermissionContext` mirrors web pattern
- `role-access.ts` provides role-based UI visibility (`getDrawerSections`, `getVisibleTabs`)
- Permissions fetched from `/api/v1/auth/me` (includes permissions array)

### Role Catalog (30+ Roles)
| Category | Roles |
|----------|-------|
| Platform | PLATFORM_SUPER_ADMIN, PLATFORM_ADMIN, PLATFORM_SUPPORT, PLATFORM_SUPPORT_ADMIN |
| Executive | COMPANY_OWNER, COMPANY_SUPER_ADMIN, COMPANY_ADMIN, ADMIN, MANAGER, DEPARTMENT_MANAGER |
| Commercial | EXECUTIVE, SALES_MANAGER, SALES_EXECUTIVE, ESTIMATOR, PROCUREMENT_MANAGER |
| Production | PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, PRODUCTION_OPERATOR, OPERATOR |
| Station-Specific | CUTTING_OPERATOR, GRINDING_OPERATOR, TEMPERING_OPERATOR, IGU_ASSEMBLY_OPERATOR, ASSEMBLY_OPERATOR |
| Quality | QC_INSPECTOR, QC, QUALITY_MANAGER |
| Packing/Dispatch | PACKING_OPERATOR, PACKING, DISPATCH_MANAGER |
| Finance/Audit | ACCOUNTANT, FINANCE_MANAGER, AUDITOR, VIEWER |

---

## 8. Feature Enablement

### Backend
- `platform_features` - Platform-level feature definitions
- `tenant_features` - Company-level enablement with config JSON
- `company_capabilities` - Capability metadata

### Frontend
- `FeatureContext` loads `/api/v1/features/effective` (cached 60s)
- `isFeatureEnabled(featureKey)` - fail-closed (missing = disabled)
- `FeatureRouteGuard` wraps routes with `featureKey` prop
- Real-time updates via `feature-config-version-changed` event

---

## 9. Test Coverage

### Web (Vitest) - ✅ ALL PASSING (159 tests)
| Test Suite | Tests | Status |
|------------|-------|--------|
| areaCalculation | 8 | ✅ Pass |
| cutting-optimizer | 5 | ✅ Pass |
| ui-experience-enhancements | 10 | ✅ Pass |
| navigation | 5 | ✅ Pass |
| **permissions** | 62 | ✅ **Pass** |
| Button | 12 | ✅ Pass |
| procurement-module | 4 | ✅ Pass |
| workflow | 5 | ✅ Pass |
| api-contracts | 5 | ✅ Pass |
| centralized-rbac | 2 | ✅ Pass |
| Input | 10 | ✅ Pass |
| feature-management | 2 | ✅ Pass |
| glass3d-studio | 17 | ✅ Pass |
| EstimationPage | 5 | ✅ Pass |
| Select | 7 | ✅ Pass |

**Fixed:** `permissions.test.ts` - Updated tests to match current implementation
- `resolveUserEffectiveRole` now returns role unchanged (username inference intentionally removed per security comment)
- Tests updated to reflect: authorization decisions must never depend on username string
- Feature flag helper added for `filterNavigationCategories` tests (fail-closed behavior)

### Mobile (Jest) - ✅ ALL PASSING (12 tests)
| Test Suite | Tests | Status |
|------------|-------|--------|
| mobile-ui | 5 | ✅ Pass |
| inventory-module | 4 | ✅ Pass |
| offline-sync | 3 | ✅ Pass |

**Total:** 12 tests passing

### Backend - ⚠️ 2 FAILING TESTS (86 passing)
| Test | Failure |
|------|---------|
| `RlsEnforcementTest.rlsEnforcesTenantIsolation` | Expected 1 customer, got 2 (RLS context not working in test) |
| `SyncConflictTest.idempotentPushCursorPullAndVersionConflictDetection` | Expected "accepted", got "rejected" (Customer not found) |

**Notes:**
- Spring Modulith verification (ArchUnit) - passing
- Integration tests: OrderWorkflow, Procurement, RBAC Security, Glass3D Studio - need re-run
- TestContainers for PostgreSQL - used in RLS test

---

## 10. Existing Defects & Gaps

### Critical (Blocking Production)
1. **Backend RLS Test Failure** - `RlsEnforcementTest.rlsEnforcesTenantIsolation` fails (tenant context not switching correctly in test)
2. **Backend Sync Test Failure** - `SyncConflictTest.idempotentPushCursorPullAndVersionConflictDetection` fails (customer not found on first push)

### High Priority
3. **Demo login exposed in production?** - Guarded by `import.meta.env.DEV || VITE_ENABLE_DEMO_LOGIN`
4. **Mobile role-access.ts** - Simplified role checks vs. backend RBAC engine
5. **Web permission.ts vs backend** - Frontend role map may drift from backend engine
6. **Mobile offline sync** - Conflict resolution strategies need validation

### Medium Priority
7. **Bundle analysis** - No evidence of code splitting / lazy loading audit
8. **Accessibility** - No automated a11y test suite visible
9. **Mobile E2E** - No Detox/Appium tests visible
10. **API contract drift** - Need to verify CI gate is active

### Design System
11. **Token parity** - Mobile tokens.ts aligned but needs ongoing sync verification
12. **Component parity** - Web has 20+ UI components, mobile has ~10 primitives

### Fixed ✅
- **Web RBAC Tests** - All 159 tests passing (updated tests to match implementation)

---

## 11. Dependency Map

```
┌─────────────────────────────────────────────────────────────────┐
│                      BACKEND (Spring Modulith)                  │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐              │
│  │  Platform   │  │  Business   │  │   Shared    │              │
│  │  Core (10)  │  │  Modules(11)│  │  Kernel     │              │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘              │
│         │                │                │                      │
│         └────────────────┼────────────────┘                      │
│                          ▼                                       │
│              ┌───────────────────────┐                           │
│              │   OpenAPI Contract    │                           │
│              │  contracts/openapi/   │                           │
│              └───────────┬───────────┘                           │
└──────────────────────────┼──────────────────────────────────────┘
                           │
         ┌─────────────────┼─────────────────┐
         ▼                 ▼                 ▼
┌─────────────────┐ ┌───────────────┐ ┌───────────────┐
│   Web Frontend  │ │  Mobile App   │ │  API Client   │
│   (React 18)    │ │  (Expo 52)    │ │  (Shared)     │
└────────┬────────┘ └───────┬───────┘ └───────┬───────┘
         │                  │                  │
         └──────────────────┼──────────────────┘
                            ▼
                 ┌───────────────────────┐
                 │  Shared Packages      │
                 │  design-system,       │
                 │  validation, ui,      │
                 │  utilities, config    │
                 └───────────────────────┘
```

---

## 12. Recommended Execution Order (Phase 1+)

### Phase 1: Architecture & Design System Foundation (Week 1-2)
1. Fix web RBAC test failures (align `resolveUserEffectiveRole` with tests OR update tests)
2. Establish design token sync validation (CI check mobile/web parity)
3. Create shared component library audit (web vs mobile parity)
4. Define responsive layout foundation
5. Establish navigation architecture standards

### Phase 2: Authentication & Platform Security (Week 2-3)
1. Audit auth flow end-to-end (web + mobile)
2. Verify refresh token rotation under concurrency
3. Add automated auth tests (login, refresh, logout, expiry, concurrent sessions)
4. Validate demo login isolation (production build verification)
5. Mobile: verify SecureStore encryption, biometric readiness

### Phase 3: RBAC & Feature Enablement (Week 3-4)
1. Sync frontend role map with backend RbacPermissionEngine
2. Add automated RBAC tests (matrix validation against backend)
3. Verify feature flag propagation (web FeatureContext + mobile)
4. Audit every route for permission + feature gate
5. Mobile: align `role-access.ts` with centralized permission model

### Phase 4: Web Frontend Modernization (Week 4-8)
**Module-by-module** (parallel where independent):
1. Dashboard & core navigation
2. CRM / Sales / Estimations
3. Procurement / Inventory
4. Production / Job Cards / Scanning / QC
5. Packing / Dispatch / Projects
6. Quality / Finance / Reporting
7. Glass Engineering / Glass3D Studio
8. Platform Admin / Organization / Settings

Each module: landing → list → detail → create/edit → validation → permissions → tests

### Phase 5: Mobile Application Modernization (Week 5-9, overlaps Phase 4)
1. Mobile foundation (auth, navigation, network, local DB)
2. Offline-first operations (inventory, QR scan, site ops)
3. Sync engine hardening (conflicts, retries, dedup)
4. Feature modules (inventory, workflows, QC, packing, dispatch)
5. Push notifications, background sync

### Phase 6: ERP/MES End-to-End Integration (Week 9-10)
1. Customer enquiry → quotation → order
2. Order → production planning → manufacturing
3. Manufacturing → QC → inventory
4. Inventory → dispatch → installation
5. Installation → invoicing → payment

### Phase 7: Reporting & Notifications (Week 10-11)
1. Dashboard reports
2. Operational / Financial / Manufacturing reports
3. Export functionality
4. Notification center with real-time updates

### Phase 8: Quality, Security & Performance (Week 11-12)
1. Performance: code splitting, lazy loading, bundle analysis
2. Accessibility: WCAG 2.2 AA audit + automation
3. Security: authz, tenant isolation, token handling, XSS/CSRF
4. Mobile: offline data protection, deep-link security

### Phase 9: Production Release Validation (Week 12-13)
1. Clean production builds (web + mobile)
2. Full E2E suites (web + mobile)
3. Regression testing
4. Environment config audit
5. Rollback readiness

---

## 13. Agent Allocation Plan

| Agent | Responsibility | Phases |
|-------|----------------|--------|
| **Agent 00 - Master Orchestrator** | Overall coordination, dependency resolution, quality gates | All |
| **Agent 01 - Repository Auditor** | Complete (this report) | 0 |
| **Agent 02 - Design System** | Token parity, component standards, responsive layout | 1, 4, 5 |
| **Agent 03 - Web Frontend** | All web modules (20+) | 2, 3, 4, 6, 7 |
| **Agent 04 - Mobile** | Mobile app, offline sync, native features | 2, 3, 5, 6, 7 |
| **Agent 05 - Auth/Security** | Login, tokens, session, encryption | 2, 8 |
| **Agent 06 - RBAC/Features** | Permission engine, feature flags, route guards | 3, 4, 5 |
| **Agent 07 - API Integration** | Shared client, endpoints, contract sync | 1, 4, 5, 6 |
| **Agent 08 - Workflows** | Cross-module business journeys | 6, 7 |
| **Agent 09 - QA/Automation** | Unit, integration, E2E, a11y, perf, security | All (verify) |
| **Agent 10 - Release/Obs** | Builds, monitoring, deployment, rollback | 9 |

---

## 14. Risk Register

| ID | Risk | Impact | Likelihood | Mitigation |
|----|------|--------|------------|------------|
| R1 | Web RBAC tests block CI | High | Current | Fix immediately (tests or implementation) |
| R2 | Frontend/backend RBAC drift | High | Medium | Automated matrix validation test |
| R3 | Mobile offline sync data loss | Critical | Low | Idempotent ops, conflict resolution, audit trail |
| R4 | Token refresh race conditions | High | Medium | Deduplication verified in both clients |
| R5 | Demo credentials in production | Critical | Low | Build-time flag verification, secret scanning |
| R6 | Tenant isolation bypass | Critical | Low | Backend RLS + middleware, frontend fail-closed |
| R7 | API contract drift | High | Medium | CI gate on openapi.ts diff |
| R8 | Bundle size regression | Medium | Medium | Bundle analyzer in CI |
| R9 | Mobile/desktop design divergence | Medium | High | Shared design-system package + visual regression |
| R10 | Incomplete module coverage | High | Medium | Module inventory checklist, phased delivery |

---

## 15. Baseline Evidence

### Git Status
- **Branch:** `fix/rbac-production-hardening`
- **Modified files:** 17 backend files, 2 contract files
- **Untracked files:** 7 (checklist, audit script, new tenancy files, test, docs)

### Build Status
- **Web:** TypeScript + Vite build configured, Vitest runs (159 tests passing)
- **Mobile:** Expo + Jest runs (12 tests passing)
- **Backend:** Maven + Spring Boot, Modulith verification enabled

### Test Baselines
| Suite | Total | Passing | Failing | Coverage |
|-------|-------|---------|---------|----------|
| Web Unit/Integration | 159 | 159 | 0 | Unknown |
| Mobile Unit | 12 | 12 | 0 | Unknown |
| Backend Integration | 88 | 86 | 2 | Unknown |

---

## 16. Next Steps

1. **Immediate:** Fix 2 failing backend tests (RLS tenant context + sync customer lookup)
2. **Day 1:** Complete design system token parity validation (CI check)
3. **Day 1-2:** Begin Phase 1 implementation with Agent 02 + Agent 06
4. **Week 1:** Establish all quality gates in CI

---

**Report Status:** PHASE 0 COMPLETE  
**Next Phase:** Phase 1 - Architecture and Design System Foundation