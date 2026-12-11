# Module Dependency Matrix & Ownership

## 1. Module Ownership

| Module | Layer | Owner Role | Primary Tables |
|---|---|---|---|
| `identity` | Platform | Platform Core Team | `users`, `mobile_devices` |
| `security` | Platform | Security Team | `refresh_tokens` |
| `authorization` | Platform | Security Team | (Policy / RBAC) |
| `tenancy` | Platform | Platform Core Team | `tenants` |
| `companymanagement` | Platform | Platform Core Team | `company_settings` |
| `platformadmin` | Platform | Platform Super Admin | — |
| `featuremanagement` | Platform | Platform Super Admin | `platform_features`, `tenant_features` |
| `subscriptionmanagement` | Platform | Platform Core Team | `tenant_subscriptions` |
| `auditmanagement` | Platform | Security / Compliance | `security_audit_logs` |
| `platformsettings` | Platform | Platform Core Team | — |
| `observability` | Platform | SRE / Platform | — |
| `organization` | Business | Operations Team | `work_centers` |
| `crm` | Business | Commercial Team | `customers` |
| `projects` | Business | Projects Team | `projects` |
| `glassengineering` | Business | Engineering Team | `products`, `glass_cutting_patterns` |
| `sales` | Business | Commercial Team | `production_orders` |
| `procurement` | Business | Supply Chain Team | (Procurement facade) |
| `inventory` | Business | Warehouse Team | `raw_materials`, `raw_material_stock`, `raw_material_movements`, `packing_batches` |
| `production` | Business | Manufacturing / MES | `job_cards`, `routing_steps`, `operation_runs`, `scan_events`, `shift_handovers`, `work_center_downtime` |
| `qualitymanagement` | Business | QA / Conformance | `qc_inspections`, `rework_items` |
| `finance` | Business | Finance Team | (Finance facade) |
| `reporting` | Business | Analytics & Integrations | `notifications`, `sync_operations`, `sync_changes`, `integration_webhooks` |

## 2. Allowed Dependency Rules

1. **Business modules → Platform Core**: Allowed via public `api/` and `application/service/` interfaces.
2. **Cross-module `internal/` access**: **PROHIBITED** (enforced by `ArchitectureTest.internalPackagesMustNotBeAccessedFromOtherModules`).
3. **Domain → Web access**: **PROHIBITED** (enforced by `ArchitectureTest.domainLayerMustNotDependOnWebLayer`).
4. **Shared packages → App code**: **PROHIBITED** (enforced by `tools/repository-audit/audit-boundaries.mjs`).

## 3. Lifecycle Identity Ownership

Lifecycle identifiers stay with their owning business module; do not create duplicate copies of sales, finance, or manufacturing entities to simulate a separate microservice.

| Lifecycle identity / capability | Owning module | Current implementation / integration point |
|---|---|---|
| Customer, lead, opportunity | `crm` | Customer and lead APIs; opportunity records and stage lifecycle |
| Design and design revision | `glassengineering` | Tenant-scoped immutable revision records; `glass3dstudio` continues to own model/configuration assets |
| BOQ and estimation | `estimation` | Versioned BOQ records/items, estimation linkage, approval and supersession |
| Quotation and sales order | `sales` | Existing quotation and sales-order records with immutable UUID primary keys |
| Production order | `sales` | Existing production-order record; pinned approved design revision required for job-card release |
| Delivery and dispatch | `inventory` | Dispatch note, packing batch, vehicle/POD fields and dispatch APIs |
| Installation and handover | `projects` | Installation tasks/teams, snags, material use and handover checklists |
| Invoice and payment | `finance` | Existing invoice, payment, AP/AR and ledger records |
| Warranty and after-sales service | `projects` | Tenant-scoped warranty, activation and service-ticket records |
| Project 360 | `projects` | Aggregates project-owned records and lifecycle references; broader module-owned read integration is still open |
| Workflow and approval | `production` and domain modules | Manufacturing workflow exists; a reusable cross-module configurable approval engine remains open |
| Reporting and intelligence | `reporting` | Existing analytics/reporting; forecasting and recommendation workflows remain incomplete |

These are modular-monolith ownership boundaries, not claims that each capability has complete end-to-end coverage. Remaining work and evidence are tracked in [IMPLEMENTATION_GAP_REPORT.md](IMPLEMENTATION_GAP_REPORT.md) and [ERP_MES_2_0_RISK_REGISTER.md](ERP_MES_2_0_RISK_REGISTER.md).
