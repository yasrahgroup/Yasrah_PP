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
