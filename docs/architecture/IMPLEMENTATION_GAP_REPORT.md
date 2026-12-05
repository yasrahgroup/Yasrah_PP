# Yasrah Glass ERP/MES 2.0 Implementation Gap Report

## Audit scope

This baseline audit was performed against the current repository before implementation of additional Version 2.0 capabilities. It records observed structure and executable evidence; it does not assert that an existing screen or API is production-ready.

## Baseline architecture

- Repository architecture: React/Vite web application, Expo React Native application, and a Java 17 Spring Boot 3.4 modular monolith.
- Backend architecture: Spring Modulith with module packages under `com.project.modules`.
- Database: PostgreSQL via shared schema, Flyway migrations, and tenant-scoped application context.
- Frontend architecture: permission-aware React Router, feature-aware navigation, and generated API client packages.
- Security: JWT refresh-token lifecycle, RBAC, tenant filtering, branch scoping, audit logging, and feature enablement.

## Repository inventory

- Backend modules: 23 package modules, including 41 REST controller classes.
- Flyway migrations: `V1` through `V33`.
- Backend test area: unit, integration, security, tenant, ArchUnit, PostgreSQL/Testcontainers, and Glass 3D test classes.
- Web module pages: CRM, sales, site survey, estimation, production, inventory, procurement, quality, finance, projects, reporting, platform administration, and Glass 3D Studio.
- Mobile modules: inventory, dispatch, packing, QC, scan, survey, workflows, SQLite local schema, and draft synchronization.
- Executable repository controls: repository boundary audit and workspace quality audit.

## Verified baseline results

The following checks passed:

- `npm run audit:boundaries`: passed for 32 directories and 23 backend modules.
- `npm run quality:check`: passed.
- `npm run typecheck`: passed for the web application.
- Baseline `./mvnw.cmd test -B`: completed with `82` tests, `3` failures and `2` errors.
- Lifecycle slice `LifecycleMissingModulesTest`: 3 tests passed before design revision work was added.
- Latest focused run `-Dtest=LifecycleMissingModulesTest,ServiceUnitTests`: production tests passed; the design-revision supersession test exposed a tenant-context lookup issue, now fixed. Rerun is in progress.

Observed backend blockers:

- `Glass3dStudioRemediationTest.allGlass3dControllerEndpointsEnforceExplicitRoleOrAuthorityRbac`: `Glass3dModelController.getModelById` does not have explicit role/authority RBAC.
- `ProcurementModuleIntegrationTest.fullProcurementWorkflowWithTenantIsolationAndPermissions`: procurement workflow expected HTTP 200 but received HTTP 422.
- `RbacSecurityIntegrationTest.enforcesAuthenticationAndRoleBasedAuthorization`: authorization test expected HTTP 403 but received HTTP 404.
- `PostgresTestcontainersTest`: both PostgreSQL/Testcontainers tests errored while loading the application context. Docker or container availability must be verified before this environment can run those tests.

## Existing-versus-target assessment

| Capability | Existing evidence | Baseline status | Primary gap |
|---|---|---|---|
| Modular monolith | Spring Modulith, ArchUnit, module package boundaries | Present | Cross-module transaction and event conformance is not yet proven end-to-end |
| Tenant isolation | Tenant context/filter, tenant columns, RLS migrations | Partially verified | All background jobs, reports, exports, and event consumers need consistent verification |
| RBAC and features | Centralized RBAC, branch assignments, feature registry | Present | Company/department/record scope matrix needs complete positive and negative API verification |
| CRM | Customer, lead, enquiry, follow-up, communication, documents, and opportunity API | Present / incremental | Opportunity-to-won sales-order conversion is not yet implemented |
| Estimation and sales | Estimation, quotation, sales order, BOQ identity, and workflow code | Present / incremental | End-to-end quote-to-project-to-production reconciliation is not yet verified |
| Glass 3D Studio / Engineering | Models, asset versions, engineering design revisions, approval API and impact-analysis payload | Present / incremental | Impact analysis is captured but not yet calculated across stock, cost, quotation, production and delivery |
| Procurement | Suppliers, requisitions, purchase orders, receipts and invoice support | Present | End-to-end reconciliation across requisition, receipt, inventory and AP needs stronger E2E evidence |
| Inventory | Stock, movements, warehouses/racks, packing and dispatch entities | Present | Concurrent stock invariants and full lot/batch traceability need gap-specific verification |
| MES | Job cards, operations, work centres, scans, WIP, QC, rework and dispatch readiness | Present / incremental | Job-card release now requires a currently approved revision; full golden-path regression remains |
| Projects and installation | Projects, teams, tasks, snags, material consumption, handover, Project 360, warranty and service ticket APIs | Present / incremental | Aggregate currently includes project lifecycle references and after-sales records, not all module-owned history |
| Finance | AR/AP, invoices, payments, GL, bank statements, VAT and credit/debit notes | Present | Posted transaction immutability and reconciliation controls require broader verification |
| Offline mobile | SQLite drafts, sync queue, inventory cache and conflict UI/tests | Present | Server conflict semantics and designated workflow synchronization need end-to-end verification |
| Integration reliability | Sync operations, webhooks, event outbox identity and idempotent enqueue | Partial | A poller/dispatcher, retry backoff, dead-letter workflow and business-event producers are still needed |
| Automation/intelligence | Reports and dashboards | Partial | Traceable permission-aware forecasting and human approval gates are not established |

## High-confidence gaps

1. Delivery planning, vehicle allocation, QR tracking and proof-of-delivery still lack a consolidated logistics lifecycle/API.
2. Sales orders, quotations, invoices and payments have owning entities but lack an end-to-end immutable identity/reconciliation acceptance test.
3. Design revision impact analysis is not yet wired to costing, inventory reservations, quotation changes, production planning or delivery commitments.
4. Outbox events can be enqueued idempotently, but no transactional business-event producer or reliable dispatcher/retry/dead-letter consumer is implemented yet.
5. General configurable workflow/approval chains are not established; production workflow is not a reusable business approval engine.
6. Mobile SQLite drafts, queueing, caching and conflict resolution exist; offline inventory and site-operation synchronization still need server-backed end-to-end verification.
7. RBAC, tenant isolation for reports/exports/background jobs, financial reconciliation, CAD import/2D-to-3D, performance/load measurements and full lifecycle E2E remain open.

## Worktree safety

The repository is not clean. Numerous source, test, report, and migration files are modified or untracked at baseline. This audit and subsequent implementation must preserve unrelated in-progress work and avoid resetting or reverting existing changes.

## Implemented lifecycle slices

Delivered high-priority identities and APIs:

- CRM opportunities with stage, probability, owner, project, and sales-order linkage.
- Versioned BOQ records and BOQ line items with approval and supersession rules.
- Project warranties with activation and after-sales service tickets.
- Project lifecycle references and a Project 360 aggregate endpoint.
- Tenant-scoped transactional integration outbox events with idempotent `eventId` publishing and status tracking.
- Tenant-scoped project repository lookups and project creation through the active tenant context.
- Explicit engineering design revisions with submit/impact-analysis/approve flow; approval supersedes older revisions without deleting their history.
- Production order pinning to a design revision and release guard requiring that revision to remain approved.
- Flyway migrations `V32__unified_lifecycle_missing_modules.sql` and `V33__approved_design_revision_controls.sql`.

Focused verification from the completed lifecycle slice:

- `LifecycleMissingModulesTest`: 3 tests passed.
- Repository boundary audit: passed.
- Workspace quality check: passed.
- Backend compile: passed.

Prioritized next work:

1. Implement delivery/dispatch planning, vehicle assignment, QR status and proof-of-delivery using the existing inventory dispatch ownership.
2. Add reusable approval definitions/requests and authorization history rather than duplicating workflow logic in each module.
3. Connect lifecycle domain changes to the outbox in the same transaction and implement an idempotent dispatcher with retry/dead-letter handling.
4. Add business-event adapters and complete Project 360 via module-owned read APIs.
5. Add missing negative tenant/RBAC tests and end-to-end CRM-to-payment-to-warranty scenarios.
6. Measure API/database performance and document only executed results.
