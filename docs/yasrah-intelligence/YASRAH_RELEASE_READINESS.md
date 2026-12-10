# YASRAH GLASS INTELLIGENCE — Release Readiness & Operations Guide

**Document Status:** Phase 0 Baseline Complete (`NOT PRODUCTION APPROVED` — Docker/Testcontainers RLS, E2E & 7-Workload `k6` Benchmarks Pending CI/Docker-Enabled Verification)  
**Baseline Test Report:** [`BASELINE_TEST_REPORT.md`](C:\Users\Faizur%20Rahman\.gemini\antigravity\scratch\teamwork\b2525f86-b686-4448-b1a2-791e4c2f0230\.agents\teamwork\BASELINE_TEST_REPORT.md) (Pre-edit read-only baseline at `2026-12-08T18:40Z`) + M0 Post-Hygiene Verification (`2026-12-08`)

---

## 1. Executed Baseline & M0 Post-Hygiene Verification Summary

### 1.1 Pre-Edit Baseline (`BASELINE_TEST_REPORT.md`, `2026-12-08T18:40Z`)
- **Web (`@yasrah/web`)**:
  - `npm run typecheck` (`tsc --noEmit`): **PASS** (exit `0`, `0` errors).
  - `npm run test:web` (`vitest --run`): **PASS** (`16` test files, `180/180` tests passed, including `21` WCAG 2.2 AA `vitest-axe` tests).
  - `npm run build:web` (`tsc -b && vite build`): **PASS** (`3403` modules transformed).
- **Mobile (`@yasrah/mobile`)**:
  - `npm run test:mobile` (`pnpm` wrapper) failed on sandbox `EPERM` creating `AppData\Local\pnpm\store` & registry fetch; direct `npm test` failed resolving `expo/config` under pnpm hoisting; `npx jest --runInBand` with `NODE_PATH=apps/mobile/node_modules`: **PASS** (`3/3` test suites, `12/12` tests passed).
- **Boundary & Quality Audits**:
  - `npm run audit:boundaries`: **PASS** (`32` dirs, `23` backend modules pre-hygiene).
  - `npm run quality:check`: **PASS**.
- **Backend Maven (`backend/java`)**:
  - Plain `./mvnw test -B` stalled at `CertificateServiceTest` due to sandbox blocking JVM dynamic attach pipe `\\.\pipe\javatool-*`.
  - With `-DargLine=-javaagent:.../byte-buddy-agent-1.15.11.jar`: `90` tests run — **`67/67` non-Docker tests passed** across `16` classes (including `ArchitectureTest` `5/5` and `OpenApiExportTest`), **`5` classes errored** (`AuthControllerTest`, `CompanyUserDeactivationTest`, `MultiCompanyFeatureManagementIntegrationTest`, `ProcurementModuleIntegrationTest`, `RbacSecurityIntegrationTest`), and **`6` classes (`18` tests) skipped** (`@Testcontainers(disabledWithoutDocker = true)`: `CentralizedRbacIntegrationTest`, `NotificationAndRawMaterialTest`, `OrderWorkflowIntegrationTest`, `PostgresTestcontainersTest`, `RlsEnforcementTest`, `SyncConflictTest`) because the sandbox blocks `\\.\pipe\docker_engine`.

### 1.2 M0 Post-Hygiene Verification Results
After completing M0 module hygiene (`estimation/package-info.java`, `sitesurvey/package-info.java`, removal of orphan `modules/infrastructure/repository/RawMaterialRepository.java`, `ArchitectureTest` & `audit-boundaries.mjs` alignment to `25` modules, session-variable `TenantFilter`/`JwtAuthenticationFilter`/`TenantAwareDataSourceProxy` hardening, and non-Docker test fixes):
- **Backend Non-Docker Suite**: **`71/71` tests PASSING** (including `ArchitectureTest` `5/5` Spring Modulith + ArchUnit rules and `OpenApiExportTest` `1/1` OpenAPI 3.1.0 export).
- **Monorepo Boundary Audit (`npm run audit:boundaries`)**: **PASS** (`25` backend modules verified with `package-info.java`).
- **Workspace Quality Check (`npm run quality:check`)**: **PASS**.
- **Web Suite (`npm run test:web`)**: **`180/180` tests PASSING** (`16` test files).
- **Mobile Suite (`apps/mobile`, `npx jest --runInBand` with `NODE_PATH`)**: **`12/12` tests PASSING** (`3` test suites).
- **Environment Constraint (Recorded Honest Limitation)**: Docker-dependent Testcontainers suites (`5` errored + `18` skipped `@Testcontainers(disabledWithoutDocker = true)` tests) remain **sandbox-blocked** on `\\.\pipe\docker_engine` and MUST be executed in a Docker-enabled CI or local Docker Desktop environment before staging/production sign-off.

---

## 2. CI/CD Quality Gates

Defined in `.github/workflows/ci.yml` and `.github/workflows/e2e.yml`:

| Gate Stage | Workflow & Job | Mandatory Checks | Current Status |
|---|---|---|---|
| **Backend Build & Test (Non-Docker)** | `ci.yml` → `backend-java-test` | `./mvnw test -B` (`ArchitectureTest` `5/5`, Modulith `25` modules, unit/MockMvc, `OpenApiExportTest`), GLB fixture generation | **PASS (`71/71` non-Docker M0 gate)** |
| **Backend PostgreSQL Testcontainers & RLS** | `ci.yml` → `backend-java-test` (Docker runner) | `RlsEnforcementTest`, `SyncConflictTest`, `PostgresTestcontainersTest`, `AuthControllerTest`, `ProcurementModuleIntegrationTest`, `RbacSecurityIntegrationTest`, `MultiCompanyFeatureManagementIntegrationTest`, `CompanyUserDeactivationTest`, etc. | **BLOCKED IN SANDBOX** (`\\.\pipe\docker_engine` denied) — Required on Docker CI runner |
| **Monorepo Boundaries & Client Parity** | `ci.yml` → `monorepo-validation` | `pnpm run validate:glb`, `pnpm run audit:boundaries`, `pnpm run build:packages`, `git diff --exit-code packages/api-client/src/generated/openapi.ts`, `pnpm --filter @yasrah/design-system validate:tokens`, `pnpm run test:web`, `pnpm --filter @yasrah/mobile typecheck`, `pnpm run test:mobile` | **PASS** (`audit:boundaries` 25 modules, `quality:check`, Web `180/180`, Mobile `12/12` via Jest) |
| **E2E API / Web / Security** | `e2e.yml` → `e2e-api`, `e2e-web`, `e2e-security`, `quality-gate` | Playwright API, Chrome Web, and Security (`authentication`/`rbac`/`tenancy`/`security`) suites against E2E backend (`:8001`) + Vite preview (`:5173`) | Pending execution |
| **E2E Mobile & Performance** | `e2e.yml` → `e2e-mobile`, `e2e-performance`, `e2e-report` | Maestro flows (`e2e/mobile/maestro/*.yaml` — note `if: false` until emulator/device runner enabled) & `k6 run e2e/performance/k6-load-test.js` (`schedule`/`workflow_dispatch`) | Pending execution |

---

## 3. Environment & External Gateway Configuration Matrix

Grounded in `backend/java/src/main/resources/application.yml`, `AppProperties.java`, `infrastructure/docker/*`, `infrastructure/redis/redis.conf`, and `infrastructure/monitoring/prometheus.yml`:

| Subsystem | Configuration Keys / Env Vars | Baseline Implementation | Production / Gateway Rules |
|---|---|---|---|
| **PostgreSQL + RLS** | `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE=require` | HikariCP (`YasrahNeonPool`, max `10`, min `2`) wrapped by `TenantAwareDataSourceProxy` | Login user must NOT rely on superuser bypass; `TenantAwareDataSourceProxy` enforces `SET ROLE rls_test_user` + `SET app.current_tenant_id`. DBA grants `platform_super_admin` / `platform_maintenance` only out-of-band. |
| **Redis** | `REDIS_ENABLED` (`false` default), `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` | `infrastructure/redis/redis.conf` (`appendonly yes`, `256mb`, `allkeys-lru`), rate limiting & token revocation | Enable `REDIS_ENABLED=true` with TLS/auth in multi-instance production for distributed token revocation & rate limiting. |
| **JWT & Secrets** | `SECRET_KEY` (min 32 chars), `ACCESS_TOKEN_MINUTES=60`, `REFRESH_TOKEN_DAYS=7` | `JwtService` (JJWT `0.12.6`), `WebhookService` AES-GCM master key | Replace default `application.yml` placeholder secret via Vault/KeyVault/K8s secret; rotate keys cleanly. |
| **CORS & Webhooks** | `FRONTEND_ORIGIN`, `ALLOWED_ORIGINS`, `WEBHOOK_ALLOWED_HOSTS`, `QR_BASE_URL` | `SecurityConfig`, `WebhookUrlPolicy` | Strict origin allowlist; `WEBHOOK_ALLOWED_HOSTS` must contain only vetted public HTTPS partner domains (SSRF-blocked otherwise). |
| **Object Storage (`DocumentStoragePort`, M1)** | `APP_STORAGE_PROVIDER` (`local` \| `s3`), `APP_STORAGE_BUCKET`, `APP_STORAGE_ENDPOINT`, `APP_STORAGE_PREFIX` | Currently `crm_documents`/`sitesurvey_attachments` store URLs; `Glass3dModelEntity` handles binary uploads | Configurable `DocumentStoragePort` adapter (local volume for dev/on-prem, S3-compatible bucket with private pre-signed URLs for cloud). |
| **IoT Gateways (OPC UA / MQTT, M4)** | `APP_IOT_ENABLED`, `APP_MQTT_BROKER_URL`, `APP_OPCUA_ENDPOINT_ALLOWLIST`, `APP_IOT_INGEST_TOKEN` | Planned in `smartfactory` (`ADR-0005`) | **Private plant network / VPN / edge gateway only** — never expose OPC UA or MQTT brokers on the public internet; mTLS/client certs required. |
| **AI LLM Provider (`AiProviderAdapter`, M5)** | `APP_AI_ENABLED`, `APP_AI_PROVIDER`, `APP_AI_ENDPOINT`, `APP_AI_API_KEY`, `APP_AI_MODEL` | Planned in `aiintelligence` (`ADR-0004`) | Disabled (`false`) when unprovisioned; deterministic local fallback for tests; zero raw SQL or DB credentials passed to LLM. |
| **India GST IRP / e-Way Bill (M6)** | `APP_GST_ENABLED`, `APP_GST_IRP_BASE_URL`, `APP_GST_EWB_BASE_URL`, `APP_GST_CLIENT_ID`, `APP_GST_CLIENT_SECRET`, `APP_GST_CERT_ALIAS` | Planned in `finance` (`ADR-0005`) | Configurable sandbox/production GSP/NIC adapter (`EinvoiceGatewayAdapter`, `EwayBillGatewayAdapter`) with outbox retry & audit log. |
| **Enterprise SSO (OIDC / SAML, M6)** | `APP_SSO_ENABLED`, `APP_OIDC_ISSUER_URI`, `APP_SAML_METADATA_URI` | Planned in `security` | Per-tenant IdP binding in `sso_identity_providers`; JIT/mapped users still enforce `TenantContext` and `RbacPermissionEngine`. |
| **Observability** | `SERVER_PORT=8000`, `/actuator/{health,info,metrics,prometheus}`, `infrastructure/monitoring/prometheus.yml` | `CorrelationIdFilter` (`X-Correlation-Id` -> MDC), Prometheus scrape `15s` | Ship JSON/structured logs with `correlationId` and `tenantId` MDC fields; alert on `5xx`, Hikari saturation, and `yasrah_outbox_dead_letter_total`. |

---

## 4. Flyway Forward-Only Migration & Rollback Procedures

Grounded in `docs/database/MIGRATION_AND_ROLLBACK_GUIDE.md` and `docs/runbooks/INCIDENT_RESPONSE_AND_RUNBOOKS.md`:

1. **Forward-Only Expand-Only Rule (`V40`–`V69`)**:
   - Never edit committed migrations `V1`–`V39`.
   - Every `V40+` migration must be idempotent (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`) and backward-compatible (nullable new columns or safe defaults during rolling deploy).
   - Every new tenant-scoped table MUST include `tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT`, `(tenant_id, ...)` index, `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `USING` + `WITH CHECK` `rls_tenant_isolation_check(tenant_id)`, and `trg_rls_audit`.
   - New features in `platform_features` MUST seed `default_available = false` until milestone verification passes.
2. **Pre-Deploy Backup & Staging Gate**:
   - Capture verified PostgreSQL snapshot/backup ID before applying migrations.
   - Run Flyway + Hibernate `ddl-auto=validate` + `RlsEnforcementTest` against a production-like staging copy first.
3. **Rollback Strategy (No Destructive Down Migrations)**:
   - **App-only rollback**: Because migrations are expand-only, roll back the backend/web container image to the previous release while keeping new feature flags disabled (`enabled = false`).
   - **Schema defect**: Issue a forward corrective Flyway migration (`V{n+1}__fix_*.sql`).
   - **Last resort**: Point-in-time recovery (PITR) to the pre-deployment backup with manual reconciliation of post-backup writes.
4. **Incident Runbooks**: Follow `docs/runbooks/INCIDENT_RESPONSE_AND_RUNBOOKS.md` for `security`/`tenancy` (401/403/JWT/Redis), `production` (409 scan conflicts), `inventory` (stock/packing mismatch), `qualitymanagement` (PDF cert failures), and `reporting` (sync/webhook/outbox backlog).

---

## 5. Production Release Sign-Off Checklist

- [x] **Phase 0 Baseline & M0 Non-Docker Hygiene Gate**: [`BASELINE_TEST_REPORT.md`](C:\Users\Faizur%20Rahman\.gemini\antigravity\scratch\teamwork\b2525f86-b686-4448-b1a2-791e4c2f0230\.agents\teamwork\BASELINE_TEST_REPORT.md) linked; M0 post-hygiene `71/71` non-Docker backend tests (`ArchitectureTest` `5/5`, `OpenApiExportTest`), `audit:boundaries` (`25` modules), `quality:check`, Web `180/180`, and Mobile `12/12` pass.
- [ ] **Docker / PostgreSQL Testcontainers RLS Gate**: Execute all Docker-dependent Testcontainers suites (`RlsEnforcementTest`, `SyncConflictTest`, `PostgresTestcontainersTest`, `AuthControllerTest`, `ProcurementModuleIntegrationTest`, `RbacSecurityIntegrationTest`, `MultiCompanyFeatureManagementIntegrationTest`, `CompanyUserDeactivationTest`, `CentralizedRbacIntegrationTest`, `NotificationAndRawMaterialTest`, `OrderWorkflowIntegrationTest`) in a Docker-enabled CI/local environment (blocked in current sandbox on `\\.\pipe\docker_engine`).
- [ ] **Deliverables & ADRs Current**: All 11 `docs/yasrah-intelligence/YASRAH_*.md` files and `docs/adr/0002..0005.md` reflect the implemented code.
- [ ] **Architecture & Hygiene**: `./mvnw.cmd test -B` (`ArchitectureTest` `28` modules at M6), `npm run audit:boundaries`, `npm run quality:check`, `pnpm --filter @yasrah/design-system validate:tokens` pass 100%.
- [ ] **OpenAPI & Client Sync**: `./infrastructure/scripts/sync-openapi.ps1` produces zero diff on `contracts/openapi/openapi.json` and `packages/api-client/src/generated/openapi.ts`.
- [ ] **Security & Tenant Isolation**: Automated RBAC, cross-tenant RLS, customer-portal isolation, AI no-raw-SQL & approval-gate tests, and `npm run test:e2e:security` pass with zero unresolved critical/high findings.
- [ ] **Frontend, Mobile & E2E**: `npm run typecheck`, `lint:web`, `test:web` (incl. `vitest-axe`), `build:web`, `pnpm --filter @yasrah/mobile typecheck`, `test:mobile`, `test:e2e:api`, `test:e2e:web` pass with zero disabled/skipped tests.
- [ ] **Measured Performance**: All 7 `k6` workloads executed against PostgreSQL-backed staging/E2E environment and results attached (`e2e/reports-output/k6-results.json`).
- [ ] **Operations & Rollback Verified**: Backup taken, staging Flyway migration + rollback drill verified, environment secrets & private IoT/GST gateway flags confirmed.
