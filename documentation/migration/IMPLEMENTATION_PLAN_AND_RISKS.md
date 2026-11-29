# Implementation Plan & Risk Assessment

## 1. Incremental Execution Plan

1. **Phase 1 — Repository & Database Audit (Completed)**
   - Inspected all Python FastAPI routers, SQLAlchemy models, Pydantic schemas, Alembic migrations (`0001`–`0004`), React web pages/routes/tests, and live Neon PostgreSQL schema.
   - Baseline verified: Frontend Vitest (`2 files, 11 tests`) and `npm run build` pass. Legacy pytest fails on Windows due to pre-existing `test_yasrah.db` file handle lock (`PermissionError` on teardown).
2. **Phase 2 — Monorepo & Java 17 Spring Boot Foundation**
   - Set up `pnpm-workspace.yaml` and root `package.json` while keeping existing `frontend/` intact (and/or mapping `apps/web` cleanly) and creating `apps/mobile`, `backend/java`, `packages/shared-types`, `packages/shared-validation`, `packages/api-client`, `infrastructure/`, `documentation/`.
   - Configure Java 17.0.12 + Spring Boot 3.3.x + Maven Wrapper (`mvnw` / `mvnw.cmd`) + PostgreSQL JDBC + Flyway (`baseline-on-migrate: true`) + Neon env vars (`DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USERNAME`, `DB_PASSWORD`, `DB_SSLMODE`).
3. **Phase 3 — Backend Migration + Sync + Notifications**
   - Implement all 13+ existing entities, services, controllers, Spring Security JWT + refresh rotation + logout, rate limiting, and new sync/notification/device/workflow/dashboard/record APIs.
   - Write comprehensive JUnit 5 + Mockito + integration tests (Spring Boot test + H2/Postgres/Testcontainers) and achieve full functional parity.
4. **Phase 4 — React Web Integration & Shared Packages**
   - Generate OpenAPI TypeScript types from Java Springdoc `/v3/api-docs` into `packages/shared-types`, Zod schemas into `packages/shared-validation`, and typed client into `packages/api-client`.
   - Connect React web app to Java APIs on port 8000 (preserving existing `/api/v1/*` contracts and Vite proxy) and verify Vitest + build + integration tests.
5. **Phase 5 & 6 — Mobile App Foundation & Business Screens**
   - Scaffold Expo + Expo Router + TypeScript mobile app in `apps/mobile` with SecureStore auth, role-based navigation, Dashboard, Records (Orders & Job Cards), Workflows (QR Scan, QC, Rework, Packing), and Profile.
6. **Phase 7 — Offline SQLite & Automatic Synchronization**
   - Implement Expo SQLite (`cached_records`, `offline_drafts`, `sync_queue`, `sync_metadata`), transactional draft manager, queue manager with exponential backoff, cursor-based pull, idempotent push, and version-based conflict resolution UI.
7. **Phase 8 — Push Notifications (Android & iOS)**
   - Implement Expo Notifications + FCM/APNs integration, device registration/deregistration, deep links, and notification inbox.
8. **Phase 9 — Integration & Security Testing**
   - Verify all 15 end-to-end scenarios across Java backend, React web, and React Native mobile.
9. **Phase 10 — Legacy Python/FastAPI Removal & Verification**
   - Remove Python/FastAPI files, `requirements.txt`, Alembic, Python Dockerfiles, and Python CI steps only after full Java parity verification; produce removal verification report.
10. **Phase 11 — Production Deployment & Handover**
    - Finalize Dockerfiles, `docker-compose.yml`, CI/CD GitHub Actions, EAS Build config (`eas.json`), Android/iOS build instructions, and handover docs.

## 2. Risk Assessment & Mitigations

| Risk | Severity | Impact | Mitigation |
|---|---|---|---|
| **Live Neon Schema Drift (`scan_events.metadata` vs `scan_metadata`, column lengths)** | High | Inserts from Hibernate could fail if non-null columns are omitted or column lengths mismatch | Map JPA entities directly to verified Neon columns; use non-destructive Flyway `V1` baseline + `V2` additive schema |
| **Missing global `mvn` binary in local environment** | Medium | Cannot compile/test Java directly without Maven | Bundle official Maven Wrapper (`mvnw` / `mvnw.cmd`) pinned to Maven 3.9.9 with JDK 17 (`C:\Program Files\Java\jdk-17`) |
| **Existing React web breaks if API response shape changes** | High | Web pages (`OrdersPage`, `QCPage`, `PackingPage`, `AuditPage`, `ScanPage`, `DashboardPage`, `JobCardPage`) expect exact snake_case JSON fields | Configure Jackson `SNAKE_CASE` (or explicit `@JsonProperty`) and preserve exact `/api/v1/*` routes, status codes, and `{"detail": "..."}` error compatibility |
| **Neon Serverless Cold Starts / Connection Drops** | Medium | Transient connection resets in HikariCP | Configure `connectionTimeout`, `maxLifetime` (240s), `keepaliveTime`, `validationTimeout`, and retry-safe transaction handling |
| **Offline Sync Duplicates & Conflicts** | High | Duplicate scans/packing batches or overwriting newer web edits | Enforce `(user_id, operation_id)` unique idempotency in `sync_operations`, `version` optimistic locking on mutable records, and structured `conflict` responses |
| **Windows Sandbox `EPERM` on `pnpm install`** | Low | Sandboxed `pnpm` store access fails | Run `pnpm install`/`add` with `BypassSandbox: true` per environment rules; run builds/tests sandboxed |
