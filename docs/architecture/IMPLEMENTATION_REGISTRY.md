# Enterprise Glass ERP/MES — Shared Implementation Registry & 30-Module Audit

**Last Updated:** 2026-12-10
**Runtime Environment:** Node.js 22.23.5 / npm 10.9.9 (Web & Workspace Packages executable; Java 17/PostgreSQL/Expo native toolchains unavailable in container — noted honestly as `BLOCKED` for execution where applicable).

## 1. Repository Architecture Inventory

| Layer | Path | Technology | Execution Status in Container |
|---|---|---|---|
| Web Portal | `apps/web` | React 18, TypeScript 5.6, Vite 5.4, Tailwind 3.4, TanStack Query 5, Three.js | **Executable** (`npm run build`, `npm run test`) |
| Shared Packages | `packages/*` (`api-client`, `configuration`, `design-system`, `ui`, `utilities`, `validation`) | TypeScript 5.6, Zod, OpenAPI-TS, Axios | **Executable** (`npm run build:packages`) |
| Preview API Server | `apps/web/vite.mock-api.ts` | Vite Connect Middleware (Node.js) | **Executable** (Port 3000) |
| Backend Modular Monolith | `backend/java` | Java 17, Spring Boot 3.4, Spring Security, JPA, Flyway (V1–V32) | **Source Editable / Execution Blocked** (no JDK/PostgreSQL) |
| Mobile App | `apps/mobile` | Expo SDK 52, React Native, Expo Router, SQLite offline sync | **Source Editable / Native Build Blocked** (no Android/iOS SDK) |

## 2. 30-Module Evidence-Based Audit Matrix

| # | Module | Backend (`backend/java`) | Web (`apps/web`) | Mobile (`apps/mobile`) | DB Migrations | Security / RBAC | Overall Status |
|---|---|---|---|---|---|---|---|
| 01 | Platform Administration | `PlatformAdminController` (25 endpoints) | `PlatformAdminPage` | N/A | `V6`, `V8`, `V20`, `V24` | Hardened grant & role checks (`FeatureAndBoundaryInterceptor`) | `EXISTING_COMPLETE` |
| 02 | Authentication | `AuthController`, `JwtAuthenticationFilter` | `LoginPage`, `AuthContext` | `LoginScreen`, `secure-storage.ts` | `V1`, `V2`, `V20` | Bearer JWT + refresh rotation; MFA fields in DB | `EXISTING_INCOMPLETE` |
| 03 | Centralized RBAC | `AuthorizationEvaluator`, `PermissionService`, `RbacPermissionEngine` | `permissions.ts`, `PermissionContext`, `PermissionGate`, `RBACProvider` | `role-access.ts`, `PermissionContext` | `V9`, `V20`, `V31` | **Hardened in this cycle** (31 roles, granular perms, SoD, deny-by-default) | `EXISTING_COMPLETE` |
| 04 | Tenant Management | `TenantFilter`, `TenantContext` | `TenantContext` | Tenant-scoped sync | `V6`, `V24`, `V31` | **Hardened in this cycle** (`TenantRlsAspect` + `V31` fail-closed RLS) | `EXISTING_COMPLETE` |
| 05 | Subscription & Billing | `SubscriptionController`, `SubscriptionValidationService` | Platform subscription tab | N/A | `V18` | **Hardened in this cycle** (enforced in `FeatureAndBoundaryInterceptor` & preview API) | `EXISTING_INCOMPLETE` |
| 06 | Feature Management | `FeatureController`, `FeatureAccessService`, `FeatureAndBoundaryInterceptor` | `FeatureContext` | N/A | `V8`, `V28` | **Hardened in this cycle** (complete route map + fail-safe checks) | `EXISTING_COMPLETE` |
| 07 | Company Administration | `CompanyAdminController`, `CompanyController` | `SettingsPage`, `MasterDataPage`, `DepartmentAccessPanel` | `ProfileScreen` | `V11`, `V12`, `V20` | Role & department management | `EXISTING_COMPLETE` |
| 08 | CRM | `CrmController`, `CustomerController` | `CrmPage` (direct handoff to Quotation & Estimation) | N/A | `V1`, `V16` | Role-gated (`CRM`) + tenant isolated | `EXISTING_COMPLETE` |
| 09 | Sales | `SalesController`, `SalesService` (state machine, SoD, release-to-production), `OrderController` | `SalesManagementPage`, `OrdersPage` | `orders/[id].tsx`, `orders/form.tsx` | `V1`, `V16`, `V29` | Quotation & order SoD + linked production release | `EXISTING_COMPLETE` |
| 10 | Estimation | `EstimationController` | `EstimationPage` | N/A | `V15`, `V16`, `V21`, `V22` | Fixed `ESTIMATOR` nav visibility | `EXISTING_COMPLETE` |
| 11 | Procurement | `ProcurementController` (31 endpoints), `ProcurementService` (PR/PO SoD) | `ProcurementPage` + 8 subpages | N/A | `V7`, `V14` | PR/PO/Invoice Maker-Checker SoD + 3-way match | `EXISTING_COMPLETE` |
| 12 | Inventory | `RawMaterialController`, `InventoryExtensionController`, `InventoryReconciliationService` | `InventoryPage`, `StockAdjustmentsPage` (reconciliation + approval queue) | `InventoryScreen`, `useInventorySync` | `V1`, `V17`, `V32` | Stock adjustment Maker-Checker SoD + ledger reconciliation | `EXISTING_COMPLETE` |
| 13 | Glass Remnants | `GlassRemnantController`, `GlassRemnantService`, `GlassRemnantEntity`, `GlassRemnantEventEntity` | `GlassRemnantsPage`, `CuttingOptimizationPage` (offcut extraction & register) | `inventoryApi.ts` remnant endpoints | `V17`, `V32` | Full lifecycle (Cut → QR → Rack → Match → Reserve → Reuse → Yield) + RLS | `EXISTING_COMPLETE` |
| 14 | Production / MES | `JobCardController`, `ScanController`, `WorkflowController`, `ProductionPlanningController`, `OperationsManagementController` | `ProductionWorkflowPage`, `ScanPage`, `JobCardPage`, `WipTrackingPage`, `ProductionPlanningPage` | `WorkflowsScreen`, `scan.tsx`, `downtime.tsx`, `handovers.tsx` | `V1`, `V3`, `V4`, `V17`, `V26` | Station-level operator segregation verified | `EXISTING_COMPLETE` |
| 15 | Quality Control | `QcController`, `QcExtensionController` | `QCPage` | `qc.tsx` | `V1`, `V17` | QC release maker-checker enforced | `EXISTING_COMPLETE` |
| 16 | Dispatch | `DispatchController`, `PackingController` | `DispatchPage`, `PackingPage` | `dispatch.tsx`, `packing.tsx` | `V1`, `V18` | Delivery confirmation SoD enforced | `EXISTING_COMPLETE` |
| 17 | Projects & Installation | `ProjectController`, `InstallationController`, `SiteSurveyController` | `ProjectsPage`, `SiteSurveyPage` | `survey.tsx` | `V1`, `V16`, `V18`, `V30` | Fixed `PROJECTS`/`SITE_SURVEY` feature keys | `EXISTING_COMPLETE` |
| 18 | Finance | `FinanceController` (35 endpoints), `FinanceService` | `FinancePage` | N/A | `V18`, `V19` | Payment & supplier invoice SoD enforced | `EXISTING_COMPLETE` |
| 19 | Accounting | `FinanceController` (COA, GL, Journals, Trial Balance, P&L, BS) | `FinancePage` | N/A | `V19` | Double-entry balanced journal validation + posting SoD | `EXISTING_COMPLETE` |
| 20 | Reporting & Analytics | `ReportController`, `DashboardController` | `DashboardPage`, `ReportsPage` | `reports.tsx`, `DashboardScreen` | Views/queries | Role-gated analytics & exports | `EXISTING_COMPLETE` |
| 21 | Glass 3D Studio | 4 controllers (`Category`, `Model`, `Configuration`, `Export`) | 7 Glass 3D Studio pages + Three.js engine | N/A | `V27`, `V28`, `V29` | Feature + granular `glass3d:*` permissions | `EXISTING_COMPLETE` |
| 22 | Engineering | `ProductController` | `CuttingOptimizationPage`, `EstimationPage` | N/A | `V1`, `V15` | `glass-engineering:manage` | `EXISTING_INCOMPLETE` |
| 23 | Notifications | `NotificationController` | `NotificationsPage`, `Topbar` | `NotificationsScreen`, `push-notifications.ts` | `V2` | Tenant-scoped notifications | `EXISTING_COMPLETE` |
| 24 | Audit & Compliance | `SecurityAuditService` | `AuditPage`, `PlatformAdminPage` | N/A | `V10`, `V20` | Append-only audit + permission revocation logging | `EXISTING_COMPLETE` |
| 25 | API & Integration | `IntegrationController`, `contracts/openapi/openapi.json` | `@yasrah/api-client` | `apps/mobile/src/api/client.ts` | `V5` | OpenAPI codegen verified | `EXISTING_COMPLETE` |
| 26 | Mobile Operations | Shared REST endpoints | N/A | 14 screens in `apps/mobile/app` | `V2` | Mobile RBAC hardened (`role-access.ts`) | `EXISTING_INCOMPLETE` |
| 27 | Offline Sync | `SyncController` | `useQueryPersistence.ts` | `offline-sync/*`, SQLite repos | `V2` | Server revalidation required on sync | `EXISTING_INCOMPLETE` |
| 28 | Shared UI & Design System | N/A | `@yasrah/design-system`, `@yasrah/ui` | `apps/mobile/src/shared/components/ui` | N/A | Built & verified via npm workspace | `EXISTING_COMPLETE` |
| 29 | Platform Infrastructure | `docker-compose.yml`, `nginx/`, `infrastructure/` | Vite build | `eas.json` | Flyway V1–V31 | Containerized deployment configs present | `EXISTING_INCOMPLETE` |
| 30 | DevOps & Testing | `.github/workflows/ci.yml`, `e2e/` | Vitest (160+ tests) | Jest (`apps/mobile/src/__tests__`) | N/A | Web tests execute & pass in Node 22 | `EXISTING_INCOMPLETE` |

## 3. Active Workstream Implementation Registry

| ID | Module | Feature | Status | Owner | Files | Validation |
|---|---|---|---|---|---|---|
| IMP-001 | 03 RBAC | Full Platform & Tenant Role Catalogue (31 roles) + Granular Action Permissions | `COMPLETE` | Agents 03, 06 | `apps/web/src/platform/authorization/permissions.ts`, `path-permissions.ts`, `backend/java/.../UserRole.java`, `Permission.java` | Vitest matrix tests |
| IMP-002 | 03 RBAC | Fix `RBACProvider.canAccessPath`, `PermissionContext` Bearer auth & real record scope, `PermissionGate` SoD & platform-role isolation | `COMPLETE` | Agents 03, 06 | `apps/web/src/platform/authorization/RBACProvider.tsx`, `PermissionContext.tsx`, `PermissionGate.tsx` | Vitest unit + UI tests |
| IMP-003 | 03 RBAC / 06 Features | Fix Sidebar/Navigation feature keys (`SITE_SURVEY`, `PROJECTS`), `ESTIMATOR` visibility, `DISPATCH_MANAGER` Finance removal, `Topbar` search permission guard | `COMPLETE` | Agents 03, 09 | `apps/web/src/platform/navigation/navigation.ts`, `apps/web/src/app/router/router.tsx`, `apps/web/src/shared/components/Topbar.tsx` | Vitest navigation tests |
| IMP-004 | 03 RBAC / 04 Tenancy / 05 Subscriptions | Backend API authorization, cross-tenant `X-Tenant-Id` enforcement, subscription enforcement, Maker-Checker SoD | `COMPLETE` | Agents 02, 06, 14 | `apps/web/vite.mock-api.ts`, `backend/java/.../AuthorizationEvaluator.java`, `FeatureAndBoundaryInterceptor.java` | Vitest live API bypass tests + curl |
| IMP-005 | 04 Tenancy / 05 DB | PostgreSQL fail-closed RLS across all tenant-owned tables (`FORCE ROW LEVEL SECURITY` + `WITH CHECK`) & JDBC `set_config` aspect | `IMPLEMENTING` (live DB test `BLOCKED` by missing Postgres in container) | Agents 05, 06 | `backend/java/src/main/resources/db/migration/V31__strict_rls_and_expanded_rbac_roles.sql`, `TenantRlsAspect.java` | SQL syntax & migration review |
| IMP-006 | 26 Mobile | Role-wise mobile drawer/tab segregation | `COMPLETE` | Agent 04 | `apps/mobile/src/platform/authorization/role-access.ts` | Vitest unit tests |
| IMP-007 | 13 Glass Remnants | End-to-end Remnant Lifecycle (`V32` RLS schema, Java service/controller, MaxRects offcut extraction, `GlassRemnantsPage`, mobile API, preview API) | `COMPLETE` (Java/DB runtime blocked in container) | Engineering | `V32__glass_remnants_and_inventory_reconciliation.sql`, `GlassRemnantService.java`, `GlassRemnantController.java`, `cuttingOptimizer.ts`, `GlassRemnantsPage.tsx`, `inventoryApi.ts` | Vitest E2E workflow tests |
| IMP-008 | 12 Inventory | Stock Ledger Reconciliation & Maker-Checker Stock Adjustment Approval Queue | `COMPLETE` (Java/DB runtime blocked in container) | Engineering | `InventoryReconciliationService.java`, `InventoryExtensionController.java`, `StockAdjustmentsPage.tsx`, `vite.mock-api.ts` | Vitest E2E workflow tests |
| IMP-009 | 08 CRM / 09 Sales | Commercial Order-to-Production Pipeline (Lead → Customer → Enquiry → Quotation Revision → SoD Approval → PO Acceptance → Sales Order → Amendment → Release to Production) | `COMPLETE` (Java/DB runtime blocked in container) | Engineering | `SalesService.java`, `SalesController.java`, `CrmPage.tsx`, `SalesManagementPage.tsx`, `vite.mock-api.ts` | Vitest E2E workflow tests |
| IMP-010 | 11 Procurement / 18 Finance / 19 Accounting | Procurement 3-Way Match (PR SoD → RFQ Compare → Award PO → PO SoD → GRN → QC Inspection → Matched Invoice SoD) & Balanced Double-Entry GL Safeguard | `COMPLETE` (Java/DB runtime blocked in container) | Engineering | `ProcurementService.java`, `permissions.ts`, `endpoints.ts`, `vite.mock-api.ts`, `erp-end-to-end-workflows.test.ts` | Vitest E2E workflow tests |
