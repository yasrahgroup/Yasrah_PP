# YASRAH GLASS INTELLIGENCE — Architecture Assessment

**Document Status:** Phase 0 Canonical Deliverable (Shard A)  
**Repository Baseline:** `d:\AZR\Products\POC\Yasrah\Yasrah_PP` (branch `fix/rbac-production-hardening`)  
**Supersedes / Extends:** `docs/adr/0001-modular-monolith-and-tenancy.md`

---

## 1. Spring Modulith & ArchUnit Boundary Assessment

The backend (`backend/java`) is structured as a single-deployable **Spring Modulith 1.3.4** modular monolith under `com.project.modules.*`, verified at test time by `backend/java/src/test/java/com/project/ArchitectureTest.java` and structurally by `tools/repository-audit/audit-boundaries.mjs`.

### 1.1 Module Metadata & Boundary Audit

| Finding | Exact Repository Evidence | Impact | M0 / Target Remediation |
|---|---|---|---|
| **Missing `package-info.java` on active modules** | `com.project.modules.estimation` and `com.project.modules.sitesurvey` have no `package-info.java` (`@ApplicationModule`). | Spring Modulith treats them inconsistently or unannotated during module graph verification; `audit-boundaries.mjs` excludes them. | Add `package-info.java` (`Type.OPEN`) to `estimation` and `sitesurvey` in M0. |
| **Orphan `infrastructure` package** | `com.project.modules.infrastructure.repository.RawMaterialRepository` (`@NoRepositoryBean`) has zero callers; active repo is `com.project.modules.inventory.infrastructure.repository.RawMaterialRepository`. | Inflates `ArchitectureTest.ALL_MODULES` to 26 and violates domain ownership of `RawMaterialEntity`. | Delete `modules/infrastructure/repository/RawMaterialRepository.java` in M0; align `ALL_MODULES` = **25** modules. |
| **Parity drift between `ArchitectureTest` and `audit-boundaries.mjs`** | `ArchitectureTest.ALL_MODULES` lists **26** names (incl. `estimation`, `sitesurvey`, `infrastructure`), while `audit-boundaries.mjs` `REQUIRED_BACKEND_MODULES` lists **23** names (missing `estimation` & `sitesurvey`). | CI repository boundary audit (`npm run audit:boundaries`) does not verify `estimation` or `sitesurvey`. | Synchronize `ArchitectureTest.ALL_MODULES` and `REQUIRED_BACKEND_MODULES` 1:1 to **25** modules in M0 (growing to 26 in M3, 27 in M4, 28 in M5). |
| **Closed vs Open modules** | `companymanagement`, `finance`, and `subscriptionmanagement` omit `type = Type.OPEN` (default closed in Spring Modulith). All other 20 annotated modules use `Type.OPEN`. Only `glassengineering.application.dto` (`@NamedInterface("dto")`) and `reporting.api` (`@NamedInterface("api")`) declare named interfaces. | Closed modules block external spring-modulith package dependencies unless an `api` subpackage has `@NamedInterface("api")` or callers declare `allowedDependencies`. Currently `estimation` imports `sales`/`sitesurvey`, and `production`/`inventory`/`sales` import across `OPEN` modules directly via repositories. | Keep `companymanagement`, `finance`, `subscriptionmanagement` closed; add `@NamedInterface("api")` on `finance.api` (M1) and enforce `api/` port + domain event contracts for all new code. |
| **Direct cross-module repository injection** | `SyncService` (`reporting`) injects 7 external repositories (`CustomerRepository`, `ProjectRepository`, `ProductRepository`, `WorkCenterRepository`, `ProductionOrderRepository`, `JobCardRepository`, `RoutingStepRepository`). `EstimationService` (`estimation`) injects `SiteSurveyRepository` and `SiteSurveyOpeningRepository`. | Tight coupling to persistence internals prevents independent schema refactoring and complicates Modulith strictness. | Prohibit external `infrastructure.repository.*` injection in all M1–M6 modules; gradually migrate legacy callers behind `@NamedInterface("api")` ports. |

### 1.2 ArchUnit Enforced Rules (`ArchitectureTest.java`)
1. `modulithDiscoversAllPlatformAndBusinessModules` — exact match against `ALL_MODULES`.
2. `domainLayerMustNotDependOnWebLayer` — `..domain..` cannot depend on `..web..`.
3. `internalPackagesMustNotBeAccessedFromOtherModules` — `com.project.modules.<mod>.internal..` is strictly module-private.
4. `modulesMustNotDependOnPlatformSettingsInternalOrWeb` — external modules cannot access `platformsettings.web..`.
5. `procurementModuleMustNotAccessOtherModuleRepositories` — `procurement` is explicitly barred from external `infrastructure..` packages and declares `allowedDependencies` in `package-info.java`.

---

## 2. Controller DTO vs Raw `@Entity` API Audit

Rule R2 prohibits exposing JPA `@Entity` persistence models directly in REST APIs. An exhaustive static audit of all **45** `*Controller.java` classes shows:

- **25 Controllers are DTO-only / clean:** `CompanyController`, `Glass3dCategoryController`, `Glass3dConfigurationController`, `Glass3dExportController`, `Glass3dModelController`, `DispatchController`, `PackingController`, `RawMaterialController`, `HealthController`, `ProcurementController`, `JobCardController`, `OperationsManagementController`, `ScanController`, `WorkflowController`, `QcController`, `DashboardController`, `IntegrationController`, `NotificationController`, `RecordController`, `ReportController`, `SyncController`, `OrderController`, `SubscriptionController`, plus `AuthorizationController` / `FeatureController` / `AuthController` (internal entity lookups only, DTO responses).
- **17 Controllers return raw JPA `@Entity` objects in one or more endpoints (Technical Debt):**

| Controller | Module | Methods Returning `@Entity` | Target Remediation Milestone |
|---|---|---|---|
| `FinanceController` | `finance` | 18 methods (`FinanceSettingsEntity`, `InvoiceEntity`, `JournalEntryEntity`, `ChartOfAccountEntity`, etc.) | M1 (new endpoints DTO-only; refactor touched endpoints), M5/M6 full DTO sweep |
| `InstallationController` | `projects` | 23 methods (`InstallationTeamEntity`, `InstallationTaskEntity`, `HandoverChecklistEntity`, etc.) | M4 (`projects` facade/warranty increment) |
| `CrmController` | `crm` | 16 methods (`CustomerContactEntity`, `CrmLeadEntity`, `CrmOpportunityEntity`, etc.) | M1 (Opportunity conversion & touched endpoints) |
| `SalesController` | `sales` | 11 methods (`SalesEnquiryEntity`, `QuotationEntity`, `SalesOrderEntity`, etc.) | M1/M3 (touched quotation/order endpoints) |
| `SiteSurveyController` | `sitesurvey` | 8 methods (`SiteSurveyEntity`, `SiteSurveyOpeningEntity`, etc.) | M4 (`sitesurvey` 2D/3D increment) |
| `AfterSalesAndProject360Controller` | `projects` | 7 methods (`ProjectLifecycleReferenceEntity`, `ProjectWarrantyEntity`, `AfterSalesServiceTicketEntity`) | M3/M4 (portal ticket & warranty APIs) |
| `ProductionPlanningController` | `production` | 6 methods (`MachineEntity`, `ProductionScheduleEntity`, etc.) | **M1** (mandatory refactor during Finite-Capacity Scheduling) |
| `CompanyAdminController` | `companymanagement` | 5 methods (`SecurityAuditLogEntity`, `DepartmentEntity`, etc.) | M6 (enterprise admin/compliance sweep) |
| `PlatformAdminController` | `platformadmin` | 5 methods (`SecurityAuditLogEntity`, etc.) | M6 (SaaS admin sweep) |
| `EstimationController` | `estimation` | 4 methods (`TaxConfigurationEntity`, `EstimationRecordEntity`, etc.) | **M1** (mandatory refactor during Cost/BOQ updates) |
| `EngineeringDesignRevisionController` | `glassengineering` | 4 methods (`EngineeringDesignRevisionEntity`) | M1 (when extended for glass spec revisions) |
| `QcExtensionController` | `qualitymanagement` | 4 methods (`QcInspectionTemplateEntity`, `QcDefectCategoryEntity`) | **M1** (mandatory refactor during Quality Intelligence) |
| `IntegrationOutboxController` | `reporting` | 3 methods (`IntegrationOutboxEventEntity`) | M1 (outbox dispatcher/DLQ endpoints) |
| `BoqController` | `estimation` | 2 methods (`BoqRecordEntity`) | M1/M4 |
| `InventoryExtensionController` | `inventory` | 2 methods (`WarehouseRackEntity`) | M1/M4 |
| `CustomerController`, `ProductController`, `WorkCenterController`, `ProjectController` | `crm`, `glassengineering`, `organization`, `projects` | 1 method each | Remediate whenever touched in M1–M6 |

---

## 3. Canonical Multi-Tenancy & PostgreSQL RLS Session-Variable Contract

### 3.1 Current Implementation & Identified Defect
Inspected files: `TenantFilter.java`, `JwtAuthenticationFilter.java`, `TenantAwareDataSourceConfig.java`, `TenantAwareDataSourceProxy.java`, and `V35`–`V39`.

1. **Autocommit `SET LOCAL` bug in HTTP Filters:** Both `TenantFilter` (order `HIGHEST_PRECEDENCE + 2`) and `JwtAuthenticationFilter` execute `jdbcTemplate.execute("SET LOCAL app.current_tenant_id = ...")` (and `SET LOCAL app.current_user_role = ...`) **outside a database transaction**. Because `TenantAwareDataSourceConfig` sets `config.setAutoCommit(true)` on HikariCP, `SET LOCAL` takes effect only for that single statement and immediately resets—and worse, checking out a connection just for `SET LOCAL` creates unnecessary pool round-trips.
2. **Default Tenant Fallback in `TenantFilter`:** Lines 88–90 of `TenantFilter.java` fall back to `TenantContext.DEFAULT_TENANT_ID` (`00000000-0000-0000-0000-000000000001`) when no `X-Tenant-Id` header or matching host is present. While `JwtAuthenticationFilter` later overwrites `TenantContext` for authenticated company users (or clears it for platform roles without a tenant), any unauthenticated or background path reaching `TenantFilter` inherits `DEFAULT_TENANT_ID` instead of failing closed.
3. **Authoritative Connection Proxy (`TenantAwareDataSourceProxy`):** `TenantAwareDataSourceProxy.getConnection()` runs on every Hikari checkout (active when `spring.datasource.driver-class-name=org.postgresql.Driver`):
   - Queries `pg_roles` (cached for pooled connections) to determine if `session_user` has `rolsuper OR rolbypassrls`.
   - Executes `SET ROLE rls_test_user` (a `NOLOGIN NOINHERIT` restricted role created in `V36` and granted to `current_user` in `V37`, with schema `USAGE` in `V38`)—failing closed with `SQLException` if `SET ROLE` fails.
   - Executes connection-scoped `SET app.current_tenant_id = '<uuid>'` (or `''` when `TenantContext.getTenantId() == null`).
4. **PostgreSQL RLS Predicate (`V36`):**
   - `has_platform_super_admin_role()` checks `pg_has_role(current_role, 'platform_super_admin', 'member')` — **no longer trusting `app.current_user_role`**.
   - `rls_tenant_isolation_check(table_tenant_id UUID)` returns `has_platform_super_admin_role()` when `current_tenant_context()` is `NULL`, otherwise `table_tenant_id = current_tenant_context()`.

### 3.2 Canonical Target Contract (To Enforce in M0)
```
HTTP Request
  ├── TenantFilter (no JDBC calls): extracts X-Tenant-Id / Host only if present; NEVER silently assumes DEFAULT_TENANT_ID for auth-required paths; manages TenantContext + MDC + finally { TenantContext.clear(); MDC.remove("tenantId"); }
  └── JwtAuthenticationFilter (no JDBC SET LOCAL): authenticates UserEntity from DB ->
        ├── Company/Portal User: rejects mismatched X-Tenant-Id with HTTP 403; binds TenantContext = user.getTenantId()
        └── Platform Role: binds X-Tenant-Id if supplied (grant-checked by FeatureAndBoundaryInterceptor), else TenantContext.clear()
         │
         ▼
Service / Repository (@Transactional)
         │
         ▼
TenantAwareDataSourceProxy.getConnection()
  ├── SET ROLE rls_test_user  (mandatory if login role is superuser or BYPASSRLS; fail-closed)
  └── SET app.current_tenant_id = '<TenantContext UUID or empty>'
         │
         ▼
PostgreSQL RLS Policy (USING + WITH CHECK -> rls_tenant_isolation_check(tenant_id))
```

- **Background / `@Scheduled` Jobs:** Every scheduled job (such as `WebhookDeliveryScheduler`, M1 `OutboxDispatcherScheduler`, M4 telemetry rollup/purge, M5 forecasting/anomaly) MUST explicitly iterate active tenants and wrap each unit of work in `TenantContext.setTenantId(t)` / `try ... finally { TenantContext.clear(); }`.

---

## 4. Security Baseline Assessment

| Area | Current State | Assessment & Hardening Required |
|---|---|---|
| **Authentication & Tokens** | Stateless JWT (`JJWT 0.12.6`, BCrypt strength 12, refresh token rotation via `refresh_tokens`, token revocation service, `RateLimitService`). `SecurityConfig` permits `/health`, `/`, `/docs/**`, `/swagger-ui/**`, `/openapi.json/**`, `/actuator/health`, `/api/v1/auth/{login,refresh,logout}`. | **Good.** In M6 add OIDC/SAML SSO adapter & TOTP MFA verification (`users.mfa_enabled`, `mfa_secret` columns already exist from `V20`). |
| **RBAC & Record Scope** | `@PreAuthorize("@authz.allow(...)")` / `@authz.hasPermission(...)` backed by `PermissionService` + `RbacPermissionEngine` (`ALLOW`/`DENY`, `RecordScope` `OWN < ASSIGNED < DEPARTMENT < BRANCH < COMPANY`). | **Partial:** `AuthorizationEvaluator.hasRecordAccess(...)` is not yet wired into all record-level endpoints, and `UserRole` lacks Customer/Dealer portal roles (M3). |
| **Feature Registry & Boundary** | `FeatureAndBoundaryInterceptor` enforces active `CrossCompanyAccessGrantEntity` for `PLATFORM_SUPER_ADMIN` accessing `/api/v1/**` + checks `ROUTE_FEATURE_MAP` + emits `X-Feature-Config-Version`. | **Good**, but `ROUTE_FEATURE_MAP` must be expanded for M1–M6 routes (`site-surveys`, `estimations`, `passports`, `portal`, `smart-factory`, `ai`, `gst`) and new features seeded `default_available = false` until verified. |
| **Webhook SSRF & Crypto** | `WebhookService` uses `WebhookUrlPolicy` (SSRF protection), disables HTTP redirects, enforces 64 KiB payload & 1 KiB response limits, AES-GCM encrypted signing secrets, HMAC-SHA256 signatures, lease-based retry (`MAX_ATTEMPTS = 8`). | **Strong.** |
| **Audit Logging** | `SecurityAuditService` writes in `Propagation.REQUIRES_NEW` to `security_audit_logs` protected by V10 append-only DB triggers; `V36` adds `rls_audit_log` + `trg_rls_audit`. | **Strong.** Extend `SecurityAuditService` coverage to AI tool invocations, AI approval decisions, and portal quote approvals. |
| **AI & Telemetry Guardrails** | Not yet implemented. | Must enforce typed Java `AiQueryPort` (zero LLM SQL), `PENDING_APPROVAL` human gates (ADR-0004), and bounded `machine_telemetry_ring` partitioning (ADR-0003). |

---

## 5. Technical Debt & Baseline Blockers Register

| ID | Category | Description & Evidence | Severity | Resolution Milestone |
|---|---|---|---|---|
| **TD-01** | **Blocker / Test** | Reported failures in `RlsEnforcementTest` & `SyncConflictTest` (plus earlier baseline failures in `Glass3dStudioRemediationTest`, `ProcurementModuleIntegrationTest`, `RbacSecurityIntegrationTest`). | **Critical** | **M0** |
| **TD-02** | **Security / Tenancy** | `TenantFilter` & `JwtAuthenticationFilter` execute no-op autocommit `SET LOCAL` queries; `TenantFilter` defaults to `DEFAULT_TENANT_ID`. | **High** | **M0** |
| **TD-03** | **Modularity** | `estimation` & `sitesurvey` lack `package-info.java`; orphan `infrastructure/repository/RawMaterialRepository.java` exists; `audit-boundaries.mjs` (23) vs `ArchitectureTest` (26) mismatch. | **High** | **M0** |
| **TD-04** | **Database / RLS** | `V36__rls_security_hardening.sql` lists several assumed table names (`goods_receipts`, `stock_items`, `estimation_items`, `design_records`) while missing actual tables (`goods_receipt_notes`, `raw_material_stock`, `estimation_record_items`, `engineering_design_revisions`, `site_surveys`, `glass_3d_*`, `cutting_optimization_runs`, `raw_material_consumption`). | **High** | **M0/M1** (audit & harden in `V40`/`V41`) |
| **TD-05** | **API Contracts** | 17 of 45 controllers return JPA `@Entity` classes directly instead of DTOs/records. | **Medium** | **M1–M6** (mandatory on touched controllers) |
| **TD-06** | **Eventing / Outbox** | `IntegrationOutboxService` supports enqueue & manual status update, but has no `@Scheduled` outbox dispatcher, automatic exponential backoff retry, or dead-letter consumer, and lifecycle services rarely publish domain events to it. | **High** | **M1** |
| **TD-07** | **Schema Overlap** | `V15` created `estimations`, `estimation_line_items`, `cost_templates`, `quotation_versions`, `cutting_optimization_runs`, `raw_material_consumption`, while `EstimationService` uses `V16` `estimation_records`/`estimation_record_items`. | **Medium** | **M1** (`V41` reconciles FKs to `estimation_records`) |
| **TD-08** | **Concurrency** | Only 24 of 120 entities declare `@Version`; critical financial (`invoices`, `payments`, `journal_entries`) and stock (`raw_material_stock` has `@Version`, `raw_material_movements` does not) entities need full optimistic locking audit. | **Medium** | **M1** |
| **TD-09** | **Web & Mobile Authz** | Duplicate `SiteSurveyPage.tsx` (`sales` vs `sitesurvey`); `apps/mobile/src/platform/authorization/role-access.ts` uses simplified 6-role string checks instead of full `PermissionContext` granularity. | **Medium** | **M2 / M6** |
