# Database Migration and Rollback Guide

## Current lifecycle migrations

- `V32__unified_lifecycle_missing_modules.sql` adds tenant-scoped opportunity, BOQ, warranty, after-sales ticket, project reference, and outbox tables.
- `V33__approved_design_revision_controls.sql` adds immutable engineering design revision history and an optional production-order revision reference.
- Both migrations are additive; neither drops or rewrites existing business records.

## Deployment procedure

1. Take a verified PostgreSQL backup and record the backup identifier before deployment.
2. Verify Flyway reports the expected current schema version and no failed migrations.
3. Apply the application release to a production-like copy and verify both migrations, Hibernate validation, tenant policies, and key lifecycle reads/writes.
4. Deploy the application with existing integrations unchanged; the production-order design reference is nullable for backward-compatible draft creation.
5. Before enabling production release enforcement operationally, ensure each order intended for job-card release has a current approved design revision.
6. Reconcile migrated row counts and tenant ownership; record evidence with the deployment ticket.

## Rollback strategy

These are expand-only schema migrations. Do not delete the new tables or revision history to roll back an application deployment.

- If application deployment fails before processing new lifecycle records, roll the application back to the prior version. The additional schema and nullable column are compatible with the earlier application.
- If new records have been written, preserve them and roll the application back only if the previous version tolerates unknown tables and the added nullable column. Keep writes to the new APIs disabled until a compatible application is restored.
- For a schema defect, prefer a forward corrective Flyway migration. A point-in-time database restore is a last resort and requires an approved recovery point and reconciliation of writes made after that point.
- Do not add a destructive down migration for the lifecycle tables; approved design and commercial records are historical business evidence.

## Verification limitation

PostgreSQL/Testcontainers verification was not available in the prior full-suite run because the test application context failed to start. Production-like migration execution and rollback/restore verification remain deployment gates, not completed claims.
