# Phase 1 Remaining Issues & Technical Debt

**Date:** 2026-11-29  
**Scope:** Phase 1 – Foundation, Testing, Security and Production Hardening

---

## 1. Resolved Risks & Defects in Phase 1

All primary Phase 1 defects and technical risks have been resolved and verified with regression tests:
- **TR-001 (Resolved):** Web testing dependencies (`@testing-library/react`, `@testing-library/jest-dom`) installed; Vitest 2.x ESM setup aligned; 142/142 tests passing.
- **TR-002 (Resolved):** Git repository initialized with full production `.gitignore` and baseline commits.
- **TR-003 / DEF-003 (Resolved):** Database partial unique index on `operation_runs(routing_step_id) WHERE status = 'IN_PROGRESS'` added via Flyway migration `V26`. Application pre-checks and concurrency constraint handling implemented.
- **TR-004 / DEF-013 (Resolved):** Initial `qrExpiresAt` assignment added to `OrderService.generateJobCard()`; QR token expiration validated in `ScanService.processScan()`; rotation functionality verified.
- **TR-005 (Resolved):** Production secret fail-fast validation implemented in `ProjectApplication.java`, preventing startup under production profile when default/insecure keys are used.

---

## 2. Low-Priority Items Deferred to Phase 2

The following items are healthy architectural recommendations scheduled for Phase 2 implementation:

1. **Web Bundle Code Splitting:**
   - *Current State:* Production chunk `index-*.js` is ~2MB uncompressed (549kB gzip).
   - *Recommendation:* Introduce route-based code-splitting using React `lazy()` and `Suspense` in `apps/web/src/App.tsx` to reduce initial vendor chunk size below 500kB.
   - *Priority:* Low (Performance optimization).

2. **Dockerized PostgreSQL Testcontainers in Local CI:**
   - *Current State:* `PostgresTestcontainersTest` requires an active Docker daemon. In environments without Docker running, the test suite falls back cleanly to PostgreSQL-compatible in-memory H2.
   - *Recommendation:* Configure GitHub Actions workflow runner with Docker service to run `PostgresTestcontainersTest` on PR merges.
   - *Priority:* Low (CI environment enhancement).

3. **QR Rotation Batch Automation:**
   - *Current State:* QR tokens can be rotated individually via `POST /api/v1/job-cards/{id}/rotate-qr`.
   - *Recommendation:* In Phase 2, provide a scheduled Spring task (`@Scheduled`) to automatically flag and notify floor supervisors of QR tokens nearing expiration (e.g., within 4 hours).
   - *Priority:* Medium (Operational enhancement).
