# Phase 4 — Dependency & Foundation Audit (Checkpoint 1)

**Project:** Yasrah Glass ERP/MES 2.0
**Branch:** `fix/rbac-production-hardening`
**Date:** 2026-12-05
**Mode:** Read-only repository reassessment (no application code, migrations, configuration, frontend, or tests modified)
**Auditor role:** Principal Architect / Spring Modulith / Security / DB Auditor

> **Scope note:** This document is an evidence-based audit of the current repository state. It deliberately separates **confirmed** findings (verified in source/schema/reports) from **suspected** findings and **environment-blocked** verification. The only file created by this checkpoint is this document.

---

## A. Repository baseline (verified)

| Item | Verified reality | Evidence |
|---|---|---|
| Repository root | Monorepo: `backend/`, `apps/`, `packages/`, `docs/`, `database/`, `e2e/` | directory listing |
| Backend root | `backend/java` (Maven, single module) | `pom.xml` |
| Frontend root | `apps/web` (React + Vite + TS); `apps/mobile` (Expo) | `apps/`, `package.json` |
| Spring Boot | `3.4.13` | `pom.xml` parent |
| Java target | **Java 17** (`java.version`, `maven.compiler.release = 17`) | `backend/java/pom.xml:27-31` |
| Java runtime present | Temurin **21.0.13.1** | `java -version` |
| Spring Modulith | `1.3.4` | `pom.xml` |
| Architecture test libs | ArchUnit `1.3.0`, `spring-modulith-starter-test` | `pom.xml` |
| Database | PostgreSQL (Neon), Flyway `validate-on-migrate: true`, Hibernate `ddl-auto: validate`, `open-in-view: false` | `application.yml:24-37` |
| Migrations | **33** (`V1`…`V33`) | `src/main/resources/db/migration` |
| Backend source files | **447** `.java` under `src/main/java` | file count |
| Modules (direct subpackages of `com.project.modules`) | **26** (not 22) | directory listing |
| Module declarations | 23 use `@ApplicationModule`, **20 of them `Type.OPEN`**; 3 (`company`/`finance`/`subscription`) default-OPEN-ish without type override; only `procurement` uses `@NamedInterface` on `api`, `glassengineering/dto`, `reporting/api` | `package-info.java` files |
| Test classes | 28 backend test classes; 15 frontend test files | `src/test`, `apps/web` |
| Existing architecture docs | `docs/architecture/*`, `docs/security/*`, `docs/adr/*`, `docs/database/*` | directory listing |
| `docs/project/` | **does not exist** | — |

**Baseline discrepancies vs. the phase brief**
1. Brief states Java 21; the backend **compiles/targets Java 17** (`pom.xml`). Runtime JDK is 21.
2. Brief states ~22 modules; there are **26** modules. The `ArchitectureTest.ALL_MODULES` list still enumerates only **22** and omits `estimation`, `glass3dstudio`, `sitesurvey` (`ArchitectureTest.java:23-30`).
3. Brief states 33 migrations; confirmed 33.

---

## B. Module inventory

File counts and packages verified by directory scan. "Owned repositories" are the repositories physically located in `infrastructure/repository` (or `domain/repository`) of that module.

| # | Module | Base package | Public API packages | Internal / infra packages | Owned repositories (examples) |
|---|---|---|---|---|---|
| 1 | auditmanagement | `com.project.modules.auditmanagement` | `application.service` | `domain.model`, `infrastructure.repository` | `SecurityAuditLogRepository` |
| 2 | authorization | `com.project.modules.authorization` | `api` | `application.service`, `domain.model`, `infrastructure.repository`, `web.controller` | `Rbac*Repository`, `BranchRepository`, `DepartmentRepository`, `UserBranchAssignmentRepository` |
| 3 | companymanagement | `com.project.modules.companymanagement` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `CompanySettingsRepository` |
| 4 | crm | `com.project.modules.crm` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `CustomerRepository`, CRM repositories |
| 5 | estimation | `com.project.modules.estimation` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `Estimation*Repository`, `Boq*Repository` |
| 6 | featuremanagement | `com.project.modules.featuremanagement` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | Feature/tenant-feature repositories |
| 7 | finance | `com.project.modules.finance` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | GL/AP/AR/bank/tax repositories |
| 8 | glass3dstudio | `com.project.modules.glass3dstudio` | `application.service` | `domain.model`, `domain.repository`, `infrastructure`, `web` | Glass3D repositories |
| 9 | glassengineering | `com.project.modules.glassengineering` | `api`, `application.dto` (`@NamedInterface`) | `application.service`, `domain.model`, `infrastructure.repository`, `web` | `ProductRepository`, `GlassCuttingPatternRepository`, revision repo |
| 10 | identity | `com.project.modules.identity` | **none** (no `api`) | `domain.model`, `infrastructure.repository` | `UserRepository`, `MobileDeviceRepository` |
| 11 | infrastructure | `com.project.modules.infrastructure` | **none** | `repository` | `RawMaterialRepository` (`@NoRepositoryBean`, references inventory entity) |
| 12 | inventory | `com.project.modules.inventory` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `RawMaterialRepository`, `PackingBatchRepository` |
| 13 | observability | `com.project.modules.observability` | **none** | `infrastructure`, `web.controller` | — |
| 14 | organization | `com.project.modules.organization` | **none** (no `application`) | `domain.model`, `infrastructure.repository`, `web` | `WorkCenterRepository` |
| 15 | platformadmin | `com.project.modules.platformadmin` | `application.service` | `web.controller` | **none** (uses other modules' repos) |
| 16 | platformsettings | `com.project.modules.platformsettings` | `config`, `domain.exception` | `domain`, `web` | — |
| 17 | procurement | `com.project.modules.procurement` | `api` (`@NamedInterface("api")`) | `application.service`, `domain.model/event/service`, `infrastructure.repository`, `internal`, `web` | `Purchase*`, `Supplier*`, `GoodsReceipt*` repositories |
| 18 | production | `com.project.modules.production` | `api` | `application.service`, `domain.model`, `infrastructure.repository`, `internal`, `web` | `JobCardRepository`, `RoutingStepRepository`, `OperationRunRepository` |
| 19 | projects | `com.project.modules.projects` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `ProjectRepository`, project task/team repos |
| 20 | qualitymanagement | `com.project.modules.qualitymanagement` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `QcInspectionRepository`, `ReworkItemRepository` |
| 21 | reporting | `com.project.modules.reporting` | `api` (`@NamedInterface("api")`) | `application.service`, `domain.model`, `infrastructure.repository`, `internal`, `web` | `NotificationRepository`, `IntegrationOutboxEventRepository`, sync repos |
| 22 | sales | `com.project.modules.sales` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `ProductionOrderRepository`, `SalesOrderRepository`, `QuotationRepository` |
| 23 | security | `com.project.modules.security` | `api` | `application.service`, `domain.model`, `infrastructure`, `web` | `RefreshTokenRepository` |
| 24 | sitesurvey | `com.project.modules.sitesurvey` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | `SiteSurveyRepository`, `SiteSurveyOpeningRepository` |
| 25 | subscriptionmanagement | `com.project.modules.subscriptionmanagement` | `application.service` | `domain.model`, `infrastructure.repository`, `web` | subscription repositories |
| 26 | tenancy | `com.project.modules.tenancy` | `api` (`TenantContext`) | `domain.model`, `infrastructure` | `TenantRepository`, `CrossCompanyAccessGrantRepository` |

**Observation:** Most modules do not expose an explicit `api` package. Their `application.service` and `domain.model` packages are effectively public because Modulith encapsulation is not enforced (see §C/§H).

---

## C. Dependency findings

Static import analysis over all 447 Java sources (`import com.project.modules.<target>...`). Counting only cross-module imports.

### C.1 Dependency graph (fan-out / fan-in)

- **Highest fan-out:** `reporting` (14), `production` (13), `qualitymanagement` (12), `inventory` (10), `sales` (10), `companymanagement`/`platformadmin`/`procurement` (6), `authorization`/`security` (5).
- **Highest fan-in:** `tenancy` (19), `platformsettings` (16), `security` (12), `identity` (9), `glassengineering` (8), `reporting` (8).

### C.2 Circular dependencies (confirmed)

| Cycle | Modules | Severity |
|---|---|---|
| Platform cycle | `authorization → featuremanagement → security → authorization` | HIGH |
| Business cycle | `crm | glassengineering | inventory | organization | production | projects | qualitymanagement | reporting | sales` (9-module SCC) | CRITICAL |

Evidence: every edge in these SCCs was found as a compiled cross-module import. Examples: `AuthorizationEvaluator` imports `FeatureAccessService`; `FeatureAccessService` imports `TenantRepository`; `security` imports `authorization.PermissionService` and `identity.UserRepository`. `production` imports `sales.ProductionOrderRepository` and `sales.ProductionOrderEntity`; `sales.OrderService` imports `production.JobCardRepository`/`RoutingStepRepository`/`JobCardEntity`/`RoutingStepEntity`; `qualitymanagement.CertificateService` imports production, sales, projects, crm, glassengineering, organization entities/repositories.

### C.3 Cross-module repository access (confirmed) — representative table

Full scan found **60+ cross-module repository imports** in `application/service` classes. This is forbidden module-ownership violation (not legitimate `api` usage).

| Source → Target | Repository imported | Source file (evidence) | Severity |
|---|---|---|---|
| authorization → identity | `UserRepository` | `authorization/application/service/RoleManagementService.java` | HIGH |
| authorization → tenancy | `TenantRepository` | `authorization/application/service/AuthorizationEvaluator.java` | HIGH |
| companymanagement → identity | `UserRepository` | `companymanagement/application/service/CompanyAdminService.java` | HIGH |
| companymanagement → auditmanagement | `SecurityAuditLogRepository` | `companymanagement/application/service/CompanyAdminService.java` | MEDIUM |
| estimation → sitesurvey | `SiteSurveyRepository`, `SiteSurveyOpeningRepository` | `estimation/application/service/EstimationService.java` | HIGH |
| featuremanagement → tenancy | `TenantRepository`, `CrossCompanyAccessGrantRepository` | `featuremanagement/application/service/FeatureAccessService.java`, `web/.../FeatureAndBoundaryInterceptor.java` | HIGH |
| inventory → production | `JobCardRepository`, `RoutingStepRepository` | `inventory/application/service/PackingService.java` | HIGH |
| inventory → glassengineering | `GlassCuttingPatternRepository` | `inventory/application/service/RawMaterialService.java` | HIGH |
| inventory → organization | `WorkCenterRepository` | `inventory/application/service/PackingService.java` | HIGH |
| platformadmin → identity/tenancy/authorization/auditmanagement | `UserRepository`, `TenantRepository`, `RbacRoleRepository`, `RbacUserRoleRepository`, `SecurityAuditLogRepository`, `CrossCompanyAccessGrantRepository` | `platformadmin/application/service/GlobalUserService.java`, `PlatformAdminService.java` | HIGH |
| procurement → (none to business internals) | — | `procurement` is the only module with a hard ArchUnit rule protecting it | (control) |
| production → sales | `ProductionOrderRepository` | `production/application/service/JobCardService.java`, `ScanService.java`, `WorkflowService.java` | CRITICAL (cycle) |
| production → qualitymanagement | `QcInspectionRepository`, `ReworkItemRepository` | `production/application/service/JobCardService.java` | HIGH |
| production → crm / glassengineering / projects / organization / reporting / identity | `CustomerRepository`, `ProductRepository`, `ProjectRepository`, `WorkCenterRepository`, `NotificationRepository`, `UserRepository` | `production/application/service/{ScanService,WorkflowService,JobCardService,OperationsManagementService}.java` | HIGH |
| qualitymanagement → production/sales/projects/crm/glassengineering/organization/inventory | `JobCardRepository`, `RoutingStepRepository`, `OperationRunRepository`, `ProductionOrderRepository`, `ProjectRepository`, `CustomerRepository`, `ProductRepository`, `WorkCenterRepository`, `PackingBatchRepository` | `qualitymanagement/application/service/{CertificateService,QcService}.java` | HIGH |
| reporting → many business modules | `CustomerRepository`, `ProductRepository`, `WorkCenterRepository`, `JobCardRepository`, `RoutingStepRepository`, `ProjectRepository`, `ProductionOrderRepository`, `UserRepository`, `MobileDeviceRepository` | `reporting/application/service/{SyncService,NotificationService}.java` | HIGH |
| sales → production/crm/glassengineering/organization/projects | `JobCardRepository`, `RoutingStepRepository`, `CustomerRepository`, `ProductRepository`, `WorkCenterRepository`, `ProjectRepository` | `sales/application/service/OrderService.java` | CRITICAL (cycle) |
| security → identity/tenancy | `UserRepository`, `TenantRepository` | `security/application/service/AuthService.java`, `infrastructure/JwtAuthenticationFilter.java`, `web/controller/AuthController.java` | HIGH |
| infrastructure → inventory | `RawMaterialEntity` referenced by `@NoRepositoryBean RawMaterialRepository` | `infrastructure/repository/RawMaterialRepository.java` | HIGH (stray shared repository) |

### C.4 Cross-module domain-entity access (confirmed)

Direct use of another module's JPA entities/domain models (not DTOs) is pervasive. Representative:

- `sales.OrderService` constructs and persists `production.JobCardEntity`, `production.RoutingStepEntity`, `sales`/`production` enums together (cross-aggregate writes).
- `production.JobCardService` mutates `sales.ProductionOrderEntity` and `qualitymanagement.QcInspectionEntity`/`ReworkItemEntity`.
- `qualitymanagement.CertificateService` reads `crm.CustomerEntity`, `glassengineering.ProductEntity`, `projects.ProjectEntity`, `sales.ProductionOrderEntity`.
- `authorization` uses `identity.UserEntity`/`UserRole`; `security` uses `identity.UserEntity`.
- `platformadmin` returns JPA entities (`SecurityAuditLogEntity`, `RbacUserPermissionOverrideEntity`, `CrossCompanyAccessGrantEntity`) directly from controllers.

**Root cause:** modules were allowed to grow without a public-contract layer; `Type.OPEN` and the absence of `modules.verify()` mean nothing prevents cross-module entity/repository imports.

### C.5 Duplicate / stray code

- `com.project.modules.infrastructure.repository.RawMaterialRepository` is a `@NoRepositoryBean` interface that imports `inventory.domain.model.RawMaterialEntity`. It duplicates ownership and creates an `infrastructure → inventory` edge. (The real bean is `inventory.infrastructure.repository.RawMaterialRepository`.)

---

## D. Security findings (verified)

Authoritative path traced: `TenantFilter` → `JwtAuthenticationFilter` → `SecurityContext` → `UserPrincipal` → `PermissionService.resolveEffectivePermissionCodes` → `AuthorizationEvaluator` → service/repository.

| ID | Finding | Evidence | Severity |
|---|---|---|---|
| S1 | **Branch isolation is NOT enforced in business services.** `AuthorizationEvaluator.hasBranchAccess` / `hasDepartmentAccess` are `private`; `hasRecordAccess` is only called by `AuthorizationController` (`/authz/check-record`). No business query filters by branch. `RbacPermissionEngine` computes a `RecordScope` per permission but `resolveEffectivePermissionCodes` discards the scope; endpoint guards use boolean codes only. | `AuthorizationEvaluator.java:161-251`; `AuthorizationController.java:105`; `PermissionService.java:241-270`; only `branch_id`/`branch_code` columns are `user_branch_assignments` and `procurement.purchase_orders.branch_code` (`V31`, `V7`); no service filters by branch. | **CRITICAL** |
| S2 | **RLS is inert and fail-open.** Policies use `current_setting('app.current_tenant_id', true)` with `NULL = unrestricted`, but the GUC is **never set** anywhere in Java. | `V9`, `V11`, `V20`, `V27`, `V31`, `V32`, `V33`; grep for `set_config`/`app.current_tenant_id` in Java returns **0**. | HIGH |
| S3 | **Cross-tenant read/write in async/event listener.** `ProcurementInventoryEventListener.onGoodsAccepted` calls `rawMaterialRepository.findByCode(code)` with **no tenant scope**, then posts a movement. Repository method is unscoped. | `ProcurementInventoryEventListener.java:34`; `inventory/infrastructure/repository/RawMaterialRepository.java` (`findByCode`, `findByActiveTrueAndDeletedAtIsNullOrderByCodeAsc` unscoped) | HIGH |
| S4 | **Client-supplied `X-Tenant-Id` is partially trusted.** `TenantFilter` sets tenant from header/default before authentication; default is a hard-coded tenant (fail-open). `JwtAuthenticationFilter` rejects mismatch for company users with non-null tenant, but a non-platform user with `tenant_id = NULL` bypasses that check and inherits the header/default tenant. | `TenantFilter.java:48-95`; `JwtAuthenticationFilter.java:64-76` | HIGH (edge) |
| S5 | **`TenantFilter` constructor ambiguity disables domain-based resolution.** Two constructors, no `@Autowired`; Spring uses the no-arg constructor → `tenantRepository` is `null`, so Host/custom-domain resolution is skipped. Multi-tenant domain routing is therefore ineffective. | `TenantFilter.java:34-40` | HIGH (suspected at runtime; code-semantics certain) |
| S6 | **Missing tenant context falls back to default tenant, never rejected.** `TenantContext.currentOrDefault()` is used ~250 times; `requireTenantId()` has **zero callers**. Protected services silently scope to `DEFAULT_TENANT_ID` when context is absent (e.g., scheduled/async). | `TenantContext.java:28-39`; grep `requireTenantId` = 1 (definition only) | HIGH |
| S7 | **Platform Admin boundary is broad.** Class-level guard admits `PLATFORM_SUPPORT`; several methods have no method-level authorization (`GET /dashboard`, `/companies`, `/companies/{id}`, `/companies/{id}/health`, `/audit-logs`). Platform Super Admin bypasses every permission code in `hasPermission`. Platform entities returned directly. | `PlatformAdminController.java:26-135`; `AuthorizationEvaluator.java:137-139` | HIGH |
| S8 | **Permission cache is process-local and stale-prone.** Positive-only cache keyed `userId:permissionCode`, TTL 5 min, invalidated only by explicit calls; not cluster-aware. Revocation/role changes can be delayed. | `AuthorizationEvaluator.java:46-48,140-155,270-292` | MEDIUM |
| S9 | **Entity leakage in HTTP responses.** Dozens of controllers return JPA entities directly (`SalesController`, `CrmController`, `FinanceController`, `PlatformAdminController`, `InstallationController`, `AfterSalesAndProject360Controller`, `ProductionPlanningController`, `QcExtensionController`, `SiteSurveyController`, …), bypassing DTO contracts and risking lazy-load/serialization and mass-assignment exposure (`open-in-view=false`). | grep `public .*Entity` in `web/` yields 40+ matches | MEDIUM |
| S10 | **RBAC coverage is asymmetric.** 335 endpoint guards: 220 `@authz.hasPermission` (permission only, **no tenant check**), 91 `@authz.allow` (permission + tenant), 12 `hasAnyRole`, 10 `hasRole`. `hasPermission` does not validate tenant context. | grep counts; `AuthorizationEvaluator.java:88-155` | MEDIUM |

**Mitigating fact:** `JwtAuthenticationFilter` does enforce `X-Tenant-Id == principal.tenantId` for company users with a non-null tenant, which blocks the simplest cross-tenant header spoof. This is the main reason endpoint-level tenant isolation is partially effective despite `hasPermission` not checking tenant. It does **not** address branch scope (S1) or null-tenant users (S4).

---

## E. Transaction & JPA findings (verified)

| ID | Finding | Evidence | Severity |
|---|---|---|---|
| T1 | **No durable business-transaction outbox.** The `integration_outbox_events` table exists but has **no publisher/worker** — only manual CRUD (`IntegrationOutboxController` → `IntegrationOutboxService`). Business domain events are published in-process. | `V32` table; `IntegrationOutboxService`; only scheduler is `WebhookDeliveryScheduler` (dispatching `webhook_deliveries`, not `integration_outbox_events`). | HIGH |
| T2 | **Cross-module side effects use synchronous `@EventListener` inside the publisher's transaction.** `ProcurementService.approve/receive/completeInspection/updateInvoiceStatus` are `@Transactional` and publish events; `FinanceProcurementEventListener` and `ProcurementInventoryEventListener` run synchronously, join the same transaction, catch and swallow exceptions. A listener failure can leave the transaction rollback-only while the caller treats the operation as successful. Events are lost on crash. | `ProcurementService.java:480-532,709-750,816-837`; `FinanceProcurementEventListener.java:31-65`; `ProcurementInventoryEventListener.java:29-53` | HIGH |
| T3 | **No idempotent consumer tracking.** No `processed_events` table/entity anywhere. In-process listeners rely on single invocation; there is no dedupe if the mechanism is later made async/retried. | grep `processed_event` = 0 | HIGH |
| T4 | **Cross-aggregate transactions span modules.** e.g., `sales.OrderService.createOrder` writes `production_order` and `sales`-owned records; `JobCardService.close` writes production + sales order + webhook event + notifications in one transaction. Module ownership of aggregates is unclear; partial failures cross boundaries. | `sales/.../OrderService.java:94-160`; `production/.../JobCardService.java:285-314` | HIGH |
| T5 | **Web-layer transaction boundaries.** `ProductController`, `CustomerController`, `ProjectController` declare `@Transactional` at controller level, mixing web and persistence concerns. | `glassengineering/web/.../ProductController.java:34,101`; `crm/.../CustomerController.java:35,74`; `projects/.../ProjectController.java:34,78` | MEDIUM |
| T6 | **Entities returned outside transaction + `open-in-view=false`.** Controllers return entities; LazyInitialization risk and serialization coupling. | See S9; `application.yml:25` | MEDIUM |
| T7 | **Inconsistent optimistic locking.** Many core entities have `@Version`, but several (e.g., `SalesOrderEntity`, `QuotationEntity`, many finance/CRM child entities) do not, while being mutated concurrently. | grep `@Version` list vs entity inventory | MEDIUM |
| T8 | **`@Scheduled` background job without tenant iteration.** `WebhookDeliveryScheduler` runs global; webhook payloads are tenant-agnostic at delivery, but any future tenant-scoped scheduled work must establish/clear context explicitly (none does today). | `WebhookDeliveryScheduler.java:14-17`; `TenantContext` has no scheduled support | MEDIUM |

**Positive finding:** `integration_events` + `webhook_deliveries` (`V5`) is a genuinely solid **webhook delivery outbox**: idempotency key uniqueness, 30s lease token, retry with exponential backoff, max attempts, dead-letter via `FAILED`. `JobCardService.close` writes one `production_order.completed` event into it atomically within its transaction (`JobCardService.java:294-304`). This is a reusable foundation for the Phase 4 outbox — but it is **not** a general business-event outbox and is not fed by procurement/other domain events.

---

## F. Test baseline (actual results)

### F.1 Backend — existing surefire reports (dated 2026-12-05, not re-executed in this checkpoint)

| Metric | Value |
|---|---|
| Total tests | 87 |
| Passed | 59 |
| Failures | 1 |
| Errors | 27 |
| Skipped | 0 |

**Failure clusters (pre-existing):**
1. **Spring context load failure (26 of 27 errors):** `NotificationService` constructor throws `java.io.UncheckedIOException: Unable to establish loopback connection / SocketException: Invalid argument: connect`. This is an **environment/host networking restriction** on this machine, not a source defect, but it prevents all `@SpringBootTest` integration tests (AuthController, CentralizedRbac, CompanyUserDeactivation, MultiCompanyFeature, OrderWorkflow, Phase3, ProcurementModule, ProjectApplication, RbacSecurity, SyncConflict, …) from running here. **BLOCKED (environment).**
2. **`PostgresTestcontainersTest` errors:** Flyway `V15__estimation_costing_module.sql` fails on PostgreSQL 16 with `ERROR: type "numeral" does not exist`. **Confirmed real defect:** `V15` uses `unit NUMERAL` (line 39); PostgreSQL has `NUMERIC`, not `NUMERAL`. `V22` intends to fix the column to `VARCHAR` but cannot run because `V15` aborts first. Fresh databases / CI **cannot migrate**. **CRITICAL.**
3. **`Glass3dStudioRemediationTest` failure (1):** `Glass3dModelController.getModelsByCategory` lacks an explicit role/authority guard (assertion against controller source). **Confirmed, low functional severity** but indicates an endpoint-protection gap.

**Passing suites:** `ArchitectureTest` (5), `AuthorizationEvaluatorTest` (9), `CertificateServiceTest`, `DatabaseUrlEnvironmentPostProcessorTest`, `EstimationServiceRateCardTest`, `LifecycleMissingModulesTest`, `OperationsManagementServiceTest`, `ProcurementDomainServiceTest`, `RateLimitServiceTest`, `ServiceUnitTests`, `TenantIsolationAndSecurityTest`, `WebhookUrlPolicyTest` (unit-level).

> **Important:** `ArchitectureTest` passing does **not** validate module boundaries (see §H). It only asserts `modules.stream().count() >= 1`, a domain→web rule, a `.internal` package rule (almost no module uses `.internal` for repositories), and one procurement-only repository rule.

### F.2 Backend compilation (executed this checkpoint)

- Command: `backend/java/mvnw.cmd -o -q -DskipTests compile`
- Result: **PASS** (exit 0, no output).
- Note: runtime JDK 21 compiles code targeting release 17.

### F.3 Frontend (executed this checkpoint)

- Command: `npm run test:web` (Vitest 2.1.9)
- Result: **164 tests — 148 passed, 16 failed** (15 test files: 14 pass, 1 fail).
- All 16 failures are in `apps/web/src/platform/authorization/permissions.test.ts`:
  - "Username Fallback Resolution" (7) — expects username→operator-role mapping (e.g., `joseph → GRINDING_OPERATOR`), now returns `OPERATOR`.
  - "getUserPermissions" (2) — operator permission sets no longer split by sub-role.
  - "Navigation Filtering" (7) — category filtering returns empty/undefined.
- **Assessment:** pre-existing drift caused by the RBAC production-hardening change set (fallback map/role model changed, tests not updated). Not caused by this checkpoint. **Pre-existing failure.**

---

## G. Prioritized implementation roadmap

Ranked by security → data integrity → architecture → business impact → dependency order.

**P0 — Security (must precede feature work)**
1. **S1 Branch scope:** make `hasBranchAccess`/`hasDepartmentAccess` publicly usable (or expose a `@authz` record-scope check), persist `branch_id` on branch-owned business records (forward-only migration), and invoke record-scope validation in the owning services/queries. Reject missing branch context where required. *(Depends on agreeing which tables are branch-scoped.)*
2. **S2/S6 Tenant fail-closed:** set `app.current_tenant_id` per transaction (or remove inert RLS), replace `currentOrDefault()` at protected boundaries with `requireTenantId()`, and reject missing tenant context. Keep platform paths explicit.
3. **S3 Tenant-scoped repository methods:** remove/scope `RawMaterialRepository.findByCode`; require `(tenantId, code)`.
4. **S4/S5 Tenant header & filter:** make header validation unconditional (reject null-tenant company users), fix `TenantFilter` constructor injection, remove default-tenant fallback for authenticated traffic.
5. **S7 Platform admin:** replace broad class-level role guard with explicit per-endpoint permissions; stop returning entities; audit platform operations.
6. **S9 DTO boundary:** introduce response DTOs for entity-leaking controllers (incremental, prioritized by sensitivity: platform, finance, sales).

**P0 — Data integrity**
7. **V15 migration fix without editing applied migration:** add a new forward-only migration that is a no-op if `unit` is already `VARCHAR`, and make fresh provisioning work (validate against PostgreSQL 16 Testcontainers). Investigate why `V15` shipped with `NUMERAL` and add a migration lint/smoke job.
8. **T1/T2/T3 Transactional outbox + idempotency:** reuse the proven `integration_events`/`webhook_deliveries` pattern (lease, backoff, max attempts). Add a business outbox publisher (claim with `FOR UPDATE SKIP LOCKED` or optimistic lease), wire domain events to it atomically, add `processed_events(consumer_name, event_id)` for consumers. Replace synchronous cross-module `@EventListener` side effects with durable, tenant-preserving handlers.

**P1 — Architecture**
9. **C.2/C.3/C.4 Module boundaries:** break the 9-module business cycle and the platform cycle. Introduce small public `api` contracts (immutable DTOs + application services) for the highest-traffic edges: production↔sales, quality↔production, reporting↔business, authorization↔identity/tenancy, security↔identity. Do this incrementally, edge by edge, with tests.
10. **C.5** remove the stray `infrastructure` repository.

**P1 — Enforcement & correctness**
11. Strengthen `ArchitectureTest`: call `modules.verify()`; include all 26 modules; forbid cross-module `infrastructure.*`/`domain.model` imports globally (not just procurement); forbid cross-module repository imports; add cycle assertions. New violations must fail the build.
12. **T5/T6/T7** move transactions into application services, return DTOs, add optimistic locking where missing.

**P2 — Verification/observability**
13. Add security regression tests (cross-tenant, cross-branch, multi-branch, missing context, platform boundary) that run in CI with a real PostgreSQL (Testcontainers) and a working network profile.
14. Add outbox/consumer metrics (pending, failed, retry count, oldest unpublished, latency) without logging payloads.
15. Stabilize the 16 frontend `permissions.test.ts` failures (align tests with the hardened RBAC model) — do not weaken assertions; fix the intended behavior.

**Sequencing rationale:** V15 blocks any fresh environment; tenant/branch fail-closed and the unscoped repository are exploitable; the outbox protects money/inventory effects; module cycles are large but can be unwound edge-by-edge after the security/data guarantees are in place.

---

## H. Confirmations, suspicions, and what could not be verified

### Confirmed (source/schema/report evidence)
- 26 modules; 33 migrations; 447 backend Java files.
- POM targets Java 17 (brief says 21).
- Two dependency cycles and pervasive cross-module repository/entity access.
- RLS policies exist but GUC never set (inert, fail-open).
- Branch/department checks are private and only reachable via `/authz/check-record`; no business query enforces branch.
- `TenantContext.currentOrDefault()` used ~250×; `requireTenantId()` unused.
- No business outbox publisher, no `processed_events`.
- `V15` uses invalid `NUMERAL` and breaks a fresh PostgreSQL 16 migration.
- `ArchitectureTest` is weak (`>= 1` module, no `verify()`, missing 3 modules, procurement-only repo rule).
- Frontend: 148/164 pass; 16 pre-existing failures in `permissions.test.ts`.
- Backend compiles offline.
- `RawMaterialRepository.findByCode` is tenant-unscoped and used from a cross-module listener.

### Suspected (needs runtime confirmation)
- `TenantFilter`'s no-arg constructor is selected by Spring, disabling domain-based tenant resolution (code-semantics strongly indicate this; not observed at runtime here).
- Entities returned from controllers with `open-in-view=false` may throw `LazyInitializationException` on some endpoints (depends on fetched associations).
- Missing `@Version` on some entities may permit lost updates under concurrency.

### Not verified / blocked
- **Full backend integration/security suite** could not be re-run in this checkpoint due to the host loopback-socket failure (`SocketException: Invalid argument: connect`). The 27 errors are from the existing same-day surefire reports; they are environmental in this sandbox but must be re-run in CI with a working PostgreSQL/Testcontainers/network profile.
- No production/staging database was inspected; RLS behavior, actual applied-migration history, and data distribution are unverified. The `V15` defect is proven against a fresh PostgreSQL 16 container only.
- Frontend E2E (Playwright/Maestro/k6) was not executed.
- No modification was made to application code, migrations, configuration, frontend, or existing tests. `git status` shows only two pre-existing untracked helper files (`audit_deps.py`, `module_list.txt`) and this new audit document.

---

## Checkpoint 1 verdict

The repository is a **functioning modular monolith with a real RBAC foundation**, but module encapsulation is **not actually enforced**, branch-level data isolation is **not implemented in business flows**, RLS is **inert**, durable business-event handling is **absent**, and a **broken `V15` migration blocks fresh provisioning**. These are the highest-risk items to resolve before Glass Engineering / MES / Business Lifecycle / Finance build on the foundation.

**Recommendation:** approve Checkpoint 2 (module boundaries) only together with P0 security items S1–S4 and the V15 fix, because module refactoring that ignores the tenant/branch gap can move the vulnerability around without closing it.

---

*End of Phase 4 Checkpoint 1 audit. No implementation performed. Awaiting explicit approval before Checkpoint 2.*
