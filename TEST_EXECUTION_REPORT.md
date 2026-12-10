# Yasrah Glass ERP/MES 2.0 — G1 Test Execution Report

**Date:** 2026-12-09  
**Branch:** `fix/rls-fail-closed-enforcement`  
**Scope:** Gate G1 — Security, Foundation, Flyway Migrations (V1–V51), R6 Transactional Outbox, `@Version` Concurrency, and Web/Mobile Quality Gates.

---

## 1. Backend Full Verification (`mvn verify`)

- **Command:** `cd backend/java; mvn verify`
- **Result:** `BUILD SUCCESS`
- **Summary:** **125 tests run, 0 failures, 0 errors, 0 skipped** across **35 test classes**.
- **PostgreSQL Testcontainers:** Active (`postgres:16-alpine` via Docker), with Flyway V1–V51 and Hibernate `ddl-auto=validate` verified in `PostgresTestcontainersTest`, `OutboxR6LifecycleIntegrationTest`, and `OptimisticLockingConcurrencyTest`.

### Per-Class Breakdown

| Test Class | Tests | Failures | Errors | Skipped |
|---|---:|---:|---:|---:|
| `com.project.ArchitectureTest` | 5 | 0 | 0 | 0 |
| `com.project.AuthControllerTest` | 4 | 0 | 0 | 0 |
| `com.project.CentralizedRbacIntegrationTest` | 2 | 0 | 0 | 0 |
| `com.project.CertificateServiceTest` | 3 | 0 | 0 | 0 |
| `com.project.CompanyUserDeactivationTest` | 4 | 0 | 0 | 0 |
| `com.project.CuttingOptimizationEngineTest` | 2 | 0 | 0 | 0 |
| `com.project.DatabaseUrlEnvironmentPostProcessorTest` | 7 | 0 | 0 | 0 |
| `com.project.EstimationServiceRateCardTest` | 3 | 0 | 0 | 0 |
| `com.project.FiniteCapacitySchedulerTest` | 5 | 0 | 0 | 0 |
| `com.project.Glass3dStudioRemediationTest` | 10 | 0 | 0 | 0 |
| `com.project.GlassConfigurationEngineTest` | 3 | 0 | 0 | 0 |
| `com.project.GlassPassportTraceabilityTest` | 3 | 0 | 0 | 0 |
| `com.project.LifecycleMissingModulesTest` | 4 | 0 | 0 | 0 |
| `com.project.ManufacturingCostAndCoreM1Test` | 5 | 0 | 0 | 0 |
| `com.project.modules.authorization.application.service.AuthorizationEvaluatorTest` | 9 | 0 | 0 | 0 |
| `com.project.MultiCompanyFeatureManagementIntegrationTest` | 1 | 0 | 0 | 0 |
| `com.project.NotificationAndRawMaterialTest` | 2 | 0 | 0 | 0 |
| `com.project.OpenApiExportTest` | 1 | 0 | 0 | 0 |
| `com.project.OperationsManagementServiceTest` | 2 | 0 | 0 | 0 |
| `com.project.OptimisticLockingConcurrencyTest` | 3 | 0 | 0 | 0 |
| `com.project.OrderWorkflowIntegrationTest` | 1 | 0 | 0 | 0 |
| `com.project.OutboxR6LifecycleIntegrationTest` | 3 | 0 | 0 | 0 |
| `com.project.Phase3IntegrationTest` | 5 | 0 | 0 | 0 |
| `com.project.PostgresTestcontainersTest` | 2 | 0 | 0 | 0 |
| `com.project.ProcurementDomainServiceTest` | 3 | 0 | 0 | 0 |
| `com.project.ProcurementModuleIntegrationTest` | 1 | 0 | 0 | 0 |
| `com.project.ProjectApplicationTests` | 1 | 0 | 0 | 0 |
| `com.project.QualityIntelligenceTest` | 4 | 0 | 0 | 0 |
| `com.project.RateLimitServiceTest` | 1 | 0 | 0 | 0 |
| `com.project.RbacSecurityIntegrationTest` | 2 | 0 | 0 | 0 |
| `com.project.RlsEnforcementTest` | 10 | 0 | 0 | 0 |
| `com.project.ServiceUnitTests` | 7 | 0 | 0 | 0 |
| `com.project.SyncConflictTest` | 1 | 0 | 0 | 0 |
| `com.project.TenantIsolationAndSecurityTest` | 4 | 0 | 0 | 0 |
| `com.project.WebhookUrlPolicyTest` | 2 | 0 | 0 | 0 |
| **Total** | **125** | **0** | **0** | **0** |

---

## 2. Frontend (`@yasrah/web`) Quality Gates

- **Unit & Accessibility Tests (`pnpm --filter @yasrah/web test`):** **PASS** — 16 test files passed, 180 tests passed (Vitest).
- **Production Bundle (`pnpm --filter @yasrah/web exec vite build`):** **PASS** — 3,430 modules transformed; `dist/` bundle built cleanly after fixing `SettingsPage.tsx`.
- **TypeScript Check (`pnpm --filter @yasrah/web typecheck`):** **KNOWN G3 DRAFT BLOCKERS** — `SettingsPage.tsx` typecheck error fixed; remaining `tsc --noEmit` errors are isolated to two unrouted G3/Domain B draft files (`apps/web/src/modules/glass-engineering/pages/ConfigurationPage.tsx` and `apps/web/src/modules/glass-engineering/pages/CuttingOptimizationStockPage.tsx`). Neither file is routed in `apps/web/src/App.tsx`.

---

## 3. Mobile (`@yasrah/mobile`) Quality Gates

- **TypeScript Check (`pnpm --filter @yasrah/mobile typecheck`):** **PASS** (after fixing `expo-localization` and `httpClient` usage in `apps/mobile/src/shared/language.ts`).
- **Unit Tests (`pnpm --filter @yasrah/mobile test`):** **PASS** — 3 test suites passed, 12 tests passed (`offline-sync.test.ts`, `inventory-module.test.ts`, `mobile-ui.test.tsx`).

---

## 4. Fixes & Additions Completed in This Run

1. **Spring DI Constructor Fix:** Added `@Autowired` to the primary constructor of `CompanySettingsService` (resolving `NoSuchMethodException: <init>()` across `@SpringBootTest` suites).
2. **Schema-Validation & Missing Migrations:**
   - `V49__glass3d_configuration_link.sql`: Added `glass_configuration_id` to `glass_3d_configurations`.
   - `V50__glass_bom_routing_rules.sql`: Added `glass_bom_routing_rules` and `glass_operation_catalog` with fail-closed RLS and audit triggers.
3. **R6 Transactional Outbox Completion (`V48__outbox_r6_hardening.sql`):**
   - Added `locked_by`, `locked_until`, `replayed_at`, `replayed_by`, `(tenant_id, event_id)` unique index, and claiming index.
   - Implemented atomic `FOR UPDATE SKIP LOCKED` claiming on PostgreSQL (with synchronized fallback for H2), lease expiry crash recovery, per-event outcome commits, Micrometer counters (`yasrah.outbox.*`), and dead-letter inspection/replay endpoints in `IntegrationOutboxController`.
   - Verified in `OutboxR6LifecycleIntegrationTest` (3/3 pass).
4. **`@Version` Optimistic Locking Concurrency Tests:**
   - Added `OptimisticLockingConcurrencyTest` verifying real concurrent `ObjectOptimisticLockingFailureException` on `CustomerEntity`, `RawMaterialEntity`, and `WorkCenterEntity` (3/3 pass).
5. **JWT Authentication & Fail-Closed RLS Alignment (`V51__auth_user_tenant_lookup.sql`):**
   - Added `resolve_active_user_tenant_id(UUID)` (`SECURITY DEFINER`) and updated `JwtAuthenticationFilter` so `PLATFORM_SUPER_ADMIN` (`tenant_id IS NULL`) authenticates properly and cross-tenant `X-Tenant-Id` spoofing by company users returns `403 Forbidden` instead of `401 Unauthorized`.
   - Updated `CompanyUserDeactivationTest`, `MultiCompanyFeatureManagementIntegrationTest`, `OrderWorkflowIntegrationTest`, and `ProcurementModuleIntegrationTest` for fail-closed RLS context hygiene.
