# QR Security & Token Lifecycle Report (Stage 5)

**Date:** 2026-11-29  
**Scope:** Stage 5 – Resolve DEF-013 / TR-004 (Secure QR Token Expiration & Rotation)  
**Status:** COMPLETED

---

## 1. Executive Summary
Technical Risk **TR-004 / DEF-013** has been resolved:
1. **Initial Expiration Assignment:** In `OrderService.generateJobCard()`, when a `JobCardEntity` is first created, its `qrExpiresAt` timestamp is now explicitly calculated using `Instant.now().plus(properties.getQrTokenTtlHours(), ChronoUnit.HOURS)`. Initial QR codes no longer have `NULL` expiration dates.
2. **Scan Validation Guard:** In `ScanService.processScan()`, all incoming scan tokens are validated against `jobCard.getQrExpiresAt()`. Expired QR tokens are rejected with a 400 Bad Request (`BusinessRuleException: This job card QR code has expired`), and the scan rejection is recorded in the audit event log (`scanAuditHelper.recordRejected()`).
3. **QR Rotation Functionality:** `JobCardService.rotateQrToken(UUID jobCardId)` and its controller endpoint `POST /api/v1/job-cards/{jobCardId}/rotate-qr` allow authorized shop floor managers to regenerate expired or compromised QR tokens, issuing a new UUID token and refreshing `qrExpiresAt` and `qrRotatedAt`.
4. **Automated Verification:** Verified via automated unit tests in `ServiceUnitTests.java`:
   - `scanServiceRejectsExpiredQrToken`: Verifies that scan operations with an expired QR token fail with the expected error message.
   - All 4 tests in `ServiceUnitTests` passed cleanly (100% pass rate).

---

## 2. Test Verification

Command:
```powershell
./mvnw.cmd test -Dtest="ServiceUnitTests"
```

Result:
```text
[INFO] Running com.project.ServiceUnitTests
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0, Time elapsed: 5.424 s -- in com.project.ServiceUnitTests
[INFO] Results:
[INFO] Tests run: 4, Failures: 0, Errors: 0, Skipped: 0
[INFO] BUILD SUCCESS
```
