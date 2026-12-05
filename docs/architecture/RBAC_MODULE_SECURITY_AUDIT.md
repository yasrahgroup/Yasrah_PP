# Yasrah Glass ERP — RBAC, Module & Security Audit (Stage 1–3)

Date: 2026-12-01 · Branch: `fix/rbac-production-hardening` · Auditor: Devin

## 1. Existing architecture audit

| Component | Implementation | Location |
|---|---|---|
| Backend | Spring Boot 3.4.13 modular monolith (Spring Modulith), Java 17, `com.project.modules.*` | `backend/java` |
| AuthN | Stateless JWT (HS256, 60 min) + rotating refresh tokens with reuse detection (`RefreshTokenReuseService`), login rate limiting, BCrypt(12) | `modules/security` |
| AuthZ (legacy) | `Permission` enum (~40 dot-codes) + hardcoded `ROLE_PERMISSIONS` in `PermissionService`; `@PreAuthorize` on ~300 endpoints | `modules/authorization` |
| AuthZ (RBAC engine) | `rbac_*` tables (V20): roles, role_permissions, user_roles, overrides, assignment history; `RbacPermissionEngine` (13 modules × actions, RecordScope, DENY-wins) | `modules/authorization` |
| Tenancy | `TenantContext` ThreadLocal + `TenantFilter` (X-Tenant-Id / custom domain / default); manual `findBy…AndTenantId` scoping; dormant Postgres RLS (`app.current_tenant_id` never set) | `modules/tenancy` |
| Features | `platform_features`/`tenant_features` registry seeded by `FeatureRegistryInitializer`; `FeatureAndBoundaryInterceptor` → 403 on disabled; `FeatureAccessService` hierarchy/dependency eval | `modules/featuremanagement` |
| Audit | Append-only `security_audit_log` via `SecurityAuditService` (REQUIRES_NEW) | `modules/auditmanagement` |
| Frontend | React 18 + Vite, `PermissionProvider`/`path-permissions`/`permissions.ts` role map, `FeatureContext`, `PermissionRouteGuard` | `apps/web/src/platform` |
| E2E | Playwright 1.65 (`*.api.spec.ts`, `*.web.spec.ts`), 29 personas × 4 tenants, Maestro mobile flows, k6 | `e2e/` |

## 2. Existing vs target module mapping

Backend modules present: auditmanagement, authorization, companymanagement, crm, estimation, featuremanagement, finance, glass3dstudio, glassengineering, identity, infrastructure, inventory, observability, organization, platformadmin, platformsettings, procurement, production, projects, qualitymanagement, reporting, sales, security, sitesurvey, subscriptionmanagement, tenancy.

Frontend modules: crm, dashboard, finance, glass-engineering, glass3dstudio, inventory, organization, platform-admin, procurement, production, projects, quality, reporting, sales, sitesurvey.

Gaps vs the 36-module target: no dedicated HR/payroll, documents/DMS, maintenance/assets, portals (customer/supplier), or integrations modules exist in code — these are aspirational in the target spec. Existing modules map onto ~20 of the 36 rows.

## 3. Role & permission audit findings

- `users.role` CHECK constraint allows 33 roles (V20/V25); `UserRole` enum mirrors it.
- Missing permission-map entries fixed in this change set: `ESTIMATOR`, `ASSEMBLY_OPERATOR`, `CUTTING_OPERATOR`, `GRINDING_OPERATOR`, `TEMPERING_OPERATOR`, `IGU_ASSEMBLY_OPERATOR` (previously resolved to empty permission sets).
- `PLATFORM_SUPPORT` and `PLATFORM_SUPPORT_ADMIN` had identical permissions.
- Target roles not present in `UserRole`: GENERAL_MANAGER, OPERATIONS_MANAGER, FINANCE_MANAGER exists, HR_MANAGER, PURCHASE_MANAGER (PROCUREMENT_MANAGER used), SITE_SUPERVISOR, SITE_TECHNICIAN, DRIVER_LOGISTICS, EMPLOYEE, CUSTOMER_PORTAL_USER, SUPPLIER_PORTAL_USER, BRANCH_MANAGER, WAREHOUSE_MANAGER — require either enum extension + migration or mapping to custom `rbac_roles`/`company_roles`.
- Two parallel custom-role mechanisms exist: `rbac_roles` (normalized) and `company_roles` (JSON permissions). Consolidation recommended.

## 4. Critical findings remediated in this change set

1. Feature write endpoints (`PUT /platform/features/{key}`, `PUT /platform/companies/{id}/features`, `POST .../demo-preset`) were gated by `PLATFORM.FEATURE_CONFIGURATION.MANAGE` (held by PLATFORM_ADMIN). Now restricted to `PLATFORM_SUPER_ADMIN`.
2. `PermissionService` role map gaps for 6 roles (above).
3. `PermissionAction` extended with UPDATE, EXECUTE, COMPLETE, CANCEL, MANAGE; V31 migration widens `rbac_*` CHECK constraints.
4. Branch master data + `user_branch_assignments` added (V31); `AuthorizationEvaluator.hasBranchAccess/hasDepartmentAccess` implemented (previously stubs returning true for all non-platform users).
5. `UserPrincipal` now carries `department`/`branch` for scope checks.
6. Procurement controller: 30 endpoints switched from `hasAnyRole('ADMIN','MANAGER',…)` (matched **no seeded role** — effectively locked) to `@authz.hasPermission('PROCUREMENT.READ'/'WRITE')`.
7. Maker-checker self-approval prevention added: purchase orders (`createdBy`), purchase requisitions (`requestedBy`), sales quotations (`createdBy`), estimations (`createdBy`).
8. Frontend: `PermissionContext` now uses the authenticated `authzApi` client (raw `fetch` had no Authorization header → always 401) and fails closed; `USERNAME_ROLE_FALLBACK` removed; procurement routes wrapped in `PermissionRouteGuard`; `/machines` and 9 procurement paths added to `PATH_PERMISSIONS`; `hasFeatureAccess` fails closed when feature set unavailable; route guards extracted to `app/router/guards.tsx`.

## 5. Remaining gaps (not yet remediated)

- ~118 other endpoints still use `hasAnyRole('ADMIN','MANAGER',…)` role lists that no seeded persona satisfies — same lockout bug as procurement. Needs a systematic migration to permission codes.
- Postgres RLS is inert: `app.current_tenant_id` GUC is never set, and the policy is fail-open when unset. Activating it requires per-transaction GUC wiring plus fail-closed policies — high risk, deferred.
- `TenantContext.currentOrDefault()` falls back to the default tenant (fail-open) for missing tenant context.
- No warehouse/project-level `RecordScope` values or assignment tables; `hasRecordAccess` is only invoked by `/authz/check-record`, not wired into business services.
- No configurable approval limits, multi-level approvals, or approval-history entity; maker-checker is point-wise only.
- Frontend route guards still evaluate the hardcoded `ROLE_PERMISSION_MAP`/`path-permissions`, not the fetched effective-permission set (custom RBAC roles won't reflect in UI until wired).
- `RBACProvider`, `ModuleAccess`, `RouteGuard`, `PermissionGate`, `DashboardWidget` remain dead code with latent platform-role bypasses.
- `LoginPage` quick-login tries hardcoded demo passwords (dev backdoor).
- Missing modules for HR/payroll, documents, maintenance, portals, integrations; missing E2E suites E2E-10 (HR/payroll), parts of E2E-07/11/12; no true cross-module workflow specs.
- `mobile`/`performance` modes in `run-e2e.mjs` fall through to running all Playwright projects.
