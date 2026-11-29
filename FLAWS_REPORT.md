# Yasrah-Production Planning - Application Flaws Report

> [!NOTE]
> **Status (2026-11-27): Historical / Superseded.**
> This report was written against an earlier FastAPI (`backend/app/`) + `frontend/` architecture that is no longer present in this repository.
> The active codebase uses **Spring Boot (`backend/java/`)** + **pnpm monorepo (`apps/web/`, `apps/mobile/`, `packages/`)** with Flyway migrations (`V1`–`V10`), refresh-token rotation, rate limiting, append-only security audit logging, RBAC/tenant isolation, `ErrorBoundary`, React Hook Form + Zod, GitHub Actions CI, non-root Dockerfiles, and automated backend/frontend test suites.
> Remaining minor items identified during the 2026-11-27 audit (`.dockerignore`, `SecurityConfig` CORS empty-origins fallback, and `AuthService` unrecognized refresh-token rejection) have been addressed.

**Date:** 2026-11-24  
**Application:** Yasrah-Production Planning - Yasrah-Production Planning  
**Architecture:** FastAPI (Python 3.12) + React 18 + PostgreSQL  
**Review Scope:** Full stack (Backend, Frontend, Database, DevOps, Security)

---

## Executive Summary

This report identifies **54 flaws** across 7 categories. The application demonstrates a solid foundational architecture for a Manufacturing Execution System (Production Planning) but has significant gaps in security hardening, data integrity, error handling, testing coverage, and production readiness.

**Severity Distribution:**
- **Critical:** 7 flaws
- **High:** 14 flaws
- **Medium:** 22 flaws
- **Low:** 11 flaws

---

## 1. Security Vulnerabilities (7 Critical, 3 High, 2 Medium)

### Critical

| ID | Flaw | Impact | Location |
|---|---|---|---|
| SEC-001 | **Hardcoded default passwords in seed data** - `admin123`, `manager123`, `operator123`, etc. are committed to source control. Anyone with repo access gets production credentials. | Complete system compromise | `backend/seed.py:21-50` |
| SEC-002 | **No password complexity requirements** - `passlib` bcrypt is used but no validation on password strength during registration/creation. | Weak credentials, brute force vulnerability | `backend/app/core/security.py`, `backend/app/schemas/auth.py` |
| SEC-003 | **JWT tokens lack refresh token mechanism** - Access tokens expire in 60 minutes with no refresh flow. Users must re-login frequently, encouraging token reuse or extended expiry. | Session management gaps, UX friction | `backend/app/core/security.py:19-27`, `backend/app/core/config.py:11` |
| SEC-004 | **No rate limiting on auth endpoints** - `/api/v1/auth/login` has no throttling. Enables credential stuffing and brute force attacks. | Account takeover, denial of service | `backend/app/api/auth.py:12-31` |
| SEC-005 | **CORS allows credentials with single origin but no validation** - `allow_credentials=True` with `allow_origins=[settings.frontend_origin]`. If frontend origin is compromised, attacker can make authenticated requests. | CSRF via compromised frontend | `backend/app/main.py:8-14` |
| SEC-006 | **No audit logging for security events** - Failed logins, password changes, role modifications, QR token usage are not logged to immutable audit trail. | Compliance gaps, no forensic trail | Missing throughout |
| SEC-007 | **QR tokens are UUIDs with no expiration or rotation** - `qr_token` on JobCard is a static UUID. If leaked, anyone can scan indefinitely. No revocation mechanism. | Unauthorized production operations | `backend/app/models/job_card.py:23`, `backend/app/services/scan_service.py:34-37` |

### High

| ID | Flaw | Impact | Location |
|---|---|---|---|
| SEC-008 | **No password reset/forgot password flow** - Users cannot recover accounts. Leads to admin overhead and potential social engineering. | Operational risk, account lockout | Missing feature |
| SEC-009 | **Session storage in frontend uses `sessionStorage` (not `localStorage`)** - Tokens cleared on tab close but vulnerable to XSS. No `HttpOnly` cookie option. | Token theft via XSS | `frontend/src/features/auth/AuthContext.tsx:21-26, 33-36` |
| SEC-010 | **No input sanitization on text fields** - `glass_spec`, `instructions`, `comments`, `drawing_ref` accept raw text without sanitization. Stored XSS risk if rendered unsafely. | XSS, data corruption | `backend/app/schemas/*.py`, frontend forms |

### Medium

| ID | Flaw | Impact | Location |
|---|---|---|---|
| SEC-011 | **Role hierarchy in permissions but no attribute-based access control (ABAC)** - Only role-based checks. Cannot restrict by station, customer, project, or data ownership. | Over-privileged access | `backend/app/core/permissions.py:19-26` |
| SEC-012 | **No security headers middleware** - Missing `Content-Security-Policy`, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`. | Clickjacking, MIME sniffing, info leakage | `backend/app/main.py` |

---

## 2. Data Integrity & Database Design (2 Critical, 4 High, 6 Medium, 3 Low)

### Critical

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DB-001 | **Job card `qr_token` uses `gen_random_uuid()` but model default is `uuid.uuid4()`** - Migration uses server-side `gen_random_uuid()` while SQLAlchemy model uses client-side `uuid.uuid4()`. Creates inconsistency on insert. | Duplicate QR tokens, insert failures | `backend/alembic/versions/0001_initial_schema.py:123`, `backend/app/models/job_card.py:23` |
| DB-002 | **No database-level foreign key on `OperationRun.operator_id` to enforce active users** - `ondelete='RESTRICT'` prevents user deletion but doesn't prevent assigning runs to inactive users. | Orphaned runs, invalid operators | `backend/alembic/versions/0001_initial_schema.py:155` |

### High

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DB-003 | **No unique constraint on `OperationRun.routing_step_id` + `status=IN_PROGRESS`** - Multiple concurrent START scans could create multiple IN_PROGRESS runs for same step. Scan service uses `with_for_update()` but race condition window exists. | Duplicate operation runs, data corruption | `backend/app/models/operation_run.py`, `backend/app/services/scan_service.py:57` |
| DB-004 | **`RoutingStep.planned_qty` is Integer but production uses decimal quantities** - Glass manufacturing often involves fractional lites/units. Integer forces rounding errors. | Quantity discrepancies, inventory mismatch | `backend/app/models/routing_step.py:25`, `backend/alembic/versions/0001_initial_schema.py:140` |
| DB-005 | **No check constraint that `RoutingStep.sequence` starts at 1 and increments by 1** - Gaps or duplicates in sequence break scan service logic (line 85-94). | Broken workflow routing | `backend/app/models/routing_step.py:22`, `backend/alembic/versions/0001_initial_schema.py:137` |
| DB-006 | **`ProductionOrder.area_m2` calculated in service but not enforced at DB level** - Could be manually set to incorrect value. No trigger or generated column. | Incorrect reporting, billing errors | `backend/app/services/order_service.py:36-43`, `backend/app/models/production_order.py:30` |

### Medium

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DB-007 | **No soft delete pattern** - All tables use hard deletes (CASCADE/RESTRICT). No `deleted_at` column. Accidental deletes are permanent. | Data loss risk | All models |
| DB-008 | **`WorkCenter.stage` is String in migration but Enum in model** - Migration uses `sa.String(30)` with check constraint; model uses `SQLEnum(StageEnum)`. Mismatch causes migration drift. | Migration conflicts | `backend/alembic/versions/0001_initial_schema.py:81`, `backend/app/models/work_center.py:24` |
| DB-009 | **Missing index on `ScanEvent.scanned_at` for time-range queries** - Only composite index on `(job_card_id, scanned_at)`. Dashboard/time-series queries will be slow. | Query performance | `backend/alembic/versions/0001_initial_schema.py:188` |
| DB-010 | **No partitioning strategy for `scan_events` (BigInteger PK, high volume)** - Table will grow unbounded. No archival/purging policy. | Storage bloat, slow queries | `backend/alembic/versions/0001_initial_schema.py:175` |
| DB-011 | **`ReworkItem.reference_no` unique but no generation logic in service** - Must be provided by caller. Risk of duplicates or gaps. | Manual errors | `backend/app/models/rework_item.py`, `backend/app/services/qc_service.py:77` |
| DB-012 | **No foreign key from `PackingBatch` to `JobCard`** - Only links to `routing_step_id`. Cross-referencing requires join. Denormalization would help queries. | Query complexity | `backend/app/models/packing_batch.py` |

### Low

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DB-013 | **`Customer.code` and `Project.code` are nullable unique** - Allows multiple NULLs in Postgres unique constraint. Defeats purpose. | Data quality | `backend/alembic/versions/0001_initial_schema.py:44, 56` |
| DB-014 | **No `updated_at` trigger on all tables** - Only some tables have `onupdate=func.now()`. Inconsistent. | Stale timestamps | Various models |
| DB-015 | **`OperationRun.batch_no` nullable but required for traceability in glass industry** - Should be NOT NULL for CLOSE actions. | Compliance gaps | `backend/app/models/operation_run.py` |

---

## 3. API Design & Business Logic (1 Critical, 5 High, 8 Medium, 3 Low)

### Critical

| ID | Flaw | Impact | Location |
|---|---|---|---|
| API-001 | **Job card generation hardcodes 6 fixed stages with hardcoded work center codes** - `WC-CUT-01`, `WC-EDG-01`, `WC-TMP-01`, `WC-IGU-01`, `WC-QC-01`, `WC-PACK-01`. No configurability. Adding/removing stages requires code change. | Inflexible workflow, cannot adapt to different product routings | `backend/app/services/order_service.py:135-142` |

### High

| ID | Flaw | Impact | Location |
|---|---|---|---|
| API-002 | **Scan service uses `with_for_update()` on RoutingStep but not on JobCard** - Concurrent scans on different steps of same job card could cause inconsistent job card status transitions. | Race conditions on status | `backend/app/services/scan_service.py:57` |
| API-003 | **No idempotency keys on scan submissions** - Network retry creates duplicate scan events. No client-side deduplication. | Duplicate production records | `backend/app/api/scans.py`, `backend/app/schemas/scan.py` |
| API-004 | **Order creation calculates `area_m2` in service but doesn't validate against product specifications** - Product may have min/max dimensions. No enforcement. | Invalid orders | `backend/app/services/order_service.py:36-43` |
| API-005 | **Job card close (`attempt_final_close`) checks assembly, QC, packing but ignores cutting, grinding, tempering quantities** - Only validates final stages. Early stage under-production not caught. | Quality escapes | `backend/app/services/job_card_service.py:95-140` |
| API-006 | **No API versioning strategy beyond `/api/v1/` prefix** - No deprecation policy, no breaking change management. | Future compatibility issues | `backend/app/main.py`, all routers |

### Medium

| ID | Flaw | Impact | Location |
|---|---|---|---|
| API-007 | **Pagination uses offset/limit (page-based) not cursor-based** - Inefficient for large datasets. Page drift on concurrent inserts. | Performance, UX | `backend/app/api/orders.py:33-43`, `backend/app/services/order_service.py:76-105` |
| API-008 | **Error responses inconsistent** - Some return `{"detail": "..."}`, others `{"success": false, "message": "..."}`. No standard error envelope. | Client handling complexity | All API endpoints |
| API-009 | **No request validation on `completed_qty` vs `planned_qty` for partial completions** - Service allows `completed_qty < planned_qty` but doesn't track remaining. Next START would fail (step already COMPLETED). | Incomplete work tracking | `backend/app/services/scan_service.py:151-154` |
| API-010 | **QR code endpoint returns raw `qr_token` (UUID)** - Exposes internal token. Should return signed/encrypted URL or one-time token. | Token leakage | `backend/app/api/job_cards.py:34-42`, `backend/app/api/orders.py:80-92` |
| API-011 | **No webhook/event system for external integrations** - ERP, WMS, or IoT systems cannot subscribe to events (job card created, scan completed, QC passed). | Integration blockers | Missing feature |
| API-012 | **`ScanRequest` schema allows `breakage_qty` on START action** - Only validated in CLOSE path. Silent ignore creates confusion. | API misuse | `backend/app/schemas/scan.py` |
| API-013 | **No bulk/batch operations** - Creating multiple orders, job cards, or scans requires N API calls. | Performance, UX | All APIs |
| API-014 | **No filtering/sorting on job card list endpoint** - Only `status` filter. Cannot filter by customer, project, date range, assignee. | Usability | `backend/app/api/job_cards.py:13-22` |

### Low

| ID | Flaw | Impact | Location |
|---|---|---|---|
| API-015 | **Health endpoint returns only `{"status": "ok"}`** - No dependency checks (DB, Redis, external services). | Incomplete monitoring | `backend/app/main.py:32-34` |
| API-016 | **No OpenAPI/Swagger customization** - Default titles, no examples, no tag descriptions. Poor developer experience. | DX | `backend/app/main.py:6` |
| API-017 | **Response models expose internal UUIDs** - `id` fields leaked to frontend. Should use opaque identifiers or separate external IDs. | Info leakage | All schemas |

---

## 4. Frontend Architecture (3 High, 7 Medium, 4 Low)

### High

| ID | Flaw | Impact | Location |
|---|---|---|---|
| FE-001 | **No global error boundary** - Uncaught React errors crash entire app. No fallback UI, no error reporting. | Complete app failure | Missing |
| FE-002 | **AuthContext stores user in `sessionStorage` but no token refresh logic** - 60 min token expiry forces logout mid-shift. No "remember me" or silent refresh. | Frequent forced logouts | `frontend/src/features/auth/AuthContext.tsx` |
| FE-003 | **Scan page has no offline support** - Factory floor often has poor connectivity. Scans fail silently, no local queue. | Data loss, operator frustration | `frontend/src/pages/ScanPage.tsx` |

### Medium

| ID | Flaw | Impact | Location |
|---|---|---|---|
| FE-004 | **No form validation library** - Manual validation in every form (OrdersPage, QCPage, etc.). Inconsistent, error-prone, no schema sharing with backend. | Bugs, maintenance burden | All forms |
| FE-005 | **React Query cache invalidation is aggressive (`invalidateQueries` on broad keys)** - Causes refetch storms. No selective invalidation. | Performance, UX | All pages using `queryClient.invalidateQueries` |
| FE-006 | **No loading/error/empty states consistency** - Each page implements own patterns. `DataTable` has emptyMessage but no loading/error slots. | Inconsistent UX | `frontend/src/components/DataTable.tsx` |
| FE-007 | **`ScanPage` doesn't pre-fetch job card details on QR scan** - User scans, then must press Submit to see job info. Should show preview immediately. | Extra step, slower workflow | `frontend/src/pages/ScanPage.tsx:52-58` |
| FE-008 | **No keyboard shortcuts for operator actions** - Factory operators need scan-gun friendly UX (Enter to submit, arrows to navigate). | Operator efficiency | `frontend/src/pages/ScanPage.tsx` |
| FE-009 | **TypeScript `any` types widespread** - `jobCardInfo: any`, `data: any`, `response: any`. Defeats type safety. | Runtime bugs | `frontend/src/pages/ScanPage.tsx:20`, many others |
| FE-010 | **No unit/integration tests in frontend** - `npm test` configured but no test files exist. Zero coverage. | Regression risk | `frontend/package.json:11`, missing test files |

### Low

| ID | Flaw | Impact | Location |
|---|---|---|---|
| FE-011 | **No Storybook or component documentation** - Component library (`DataTable`, `FormField`, `QRScanner`, etc.) undocumented. | Onboarding, reuse | Missing |
| FE-012 | **CSS uses Tailwind but no design system tokens** - Colors, spacing, radii hardcoded in components. No theme customization. | Inconsistent design | All components |
| FE-013 | **No PWA configuration** - Could be installed on shop floor tablets for offline-first. | Mobile UX | `frontend/vite.config.ts` |
| FE-014 | **Console.log statements in production code** - `console.log` in AuthContext, ScanPage. | Info leakage, noise | `frontend/src/features/auth/AuthContext.tsx`, `ScanPage.tsx` |

---

## 5. DevOps & Infrastructure (2 Critical, 3 High, 3 Medium, 2 Low)

### Critical

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DEV-001 | **Docker Compose has no PostgreSQL service** - `volumes: postgres_data` declared but no `postgres` service. `DATABASE_URL` points to `localhost:5432` which won't work in containers. | **Application cannot start in Docker** | `docker-compose.yml:34-35` |
| DEV-002 | **No production Docker Compose / Kubernetes manifests** - Only dev compose with `--reload`, volume mounts, no resource limits, no healthchecks. | Not production deployable | `docker-compose.yml`, missing `docker-compose.prod.yml` |

### High

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DEV-003 | **Backend Dockerfile runs as root** - No `USER` directive. Container runs as root. | Container escape risk | `backend/Dockerfile` |
| DEV-004 | **Frontend Dockerfile copies `node_modules` via volume mount but `npm install` in image** - Dev compose mounts `./frontend:/app` overriding image layers. `node_modules` from host (possibly different arch) used in container. | Build inconsistencies | `docker-compose.yml:28-30`, `frontend/Dockerfile:6` |
| DEV-005 | **No CI/CD pipeline** - No GitHub Actions, GitLab CI, or similar. No automated test, build, deploy. | Manual deployments, no quality gates | Missing |

### Medium

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DEV-006 | **No environment-specific config management** - Single `.env.example`, no `.env.production`, `.env.staging`. Secrets in repo risk. | Config drift, secret exposure | `.env.example`, missing env files |
| DEV-007 | **No database migration strategy for production** - `alembic upgrade head` in Makefile but no rollback testing, no backup before migrate. | Data loss risk | `Makefile:36-43` |
| DEV-008 | **No monitoring/observability stack** - No Prometheus, Grafana, Loki, Tempo, Sentry, or Datadog integration. | Blind in production | Missing |

### Low

| ID | Flaw | Impact | Location |
|---|---|---|---|
| DEV-009 | **No `.dockerignore` files** - Build context includes `.git`, `__pycache__`, `node_modules`, `.env`, tests. Larger images, secret leakage risk. | Build speed, security | Missing |
| DEV-010 | **Makefile targets not idempotent** - `install-frontend`/`install-backend` don't check if already installed. `dev` doesn't check if containers running. | Developer friction | `Makefile` |

---

## 6. Testing & Quality Assurance (0 Critical, 2 High, 6 Medium, 2 Low)

### High

| ID | Flaw | Impact | Location |
|---|---|---|---|
| QA-001 | **Zero backend tests** - `pytest` in requirements but no `tests/` directory. No unit, integration, or contract tests. | No regression detection | `backend/requirements.txt:13`, missing `tests/` |
| QA-002 | **Zero frontend tests** - `vitest` configured but no test files. No component, hook, or E2E tests. | No regression detection | `frontend/package.json:11, 41`, missing test files |

### Medium

| ID | Flaw | Impact | Location |
|---|---|---|---|
| QA-003 | **No linting/formatting enforcement in CI** - `ruff`, `eslint` in Makefile but not automated. | Code quality drift | `Makefile:55-65` |
| QA-004 | **No type checking in CI** - `tsc -b` in build script but not enforced separately. `mypy`/`pyright` not used for Python. | Type errors in production | `frontend/package.json:8`, missing backend type check |
| QA-005 | **No contract testing between frontend/backend** - API changes break frontend silently. | Integration bugs | Missing |
| QA-006 | **No load/performance testing** - No Locust, k6, or similar. Unknown capacity limits. | Production surprises | Missing |
| QA-007 | **No security scanning (SAST/DAST/SCA)** - No `bandit`, `safety`, `npm audit`, `trivy`, `semgrep` in pipeline. | Vulnerabilities undetected | Missing |
| QA-008 | **No database migration testing** - Migrations not tested against realistic data volumes. | Migration failures | Missing |

### Low

| ID | Flaw | Impact | Location |
|---|---|---|---|
| QA-009 | **No API documentation generation** - OpenAPI spec exists but not published/hosted. No Postman collection. | Developer friction | Missing |
| QA-010 | **No code coverage reporting** - No `coverage.py`, `vitest --coverage`. Unknown test coverage. | Quality blind spot | Missing |

---

## 7. Business Logic & Domain Gaps (1 Critical, 2 High, 3 Medium, 2 Low)

### Critical

| ID | Flaw | Impact | Location |
|---|---|---|---|
| BIZ-001 | **No inventory/raw material tracking** - Glass sheets, spacers, sealant, gas not tracked. Cutting optimization requires stock awareness. | Cannot plan production, material shortages | Missing domain |

### High

| ID | Flaw | Impact | Location |
|---|---|---|---|
| BIZ-002 | **No shift/handover management** - Operators work shifts. No handover log, no shift summary, no "operator relieved by" tracking. | Accountability gaps, quality issues | Missing |
| BIZ-003 | **No maintenance/downtime tracking for work centers** - Tempering furnace downtime not recorded. OEE calculation impossible. | No equipment effectiveness metrics | Missing |

### Medium

| ID | Flaw | Impact | Location |
|---|---|---|---|
| BIZ-004 | **No cutting optimization / nesting algorithm** - Orders specify dimensions but no optimization of glass sheet usage. Major cost driver in glass industry. | Material waste (10-20% typical) | Missing |
| BIZ-005 | **No certificate of conformance / test report generation** - QC inspections recorded but no PDF report output for customers. | Compliance, customer deliverables | Missing |
| BIZ-006 | **No rework loop tracking** - Rework resolved but no metric on rework rate, first-pass yield, or root cause categorization. | Continuous improvement blocked | `backend/app/models/rework_item.py` |

### Low

| ID | Flaw | Impact | Location |
|---|---|---|---|
| BIZ-007 | **No multi-plant / multi-site support** - Single timezone (`Asia/Dubai`), single set of work centers. | Scaling limitation | `backend/app/core/config.py:12` |
| BIZ-008 | **No customer portal / external access** - Customers cannot view order status, download reports. | Customer service burden | Missing |

---

## Priority Remediation Plan

### Phase 1: Critical Security & Blockers (Week 1-2)
1. **SEC-001** - Remove hardcoded passwords from seed, use env vars + forced password change on first login
2. **SEC-004** - Add rate limiting (slowapi) to auth endpoints
3. **SEC-007** - Add QR token expiration (24h) and regeneration endpoint
4. **DEV-001** - Add PostgreSQL service to docker-compose.yml
5. **DB-001** - Align QR token generation (server vs client)
6. **BIZ-001** - Design raw material inventory schema

### Phase 2: Data Integrity & API Hardening (Week 3-4)
7. **DB-003** - Add partial unique index for IN_PROGRESS runs
8. **DB-004** - Change planned_qty to Numeric(10,3)
9. **API-001** - Make routing configurable (routing templates per product)
10. **API-003** - Add idempotency keys to scan endpoint
11. **SEC-003** - Implement refresh token flow
12. **SEC-006** - Add immutable audit log table

### Phase 3: Frontend Resilience (Week 5-6)
13. **FE-001** - Add React Error Boundary + Sentry integration
14. **FE-002** - Implement silent token refresh (refresh token in HttpOnly cookie)
15. **FE-003** - Add IndexedDB offline queue for scans
16. **FE-004** - Integrate React Hook Form + Zod (share schemas with backend)
17. **FE-010** - Write unit tests for critical components (ScanPage, AuthContext)

### Phase 4: Production Readiness (Week 7-8)
18. **DEV-002** - Create docker-compose.prod.yml with healthchecks, resource limits, non-root user
19. **DEV-005** - Setup GitHub Actions CI (lint, typecheck, test, build, deploy)
20. **DEV-007** - Add pre-migration backup, rollback testing
21. **DEV-008** - Deploy Prometheus + Grafana + Loki stack
22. **QA-001/002** - Achieve 80% backend / 60% frontend coverage

### Phase 5: Domain Completeness (Ongoing)
23. **BIZ-002** - Shift handover workflow
24. **BIZ-003** - Work center downtime tracking
25. **BIZ-004** - Cutting optimization integration
26. **BIZ-005** - PDF report generation (WeasyPrint/ReportLab)

---

## Risk Assessment Matrix

| Category | Likelihood | Impact | Risk Score |
|---|---|---|---|
| Security (auth, tokens, QR) | High | Critical | 🔴 **Critical** |
| Data Integrity (race conditions, constraints) | Medium | High | 🟠 **High** |
| DevOps (no prod deploy, no DB in compose) | High | Critical | 🔴 **Critical** |
| Testing (zero coverage) | Certain | High | 🟠 **High** |
| Frontend Resilience (no offline, no error boundary) | High | Medium | 🟡 **Medium** |
| Domain Gaps (no inventory, no optimization) | Medium | High | 🟠 **High** |

---

## Appendix: Files Reviewed

### Backend (27 files)
- `app/main.py`, `app/core/config.py`, `app/core/security.py`, `app/core/permissions.py`
- `app/db/session.py`, `app/db/base.py`
- `app/models/*.py` (12 files)
- `app/schemas/*.py` (11 files)
- `app/api/*.py` (11 files)
- `app/services/*.py` (4 files)
- `alembic/versions/0001_initial_schema.py`
- `requirements.txt`, `Dockerfile`, `seed.py`, `.env.example`

### Frontend (21 files)
- `src/main.tsx`, `src/App.tsx`, `src/app/router.tsx`
- `src/api/client.ts`, `src/api/endpoints.ts`
- `src/features/auth/AuthContext.tsx`, `src/features/auth/LoginPage.tsx`
- `src/components/*.tsx` (8 files)
- `src/pages/*.tsx` (7 files)
- `src/types/domain.ts`
- `package.json`, `Dockerfile`, `vite.config.ts`

### Infrastructure
- `docker-compose.yml`, `Makefile`
- `README.md`

---

*Report generated by automated code review. Manual verification recommended before remediation.*