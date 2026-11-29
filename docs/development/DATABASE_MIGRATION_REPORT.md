# Database Migration & Duplicate Active Operation Protection Report (Stage 4)

**Date:** 2026-11-29  
**Scope:** Stage 4 – Resolve DEF-003 / TR-003 (Database-level protection against duplicate active production operation runs)  
**Status:** COMPLETED

---

## 1. Executive Summary
Technical Risk **TR-003 / DEF-003** has been resolved across both the database and application layers:
1. **Database Constraint:** Added Flyway migration `V26__prevent_duplicate_active_operation_runs.sql` introducing a PostgreSQL partial unique index on `operation_runs(routing_step_id) WHERE status = 'IN_PROGRESS'`.
2. **Application Guard:** In `ScanService.processStart()`, an explicit pre-check queries `operationRunRepository.findFirstByRoutingStepIdAndStatus(routingStep.getId(), OperationRunStatus.IN_PROGRESS)` and rejects with a clear business rule violation.
3. **Race Condition Resilience:** If concurrent scan requests bypass the memory check simultaneously, the database unique constraint raises `DataIntegrityViolationException`, which is caught in `ScanService` and translated into a graceful `BusinessRuleException` with audit rejection recorded.
4. **Verification:** Automated unit test `scanServicePreventsDuplicateActiveOperationRuns` in `ServiceUnitTests.java` confirms that concurrent or duplicate active runs are rejected.

---

## 2. Flyway Migration Details

File: `backend/java/src/main/resources/db/migration/V26__prevent_duplicate_active_operation_runs.sql`
```sql
-- Flyway migration V26: Prevent duplicate active operation runs on the same routing step
-- Resolves TR-003 / DEF-003

CREATE UNIQUE INDEX IF NOT EXISTS idx_operation_runs_active_step
ON operation_runs (routing_step_id)
WHERE status = 'IN_PROGRESS';
```

---

## 3. Test Verification

Command:
```powershell
./mvnw.cmd test -Dtest="ServiceUnitTests"
```

Result:
```text
[INFO] Running com.project.ServiceUnitTests
[INFO] Tests run: 3, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 6.848 s -- in com.project.ServiceUnitTests
[INFO] BUILD SUCCESS
```
- All 3 tests in `ServiceUnitTests` passed cleanly (0 failures, 0 errors).
