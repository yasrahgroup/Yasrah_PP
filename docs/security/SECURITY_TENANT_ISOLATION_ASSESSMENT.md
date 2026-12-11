# Security and Tenant-Isolation Assessment

## Assessment scope and limits

This is a repository-level engineering assessment, not a penetration test, security certification, or proof of production readiness. It is based on source inspection and the test results recorded in the implementation gap report. PostgreSQL RLS behavior has not been verified in this environment.

## Existing controls observed

- Spring Security authentication and method-level `@PreAuthorize` checks are used by business API controllers.
- Tenant context is established for HTTP requests and used by many module services.
- Database migrations add tenant columns, RLS policies and tenant-aware indexes.
- Central RBAC, branch assignments, audit logging, refresh-token rotation and feature enablement exist.
- The previous backend suite includes tenant/security and authorization tests; its complete run did not pass.
- Newly added lifecycle reads are tenant-scoped in repositories. Engineering revision approval checks the active tenant before accepting the revision.

## Findings and required evidence

| Area | Finding | Severity | Required verification |
|---|---|---|---|
| Regression state | Full backend baseline had 3 failed tests and 2 Testcontainers errors. An RBAC test expected 403 but received 404; this requires review before relying on its authorization assertion. | High | Fix and rerun the complete backend suite in Docker-enabled CI |
| Tenant query coverage | Existing tenant columns and filters do not prove every service, export, report, scheduler and event consumer scopes queries consistently. | Critical | Automated cross-tenant negative tests for each endpoint and non-HTTP consumer |
| PostgreSQL RLS | RLS policies exist, but PostgreSQL/Testcontainers could not initialize in the prior test run. | Critical | Run migrations and isolation tests against PostgreSQL with tenant context set, unset and switched |
| Authorization coverage | APIs have method-level checks, but permission/role coverage across all actions and company/branch/department scopes is incomplete. | High | Table-driven allow/deny tests per route and action; verify no frontend-only enforcement |
| Design release | Production release is guarded by a current approved design revision in the service path. All sync/background release paths still require verification. | High | Attempt stale, cross-tenant and missing revision release through REST, sync and async paths |
| Outbox | Tenant-scoped event persistence is present; a dispatcher, retries and dead-letter recovery are not verified. | High | Test atomic business transaction/outbox writes, lease expiry, retries, duplicate delivery and dead-letter recovery |
| Document access | Document metadata exists, but authenticated, tenant-scoped file streaming and URL policy need endpoint-by-endpoint validation. | High | Verify access control, signed URL expiration and cross-tenant denial |

## Current test evidence

- Repository boundary audit: passed for 23 backend modules.
- Focused lifecycle and production revision tests: 11 passed in the last reported run; rerun after final source changes is required.
- Full backend baseline: not green (82 tests, 3 failures, 2 errors).
- PostgreSQL/Testcontainers: not verified.

## Release gate

Do not treat this assessment as a pass. Before production rollout, close the critical/high findings, pass PostgreSQL migration and isolation tests, and record independent security review and restore/rollback evidence.
