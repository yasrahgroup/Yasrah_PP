# PHASE 1 BASELINE AUDIT REPORT
**Project:** Global Glass Manufacturing ERP / MES Platform (Yasrah_PP)  
**Execution Stage:** Stage 0 — Complete Workspace Audit & Baseline Verification  
**Date:** November 2026  
**Status:** ✅ COMPLETED

---

## 1. ENVIRONMENT & TOOLCHAIN BASELINE

| Component | Verified Version | Environment Details / Command Output |
|---|---|---|
| **Node.js** | `v24.13.0` | Verified via `node -v` |
| **pnpm** | `9.15.0` | Verified via `pnpm -v` (requires unsandboxed execution on Windows for store management) |
| **Java JDK** | `17.0.12 LTS` | Oracle JDK 17 (`Java(TM) SE Runtime Environment build 17.0.12+8-LTS-286`) |
| **Apache Maven** | `3.9.9` | Verified via `mvnw.cmd -version` (`backend/java/.mvn/wrapper`) |
| **Git** | **NOT INITIALIZED** | `fatal: not a git repository` — TR-002 confirmed |

---

## 2. MONOREPO STRUCTURE AUDIT

The project is structured as a pnpm workspace consisting of:
- **`apps/web`**: React 18.3.1, Vite 5.4.8, TypeScript 5.6.2, Tailwind CSS 3.4.13, TanStack Query v5.56.2, React Router DOM 6.30.6.
- **`apps/mobile`**: React Native 0.76.6, Expo SDK 58 (~52.0.25), Expo Router v4, Expo SQLite 15.0.5, Expo Camera 16.0.10.
- **`backend/java`**: Spring Boot 3.4.13, Spring Modulith 1.3.4, Spring Security 6.4.x, JJWT 0.12.6, Spring Data JPA, Flyway migrations (V1 through V25).
- **`packages/*`**: 6 shared monorepo packages (`api-client`, `configuration`, `design-system`, `ui`, `utilities`, `validation`).
- **`database/*`**: Database maintenance and seed scripts (`dev-seed.sql`).

---

## 3. VERIFICATION OF PREVIOUSLY IDENTIFIED TECHNICAL RISKS

### TR-001: Missing Web Testing Dependencies
- **Status:** **CONFIRMED & ACTIVE**
- **Findings:** Running Vitest (`npx vitest run`) in `apps/web` fails across all 14 test suites because `apps/web/vitest.setup.ts` attempts to import `@testing-library/jest-dom`, which is missing from `apps/web/package.json`. In addition, `vite.config.ts` fails `tsc -b` compilation because the Vite `defineConfig` call lacks Vitest configuration type declarations.

### TR-002: Missing Git Repository
- **Status:** **CONFIRMED & ACTIVE**
- **Findings:** The workspace root directory contains no `.git` folder (`fatal: not a git repository`). No commit history or branch tracking exists.

### TR-003: Missing Database-Level Protection Against Duplicate Active Production Operation Runs (DEF-003)
- **Status:** **CONFIRMED & ACTIVE**
- **Findings:** Table `operation_runs` (defined in `V1__baseline.sql`) has foreign keys to `routing_steps(id)` and `users(id)`, but lacks a partial unique index on `(routing_step_id) WHERE status = 'IN_PROGRESS'`. Under concurrent START scans, multiple active runs can be inserted simultaneously.

### TR-004: Static QR Tokens Without Expiration (DEF-013)
- **Status:** **CONFIRMED & ACTIVE**
- **Findings:** While `V1__baseline.sql` defined a nullable `qr_expires_at` column, `OrderService.generateJobCard()` instantiates `JobCardEntity` without setting `qrExpiresAt` (leaving it `NULL`). `ScanService` only checks expiration if `qrExpiresAt != null`, allowing initially generated QR tokens to remain valid indefinitely.

### TR-005: Insecure Production Secret Fallback Values
- **Status:** **CONFIRMED & ACTIVE**
- **Findings:** In `backend/java/src/main/resources/application.yml`, `app.secret-key` defaults to `${SECRET_KEY:prod-only-replace-this-in-production-with-32-chars-random}`. If deployed in production without explicitly passing `SECRET_KEY`, the application boots with an insecure public key.

---

## 4. BASELINE TEST & BUILD EXECUTION SUMMARY

| Layer | Execution Attempted | Baseline Result | Root Cause / Discrepancy |
|---|---|---|---|
| **Web Build** | `tsc -b && vite build` | **FAILED** | `vite.config.ts(16,3): error TS2769: 'test' does not exist in type 'UserConfigExport'` |
| **Web Tests** | `vitest run` | **FAILED (14 suites failed)** | Missing `@testing-library/jest-dom` import resolution |
| **Backend Compilation** | `mvn compile -DskipTests` | **PASSED (10.9s)** | Spring Boot 3.4.13 modular monolith compiles cleanly |
| **Backend Tests** | `mvn test` (selective) | **RUNNING / ENV SENSITIVE** | 22 test classes exist; unit tests pass, PDFBox headless font scan causes timeout in sandboxed environment |
| **Mobile Tests** | `jest --runInBand` | **PASSED (3/3 suites passed, 11/11 tests)** | `offline-sync.test.ts`, `inventory-module.test.ts`, `mobile-ui.test.tsx` passed in 13.1s |
| **Database Migrations** | Flyway V1-V25 inspection | **VERIFIED** | 25 sequential migration scripts in `src/main/resources/db/migration/` |

---

## 5. STAGE 0 CONCLUSION & ACTION PLAN

The workspace is thoroughly audited and ready for Phase 1 execution. We proceed immediately to:
1. **Stage 1:** Web Testing Infrastructure (Resolve TR-001: install dependencies, fix `vite.config.ts` types, run and verify all 14 web test suites and production build).
2. **Stage 2:** Backend Test Stabilization (Fix test runner configurations and execute backend test suite).
3. **Stage 3:** Git & CI/CD Foundation (Initialize git, configure `.gitignore`, commit baseline, and configure GitHub Actions CI).
4. **Stage 4:** DEF-003 Database Duplicate Operation Protection (Flyway migration & controller handling).
5. **Stage 5:** DEF-013 Secure QR Token Expiration & Rotation (Configure 24h default, update generator, verify scanner).
6. **Stage 6:** TR-005 Production Secret Hardening (Fail on startup in production if secret missing).
7. **Stage 7:** Comprehensive Phase 1 Verification & Final Reporting.
