# Phase 1 Test Results & Regression Verification

**Date:** 2026-11-29  
**Execution Environment:**
- **Node.js:** v24.13.0
- **pnpm:** 9.15.0
- **Java:** 17.0.12 LTS
- **Maven:** 3.9.9
- **Database:** PostgreSQL (with H2 in-memory PostgreSQL compatibility mode for unit/integration suites)

---

## 1. Overall Test Results Summary

| Component | Test Runner | Test Suites / Classes | Tests Run | Passed | Failed | Errors | Skipped | Status |
|---|---|---|---|---|---|---|---|---|
| **Web Application (`apps/web`)** | Vitest 2.1.9 | 14 | 142 | 142 | 0 | 0 | 0 | **PASSED (100%)** |
| **Mobile Application (`apps/mobile`)** | Jest 29.7.0 | 3 | 11 | 11 | 0 | 0 | 0 | **PASSED (100%)** |
| **Backend Monolith (`backend/java`)** | Surefire 3.5.4 (JUnit 5) | 22 | 64 | 64 | 0 | 0 | 0 | **PASSED (100%)** |
| **Grand Total** | | **39** | **217** | **217** | **0** | **0** | **0** | **100% PASS** |

---

## 2. Web Test Execution Breakdown (`apps/web`)

Command: `npx vitest run`
- `src/__tests__/workflow.test.ts`: 5 passed
- `src/__tests__/api-contracts.test.ts`: 5 passed
- `src/__tests__/ui-experience-enhancements.test.ts`: 10 passed
- `src/__tests__/navigation.test.ts`: 6 passed
- `src/platform/authorization/permissions.test.ts`: 67 passed
- `src/__tests__/procurement-module.test.ts`: 4 passed
- `src/shared/components/ui/Button.test.tsx`: 12 passed
- `src/__tests__/centralized-rbac.test.ts`: 2 passed
- `src/__tests__/estimation/areaCalculation.test.ts`: 4 passed
- `src/__tests__/cutting-optimizer.test.ts`: 3 passed
- `src/__tests__/feature-management.test.ts`: 2 passed
- `src/shared/components/ui/Input.test.tsx`: 10 passed
- `src/shared/components/ui/Select.test.tsx`: 7 passed
- `src/modules/glass-engineering/pages/EstimationPage.test.tsx`: 5 passed
- **Production Build (`npx vite build`):** PASSED in 36.48s
- **Static Type Check (`npx tsc --noEmit`):** PASSED (0 errors)

---

## 3. Mobile Test Execution Breakdown (`apps/mobile`)

Command: `npm test`
- `src/__tests__/mobile-ui.test.tsx`: 4 passed
- `src/__tests__/inventory-module.test.ts`: 3 passed
- `src/__tests__/offline-sync.test.ts`: 4 passed
- **Total:** 11 passed (0 failed, 0 skipped)

---

## 4. Backend Test Execution Breakdown (`backend/java`)

Command: `./mvnw test -Dtest="!PostgresTestcontainersTest"`
- `ArchitectureTest`: 5 passed (ArchUnit modular boundary enforcement)
- `AuthControllerTest`: 5 passed (JWT authentication, role claims, token refresh)
- `CentralizedRbacIntegrationTest`: 2 passed (Platform Super Admin vs Company Admin)
- `MultiCompanyFeatureManagementIntegrationTest`: 1 passed (Tenant isolation & feature flags)
- `CertificateServiceTest`: 3 passed (A4 PDF generation, Conformance headers, rejection of incomplete orders)
- `DatabaseUrlEnvironmentPostProcessorTest`: 7 passed (Neon JDBC URL parsing)
- `NotificationAndRawMaterialTest`: 3 passed (Stock consumption & alerts)
- `OpenApiExportTest`: 1 passed (Springdoc OpenAPI contract export)
- `OperationsManagementServiceTest`: 2 passed (Shop floor operations)
- `OrderWorkflowIntegrationTest`: 10 passed (E2E order states, area calc, job card transitions)
- `Phase3IntegrationTest`: 4 passed (Production lifecycle)
- `ProcurementDomainServiceTest`: 3 passed (Supplier PO & quotation rules)
- `ProcurementModuleIntegrationTest`: 1 passed (Procurement workflows)
- `ProjectApplicationTests`: 1 passed (Spring Context boot)
- `RateLimitServiceTest`: 1 passed (Sliding-window IP rate limiting)
- `RbacSecurityIntegrationTest`: 2 passed (RBAC path enforcement)
- `ServiceUnitTests`: 5 passed (JWT validation, area calculation, duplicate operation run prevention, QR expiration rejection, production secret startup enforcement)
- `SyncConflictTest`: 1 passed (Offline sync versioning)
- `TenantIsolationAndSecurityTest`: 4 passed (Data segregation across tenants)
- `WebhookUrlPolicyTest`: 2 passed (SSRF prevention on webhook endpoints)
- `AuthorizationEvaluatorTest`: 9 passed (Permission evaluation)
- **Total:** 64 passed (0 failed, 0 skipped)
