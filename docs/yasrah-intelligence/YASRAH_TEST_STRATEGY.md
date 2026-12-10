# YASRAH GLASS INTELLIGENCE — Verification & Test Strategy

**Document Status:** Phase 0 Baseline (Grounded in repository test suites, CI workflows, and `e2e/`)  
**Hard Rule:** Never `@Disabled` or skip existing tests; never claim a suite passed unless executed and verified in the current state.

---

## 1. Multi-Layer Verification Pyramid

| Layer | Framework & Profile | Grounded Repository Evidence | Canonical Command | Gate Scope |
|---|---|---|---|---|
| **1. Architecture & Boundary** | ArchUnit `1.3.0`, Spring Modulith `1.3.4`, Node audit scripts, `gltf-validator` | `ArchitectureTest.java`, `tools/repository-audit/audit-boundaries.mjs`, `tools/code-quality/check-workspace.mjs`, `packages/design-system/scripts/validate-tokens.js`, `e2e/scripts/validate-glb.mjs` | `npm run audit:boundaries` ; `npm run quality:check` ; `pnpm --filter @yasrah/design-system validate:tokens` | Module encapsulation, `package-info.java` parity, no legacy `@yasrah/shared-*` imports, design token sync, GLB validity |
| **2. Backend Unit & Domain** | JUnit 5, AssertJ, Mockito | `ProcurementDomainServiceTest`, `EstimationServiceRateCardTest`, `RateLimitServiceTest`, `WebhookUrlPolicyTest`, `ServiceUnitTests`, `OperationsManagementServiceTest`, `CertificateServiceTest`, `DatabaseUrlEnvironmentPostProcessorTest` | `cd backend/java; ./mvnw.cmd test -B` | Pure domain math (glass area, cutting algorithms, rate cards, SSRF URL policy, rate limits) |
| **3. Backend JPA / PostgreSQL Testcontainers & RLS** | Testcontainers `1.20.6` (`postgres:16-alpine`), Flyway, JDBC | `PostgresTestcontainersTest`, `RlsEnforcementTest`, `SyncConflictTest` | `./mvnw.cmd test -B -Dtest=RlsEnforcementTest,SyncConflictTest,PostgresTestcontainersTest` | Real PostgreSQL `V1`–`V69` Flyway migrations, `ddl-auto=validate`, `rls_test_user` enforcement, `USING`/`WITH CHECK` policies, partition pruning, `@Version` optimistic locking |
| **4. Backend MockMvc API, RBAC, Tenancy & OpenAPI** | Spring Boot Test (`test` profile, H2 PostgreSQL mode), MockMvc | `AuthControllerTest`, `CentralizedRbacIntegrationTest`, `RbacSecurityIntegrationTest`, `TenantIsolationAndSecurityTest`, `MultiCompanyFeatureManagementIntegrationTest`, `OrderWorkflowIntegrationTest`, `ProcurementModuleIntegrationTest`, `Glass3dStudioRemediationTest`, `LifecycleMissingModulesTest`, `OpenApiExportTest` | `./mvnw.cmd test -B` + `./infrastructure/scripts/sync-openapi.ps1` | HTTP 401/403/409/422, `@authz` permission & `RecordScope`, feature flag gating, `X-Tenant-Id` tampering rejection, `Idempotency-Key` conflicts, OpenAPI client drift (`git diff --exit-code`) |
| **5. Web Unit, Component, Zod, Guards & Accessibility** | Vitest `2.1.1`, React Testing Library `16.0`, `vitest-axe` / `axe-core` `4.14.1` | `apps/web/src/__tests__/{api-contracts,centralized-rbac,cutting-optimizer,feature-management,glass3d-studio,navigation,procurement-module,ui-experience-enhancements,workflow}.test.ts`, `accessibility/accessibility.test.tsx`, `estimation/areaCalculation.test.ts` | `npm run typecheck` ; `npm run lint:web` ; `npm run test:web` ; `npm run build:web` | Zod form validation, `PermissionRouteGuard` & `FeatureRouteGuard` fail-closed routing, WCAG 2.2 AA zero axe violations |
| **6. Mobile Unit & Offline Sync** | Jest `29.7`, `jest-expo`, React Native Testing Library | `apps/mobile/src/__tests__/{inventory-module,offline-sync}.test.ts`, `mobile-ui.test.tsx` | `pnpm --filter @yasrah/mobile typecheck` ; `pnpm run test:mobile` | SQLite offline queue, conflict resolution, role/permission guards, logout purge |
| **7. End-to-End (API, Security, Web, Mobile Maestro)** | Playwright `1.65.1` (`e2e/playwright.config.ts`), Maestro (`e2e/mobile/maestro/*.yaml`) | `e2e/{authentication,crm,dispatch,estimation,finance,glass3d,installation,inventory,mes,mobile,platform-admin,procurement,production,qr-tracking,quality,rbac,reports}/*.spec.ts` | `npm run test:e2e:api` ; `npm run test:e2e:security` ; `npm run test:e2e:web` | Full-stack lifecycle flows against running E2E backend (`:8001`) + Vite UI (`:5173`) |
| **8. Performance & Scalability** | `k6` (`e2e/performance/k6-load-test.js`) | `e2e/performance/k6-load-test.js` | `npm run test:e2e:performance` | 7 mandatory production workloads (Section 4) |

---

## 2. H2 vs. PostgreSQL Parity Strategy

Because `backend/java/src/test/resources/application-test.yml` uses H2 (`MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE`, `flyway.enabled=false`, `ddl-auto=create-drop`) for fast unit/MockMvc/OpenAPI tests while `RlsEnforcementTest` / `SyncConflictTest` / `PostgresTestcontainersTest` run real PostgreSQL 16 + Flyway:
1. All JPA `@Entity` annotations MUST remain H2-compatible (avoid Postgres-only `columnDefinition` types beyond `uuid`/`text` unless mapped safely).
2. PostgreSQL-only features (RLS `USING`/`WITH CHECK`, `trg_rls_audit`, `PARTITION BY RANGE`, partial indexes, `CHECK` constraints) live strictly in `V40+` Flyway SQL migrations.
3. Every milestone (`M1`–`M6`) MUST include a Testcontainers PostgreSQL test verifying:
   - Clean Flyway execution from `V1` through `Vxx` + Hibernate `validate`
   - `FORCE ROW LEVEL SECURITY` isolation under `rls_test_user` for every new table (cross-tenant `SELECT` returns 0 rows; cross-tenant `INSERT`/`UPDATE` fails)

---

## 3. Per-Milestone Required Test Suites (`M1`–`M6`)

- **M1 (`Domain B` Backend)**: `GlassConfigurationEngineTest`, `CuttingOptimizationEngineTest` (multi-order, kerf/trim, remnant matching, DXF/CSV/Optima export), `FiniteCapacitySchedulerTest` (furnace batching, skill certification, bottleneck, reschedule), `GlassPassportTraceabilityTest`, `QualityAndCostIntelligenceTest`, `DomainBIntegrationTest` (incl. `@Version` concurrent stock conflict `409` & `OutboxDispatcherScheduler` retry/DLQ).
- **M2 (`Domain B` Web/Mobile)**: `glass-configuration.test.tsx`, `cutting-optimization-v2.test.tsx`, `production-planning.test.tsx`, `glass-passport.test.tsx`, `quality-intelligence.test.tsx` (each asserting rendering, Zod validation, `PermissionRouteGuard`/`FeatureRouteGuard`, `vitest-axe`), mobile `passport-scan.test.tsx`, Playwright `e2e/domain-b/domain-b-lifecycle.web.spec.ts`.
- **M3 (`Domain D` Portal)**: `CustomerDealerPortalIsolationTest` (proving Customer A cannot access Customer B quotes/orders/passports/invoices within the **same** tenant, nor forge `customer_id`/`tenant_id`), `customer-portal.test.tsx`, `e2e/portal/portal.{api,web}.spec.ts`.
- **M4 (`Domain C/D-CPQ/E`)**: `TelemetryRingBufferAndOeeTest` (partition pruning/retention + OEE math), `B2bCpqAndSubmittalTest`, `FacadeAndFleetIntegrationTest`, `digital-twin-oee.test.tsx`, `b2b-cpq.test.tsx`, `facade-fleet.test.tsx`, `e2e/smartfactory/smartfactory-cpq.web.spec.ts`.
- **M5 (`Domain F/G`)**: `AiAuthorizationAndNoRawSqlGuardrailTest` (proving AI tool facade enforces tenant + RBAC scope, blocks raw SQL/native query injection, and never mutates ERP state without `PENDING_APPROVAL` human approval), `JobProfitabilityAndConsolidationTest`, `ForecastingAndAnomalyTest`, `bi-profitability-energy.test.tsx`, `ai-copilot-approvals.test.tsx`, `e2e/bi-ai/bi-ai-copilot.web.spec.ts`.
- **M6 (`Domain H`)**: `GstGatewayAndEdiAdapterTest`, `EnterpriseSsoAndMfaTest`, `SaasMeteringAndComplianceTest`, `OfflineSyncParityTest`, `enterprise-admin-gst.test.tsx`, mobile `offline-sync-parity.test.ts`, `e2e/enterprise/enterprise-gst.web.spec.ts`.

---

## 4. Seven-Workload `k6` Performance Benchmark Plan

Currently, `e2e/performance/k6-load-test.js` only exercises 4 `GET` endpoints (`/api/v1/dashboard/summary`, `/customers`, `/raw-materials`, `/job-cards`) up to 25 VUs (`p95 < 1000ms`, `p99 < 2000ms`, `http_req_failed < 2%`). To satisfy Acceptance Criteria R3/Performance without unmeasured claims, `e2e/performance/k6-load-test.js` will be extended in M4/M6 into **7 explicit `k6` scenarios** with measured reports saved to `e2e/reports-output/k6-results.json`:

| # | Workload Scenario | Target Operations Under Load | Target VUs / Rate | Target SLO Thresholds (To Be Measured & Reported) |
|---|---|---|---|---|
| **W1** | **Large Orders & Cutting Optimization** | Create/read 500-line glass order + BOM/routing gen + multi-order `CuttingOptimizationEngine` nesting run | 10–20 VUs | `p95 < 1500ms` (CRUD), `p95 < 5000ms` (200-part optimization), `err < 1%` |
| **W2** | **High-Frequency Inventory Movements** | Concurrent `RECEIPT`/`ISSUE`/`RESERVE` & remnant allocation with `@Version` optimistic locking | 30 VUs | `p95 < 500ms`, `5xx = 0` (expected `409` retries handled cleanly) |
| **W3** | **Concurrent Multi-Role Users** | Mixed read/write traffic across CRM, Sales, MES QR scans, QC, Portal users | 50–100 VUs | `p95 < 800ms`, `p99 < 1500ms`, `err < 1%` |
| **W4** | **IoT Telemetry Ingestion & Rollup** | Batch ingestion into `POST /api/v1/smart-factory/telemetry/ingest` + `machine_telemetry_ring` write & rollup query | 100–500 msg/s | `p95 < 250ms` ingest, zero ring-buffer bloat past TTL |
| **W5** | **Heavy BI & Dashboard Queries** | `/api/v1/dashboard/summary`, Job Profitability P&L, Energy kWh/m², Defect Pareto/SPC | 20 VUs | `p95 < 1200ms`, zero connection-pool exhaustion (`Hikari` max 10–20) |
| **W6** | **Background Jobs Contention** | Concurrent `OutboxDispatcherScheduler`, `WebhookDeliveryScheduler`, telemetry rollup/purge, and finite-capacity reschedule alongside online API traffic | Background + 25 VUs | API `p95` degradation `< 20%`, zero deadlocks |
| **W7** | **Multi-Tenant Isolation Under Load** | 5+ simultaneous tenants executing concurrent writes/reads, verifying zero cross-tenant data leakage & Hikari `SET app.current_tenant_id` stability | 50 VUs across 5 tenants | `0` cross-tenant leaks (`check()` assertions = 100%), `p95 < 1000ms` |
