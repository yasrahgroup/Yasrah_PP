# Yasrah Glass ERP/MES 2.0 — G1 Security Verification Report

**Date:** 2026-12-09  
**Branch:** `fix/rls-fail-closed-enforcement`  
**Gate:** G1 — Security & Foundation

---

## 1. Verified Security Controls

| Control | Implementation & Migration Evidence | Verification Evidence | Status |
|---|---|---|---|
| **Fail-Closed PostgreSQL RLS** | `V35__rls_fail_closed_enforcement.sql`, `V36__rls_security_hardening.sql`, `V50__glass_bom_routing_rules.sql`, `TenantAwareDataSourceProxy` (`SET ROLE rls_test_user`, `SET app.current_tenant_id`) | `RlsEnforcementTest` (10/10 pass against `postgres:16-alpine`) | **PASS** |
| **Cross-Tenant Isolation & Non-Disclosure** | `GlobalExceptionHandler` + `JwtAuthenticationFilter` (`403 Forbidden` on spoofed `X-Tenant-Id`, `404` on cross-tenant resource lookup) | `TenantIsolationAndSecurityTest` (4/4 pass), `ProcurementModuleIntegrationTest` (1/1 pass), `CompanyUserDeactivationTest` (4/4 pass) | **PASS** |
| **Super-Admin Privilege Escalation Prevention** | `has_platform_super_admin_role()` checks PostgreSQL role membership (`pg_has_role(current_role, 'platform_super_admin', 'member')`), not spoofable session variables | `RlsEnforcementTest.rlsForgedPlatformSuperAdminClaimsBlocked` | **PASS** |
| **JWT Authentication with RLS (`users` table)** | `V51__auth_user_tenant_lookup.sql` (`resolve_active_user_tenant_id`), `JwtAuthenticationFilter` | `AuthControllerTest` (4/4 pass), `CompanyUserDeactivationTest` (4/4 pass), `MultiCompanyFeatureManagementIntegrationTest` (1/1 pass) | **PASS** |
| **RBAC & Permission Engine** | `PermissionService`, `RbacPermissionEngine`, `@PreAuthorize` | `CentralizedRbacIntegrationTest` (2/2 pass), `RbacSecurityIntegrationTest` (2/2 pass), `AuthorizationEvaluatorTest` (9/9 pass) | **PASS** |
| **Transactional Outbox R6 Security & Isolation** | `V48__outbox_r6_hardening.sql`, `IntegrationOutboxService`, `IntegrationOutboxController` (`PLATFORM.SECURITY.MANAGE` on publish/replay/status) | `OutboxR6LifecycleIntegrationTest` (3/3 pass, multi-tenant isolation & concurrent `SKIP LOCKED` verified) | **PASS** |
| **Optimistic Locking (`@Version`)** | `@Version` on `CustomerEntity`, `RawMaterialEntity`, `WorkCenterEntity` | `OptimisticLockingConcurrencyTest` (3/3 pass) | **PASS** |

---

## 2. Open Security Observations (Tracked for G1 Sign-Off / G2)

1. **Legacy Tables Missing RLS / `tenant_isolation_policy` (Flyway Warning):**
   During Testcontainers Flyway execution, `V35`/`V36` logged `Tables missing RLS` / `Tables missing tenant_isolation_policy` for secondary/child tables (`goods_receipts`, `goods_receipt_items`, `supplier_returns`, `supplier_return_items`, `supplier_invoice_items`, `supplier_payments`, `supplier_payment_allocations`, `procurement_approvals`, `estimation_items`, `estimation_labor`, `estimation_overheads`, `estimation_margins`, `estimation_versions`, `crm_activities`, `sales_order_items`, `stock_items`, `stock_movements`, `stock_adjustments`, `work_order_operations`, `work_order_materials`, `work_order_outputs`, `dispatch_orders`, `dispatch_order_items`, `delivery_notes`, `delivery_note_items`, `payment_receipts`, `payment_receipt_allocations`, `credit_notes`, `credit_note_items`, `bank_transactions`, `fiscal_periods`, `tax_rates`, `bank_reconciliations`, `bank_reconciliation_lines`, `payment_terms`, `customer_statements`, `rbac_permissions`, `rbac_role_hierarchy`, `branch_scopes`, `rbac_branch_roles`, `installation_schedules`, `installation_checklists`, `installation_checklist_items`, `design_records`, `design_versions`, `design_approvals`, `design_revision_logs`).
   - **Recommendation:** Audit which of these carry `tenant_id` vs parent-FK-only and enforce RLS on all tenant-owned tables before G2 sign-off.
2. **Web Typecheck on Unrouted G3 Draft Pages:**
   `ConfigurationPage.tsx` and `CuttingOptimizationStockPage.tsx` (unrouted in `App.tsx`) have TypeScript errors that do not affect `vite build` or runtime security, but should be cleaned up when G3 glass-engineering UI work resumes.

---

## 3. Gate G1 Recommendation

**CONDITIONAL PASS** — All 125 backend tests (including 10/10 PostgreSQL Testcontainers RLS tests, 4/4 tenant-isolation tests, 3/3 R6 outbox lifecycle tests, 3/3 `@Version` concurrency tests, and 5/5 Spring Modulith architecture tests), all 180 web unit/accessibility tests, Vite production build, and all 12 mobile tests pass. Remaining item before final production hardening (G7) is closing RLS policy coverage on the secondary child tables listed in Section 2.
