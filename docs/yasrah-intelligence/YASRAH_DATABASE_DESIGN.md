# YASRAH GLASS INTELLIGENCE — Database Design & Migration Blueprint

**Document Status:** Phase 0 Canonical Deliverable (Shard A)  
**Baseline Migrations:** `V1`–`V39` (`backend/java/src/main/resources/db/migration/`)  
**Next Available Migration:** **`V40`**  
**Target RDBMS:** PostgreSQL 16+ (Neon `neondb` in production; Testcontainers `postgres:16-alpine` for RLS/Flyway verification; H2 `MODE=PostgreSQL` for fast unit/OpenAPI tests).

---

## 1. Authoritative `V1`–`V39` Table Ownership Map

### 1.1 Module-to-Table Ownership (`V1`–`V39`)

| Owner Module | Tables Owned | Introducing Migration(s) |
|---|---|---|
| `tenancy` | `tenants`, `cross_company_access_grants` | `V6`, `V8`, `V24` |
| `identity` | `users`, `mobile_devices` | `V1`, `V2`, `V6`, `V20`, `V23`, `V25` |
| `security` | `refresh_tokens` | `V2` |
| `authorization` | `departments`, `branches`, `user_branch_assignments`, `rbac_roles`, `rbac_role_permissions`, `rbac_user_roles`, `rbac_user_permission_overrides`, `rbac_role_assignment_history` | `V20`, `V31` |
| `companymanagement` | `company_settings`, `company_roles` | `V6`, `V8`, `V11`, `V12` |
| `featuremanagement` | `platform_features`, `tenant_features`, `feature_config_history` | `V6`, `V8`, `V28` |
| `subscriptionmanagement` | `tenant_subscriptions` | `V6` |
| `auditmanagement` | `security_audit_logs` | `V2`, `V10` (append-only triggers) |
| `tenancy` / Security Infra | `rls_audit_log` (platform-only RLS audit log) | `V35`, `V36` |
| `organization` | `work_centers` | `V1`, `V6` |
| `crm` | `customers`, `customer_contacts`, `crm_leads`, `crm_enquiries`, `crm_follow_ups`, `crm_communications`, `crm_documents`, `crm_opportunities` | `V1`, `V6`, `V16`, `V32` |
| `sitesurvey` | `site_surveys`, `site_survey_openings`, `site_survey_attachments` | `V16` |
| `estimation` | **Active:** `estimation_records`, `estimation_record_items`, `tax_configurations`, `boq_records`, `boq_items`<br>**Legacy/Unused V15:** `estimations`, `estimation_line_items`, `cost_templates`, `quotation_versions` | `V15`, `V16`, `V21`, `V22`, `V32` |
| `sales` | `production_orders`, `sales_enquiries`, `quotations`, `quotation_items`, `sales_orders`, `sales_order_amendments` | `V1`, `V6`, `V16`, `V29`, `V33` |
| `procurement` | `suppliers`, `warehouses`, `purchase_requisitions`, `purchase_requisition_items`, `supplier_quotations`, `supplier_quotation_items`, `purchase_orders`, `purchase_order_items`, `goods_receipt_notes`, `grn_items`, `incoming_inspections`, `supplier_invoices`, `purchase_returns`, `purchase_return_items` | `V7`, `V14` |
| `inventory` | `raw_materials`, `raw_material_stock`, `raw_material_movements`, `warehouse_racks`, `packing_batches`, `dispatch_notes`, `dispatch_note_items` | `V1`, `V6`, `V17`, `V18`, `V34` |
| `glassengineering` | `products`, `engineering_design_revisions`, `glass_cutting_patterns`, `glass_cutting_pattern_parts`<br>**Unused V15 (wire in M1):** `cutting_optimization_runs`, `raw_material_consumption` | `V1`, `V6`, `V15`, `V33` |
| `glass3dstudio` | `glass_3d_categories`, `glass_3d_models`, `glass_3d_materials`, `glass_3d_configurations`, `glass_3d_layers`, `glass_3d_templates`, `glass_3d_assets`, `glass_3d_approvals`, `glass_3d_exports`, `glass_3d_versions` | `V27` |
| `production` | `job_cards`, `routing_steps`, `operation_runs`, `scan_events`, `shift_handovers`, `work_center_downtime`, `machines`, `production_schedules`, `shop_floor_terminals` | `V1`, `V3`, `V4`, `V6`, `V13`, `V17`, `V26` |
| `qualitymanagement` | `qc_inspections`, `rework_items`, `qc_inspection_templates`, `qc_defect_categories` | `V1`, `V6`, `V17` |
| `projects` | `projects`, `installation_teams`, `installation_team_members`, `installation_tasks`, `project_snags`, `project_snag_photos`, `project_handover_checklists`, `handover_checklist_items`, `site_material_consumptions`, `project_warranties`, `after_sales_service_tickets`, `project_lifecycle_references` | `V1`, `V6`, `V18`, `V30`, `V32` |
| `finance` | `finance_settings`, `invoices`, `invoice_items`, `payments`, `ap_payments`, `expenses`, `chart_of_accounts`, `journal_entries`, `journal_entry_lines`, `bank_accounts`, `bank_statement_lines`, `credit_debit_notes`, `vat_returns` | `V18`, `V19` |
| `reporting` | `notifications`, `sync_operations`, `sync_changes`, `integration_webhooks`, `integration_events`, `webhook_deliveries`, `integration_outbox_events` | `V2`, `V5`, `V32`, `V39` |

---

## 2. `V35`–`V39` RLS Hardening & Audit Findings

### 2.1 How `V36`–`V39` Enforce Fail-Closed RLS
- **`V36__rls_security_hardening.sql`:**
  - Creates three `NOLOGIN NOINHERIT` roles: `platform_super_admin`, `platform_maintenance`, and `rls_test_user` (granted `ALL PRIVILEGES` on tables/sequences + `ALTER DEFAULT PRIVILEGES`).
  - Replaces `has_platform_super_admin_role()` with `SELECT pg_has_role(current_role, 'platform_super_admin', 'member')` — eliminating the `V35` vulnerability where a session setting `app.current_user_role` could spoof super-admin access.
  - Defines `current_tenant_context()` (`NULLIF(current_setting('app.current_tenant_id', true), '')::uuid`) and `rls_tenant_isolation_check(table_tenant_id UUID)` (returns `has_platform_super_admin_role()` if context is `NULL`, else `table_tenant_id = current_tenant_context()`).
  - Applies `ENABLE ROW LEVEL SECURITY`, `FORCE ROW LEVEL SECURITY`, `CREATE POLICY tenant_isolation_policy ... USING (...) WITH CHECK (...)`, and `AFTER INSERT OR UPDATE OR DELETE` trigger `trg_rls_audit` → `log_rls_access_auto()`.
  - Fails the migration (`RAISE EXCEPTION`) if any checked existing table lacks RLS, `tenant_isolation_policy`, or a `WITH CHECK` clause.
- **`V37` & `V38`:** Grants `rls_test_user` role and `USAGE ON SCHEMA public` to `current_user` so non-superuser Neon/cloud owners (e.g., `neondb_owner` with `BYPASSRLS`) can execute `SET ROLE rls_test_user` via `TenantAwareDataSourceProxy`.
- **`V39`:** Adds `notifications.tenant_id` (if missing) and grants `SELECT` to `rls_test_user`.

### 2.2 Critical Gap Identified in `V36` Explicit Table Array
`V36` iterates an explicit hardcoded array of table names with `IF EXISTS (...)`. Several names in `V36`'s array do not match the actual schema (`goods_receipts`, `stock_items`, `estimation_items`, `design_records`, etc.), while **actual tenant-scoped tables** were omitted from `V36` (retaining either permissive `V9`/`V31`/`V33` `IS NULL OR` policies or no RLS at all):
- `goods_receipt_notes`, `grn_items`, `incoming_inspections`, `purchase_requisitions`, `purchase_requisition_items`, `supplier_quotations`, `supplier_quotation_items`, `purchase_returns`, `purchase_return_items`, `warehouses`, `suppliers`
- `raw_material_stock`, `raw_material_movements`, `warehouse_racks`, `packing_batches`, `dispatch_notes`, `dispatch_note_items`, `glass_cutting_patterns`, `glass_cutting_pattern_parts`
- `estimation_record_items`, `tax_configurations`, `estimations`, `estimation_line_items`, `cost_templates`, `cutting_optimization_runs`, `raw_material_consumption`
- `site_surveys`, `site_survey_openings`, `site_survey_attachments`, `engineering_design_revisions`, `glass_3d_*` (10 tables)
- `routing_steps`, `operation_runs`, `scan_events`, `shift_handovers`, `work_center_downtime`, `machines`, `production_schedules`, `shop_floor_terminals`, `rework_items`, `qc_inspection_templates`, `qc_defect_categories`
- `customer_contacts`, `crm_enquiries`, `crm_follow_ups`, `crm_communications`, `crm_documents`, `sales_enquiries`, `sales_order_amendments`
- `installation_tasks`, `project_snags`, `project_snag_photos`, `project_handover_checklists`, `handover_checklist_items`, `site_material_consumptions`
- `expenses`, `payments`, `ap_payments`, `bank_statement_lines`, `credit_debit_notes`, `vat_returns`, `finance_settings`
- `departments`, `user_branch_assignments`, `rbac_role_assignment_history`

**Mandatory Rule:** In `V40` / `V41` (M1), run a schema-wide reconciliation block that enables `ENABLE/FORCE ROW LEVEL SECURITY` + fail-closed `tenant_isolation_policy` (`USING` + `WITH CHECK`) + `trg_rls_audit` on **every** tenant-scoped table carrying a non-null `tenant_id` (excluding only global reference tables where `tenant_id` is intentionally nullable like `platform_features` or system `rbac_roles`), AND require every `V40+` migration to apply the canonical RLS template to every new table.

---

## 3. V15 Unused Table Reconciliation Plan

`V15__estimation_costing_module.sql` created 6 tables that were never wired to JPA/services when `V16` introduced `estimation_records`:
1. `cutting_optimization_runs` (V15) — **REUSE in M1 (`V41`)**: Currently has `estimation_id UUID REFERENCES estimations(id)`. In `V41`, drop the FK to `estimations`, re-point `estimation_id` FK to `estimation_records(id) ON DELETE SET NULL`, add `engine_code`, `algorithm_version`, `multi_order_batch_json`, `remnants_used_count`, `remnants_created_count`, and apply fail-closed RLS + `trg_rls_audit`.
2. `raw_material_consumption` (V15) — **REUSE in M1 (`V41`)**: Already links `cutting_optimization_run_id` and `material_id` (`raw_materials`). Add `remnant_id UUID REFERENCES glass_remnants(id)` and apply fail-closed RLS + `trg_rls_audit`.
3. `estimations`, `estimation_line_items`, `cost_templates`, `quotation_versions` (V15) — **CONSOLIDATE / DO NOT DUPLICATE**: Keep `estimation_records` / `estimation_record_items` (`V16`) as the active estimation header/lines. Mark `EstimationEntity` / `EstimationLineItemEntity` as deprecated/legacy-read-only or migrate `cost_templates` into glass configurator rate cards without creating a third estimation table.

---

## 4. H2 vs PostgreSQL Flyway Parity Rules

- **`application-test.yml` (Fast Unit / MockMvc / OpenAPI Export):** Runs `jdbc:h2:mem:yasrah_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE` with `spring.flyway.enabled=false` and `spring.jpa.hibernate.ddl-auto=create-drop`.
- **PostgreSQL Testcontainers & Production (`application.yml`):** Runs `spring.flyway.enabled=true` (`V1`–`V69`) and `spring.jpa.hibernate.ddl-auto=validate`.
- **Strict Rules for All `V40+` Entities & Migrations:**
  1. Never use PostgreSQL-only JPA `columnDefinition` (like `jsonb`, `tstzrange`, `inet`) on `@Entity` fields unless H2 `MODE=PostgreSQL` supports it cleanly; prefer `@Column(columnDefinition = "TEXT")` or standard JDBC types (`uuid`, `varchar`, `numeric`, `boolean`, `timestamptz` / `Instant`, `integer`, `bigint`) in JPA, or `@JdbcTypeCode` only if verified in both H2 and Postgres.
  2. All PostgreSQL-only DDL (`ENABLE/FORCE ROW LEVEL SECURITY`, `CREATE POLICY`, `CREATE TRIGGER`, `PARTITION BY RANGE`, partial `WHERE` indexes, `CHECK` constraints, `jsonb`) MUST reside inside `V40+` Flyway SQL scripts and be verified via Testcontainers PostgreSQL integration tests (`RlsEnforcementTest` + per-milestone Testcontainers suites).
  3. Never edit committed `V1`–`V39` migrations. All `V40+` migrations must be forward-only and idempotent (`IF NOT EXISTS`, `ON CONFLICT DO NOTHING`).

---

## 5. Canonical `V40+` RLS & Optimistic Locking Templates

### 5.1 Mandatory RLS DDL Template for Every New Tenant-Scoped Table (`V40+`)
```sql
-- 1. Column & Index
-- tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT
-- CREATE INDEX IF NOT EXISTS ix_<table_name>_tenant ON <table_name> (tenant_id, ...);

-- 2. Grants & Fail-Closed RLS
GRANT SELECT, INSERT, UPDATE, DELETE ON <table_name> TO rls_test_user;
ALTER TABLE <table_name> ENABLE ROW LEVEL SECURITY;
ALTER TABLE <table_name> FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_policy ON <table_name>;
CREATE POLICY tenant_isolation_policy ON <table_name>
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

DROP TRIGGER IF EXISTS trg_rls_audit ON <table_name>;
CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON <table_name>
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();
```

### 5.2 `@Version` Optimistic Locking Plan
Currently 24 of 120 entities use `@Version` (notably `raw_materials`, `raw_material_stock`, `packing_batches`, `products`, `work_centers`, `customers`, `projects`, `job_cards`, `routing_steps`, `operation_runs`, `qc_inspections`, `rework_items`, `production_orders`, and procurement headers).  
**Additions required in M1–M6:**
- Add `version BIGINT NOT NULL DEFAULT 0` + `@Version` to: `glass_remnants`, `production_schedule_allocations`, `glass_passports`, `ncr_reports`, `manufacturing_cost_ledgers`, `invoices`, `payments`, `ap_payments`, `journal_entries`, `dispatch_notes`, `approval_requests`, `portal_quote_decisions`, `ai_action_proposals`.

---

## 6. `V40`–`V69` Schema Blueprint

### M1 (`V40`–`V44`): Domain B (P0) & Domain A Extensions
- **`V40__glass_configuration_engine.sql`** (`glassengineering`, `companymanagement`, `organization`):
  - `glass_configurations` (spec code, glazing type `SINGLE/IGU/LAMINATED/TRIPLE_IGU`, total thickness, thermal U-value, acoustic dB, `tenant_id`, `@Version`)
  - `glass_configuration_layers` (layer seq, glass substrate/coating/tint/spacer/gas/PVB/SGP interlayer, thickness_mm)
  - `glass_operation_catalog` (configurable fabrication/edge/drilling/cutout/tempering/HST/silk-screen rules & rates)
  - `glass_bom_routing_rules` (declarative rule mapping spec attributes → BOM components + ordered `StageEnum` routing steps)
  - `approval_workflows`, `approval_steps`, `approval_requests` (reusable multi-step maker-checker workflow engine)
  - `document_attachments` (centralized storage metadata for `DocumentStoragePort`)
  - `operator_skill_certifications` (operator `user_id`, stage/machine qualification, expiry_date)
- **`V41__ai_cutting_optimization_and_remnants.sql`** (`glassengineering`, `inventory`):
  - Reconcile V15 `cutting_optimization_runs` (`estimation_id` → `estimation_records(id)`, add `engine_code`, `algorithm_version`, `multi_order_batch_json`) & `raw_material_consumption` + apply V36 RLS.
  - `glass_remnants` (`tenant_id`, `source_material_id`, `source_run_id`, `width_mm`, `height_mm`, `thickness_mm`, `glass_type`, `rack_id`, `status` `AVAILABLE/RESERVED/CONSUMED/SCRAPPED`, `version` `@Version`).
  - `cutting_machine_exports` (`run_id`, `format` `DXF/CSV/OPTIMA`, `payload_ref`, `exported_at`).
  - Reconcile RLS across any unhardened `V1`–`V34` tenant-scoped tables.
- **`V42__advanced_production_planning_and_passport.sql`** (`production`):
  - `shift_calendars` (work center / plant shift windows, capacity minutes, active days)
  - `furnace_batch_profiles` (tempering/heat-soak thermal curve, thickness range, max bed area m², cycle minutes)
  - `production_schedule_allocations` (finite-capacity slot allocation linking `production_order_id`, `job_card_id`, `machine_id`, `shift_calendar_id`, `furnace_batch_id`, `planned_start`, `planned_end`, `bottleneck_flag`, `version`)
  - `glass_passports` (`passport_code`, `qr_token`, `production_order_id`, `job_card_id`, `lite_index`, `glass_config_id`, `raw_material_batch`, `furnace_batch_no`, `qc_status`, `dispatch_note_id`, `project_id`, `version`)
  - `glass_passport_events` (append-only custody & processing timeline: `event_type`, `stage`, `machine_id`, `operator_id`, `qc_result`, `occurred_at`, `metadata_json`)
- **`V43__advanced_quality_and_cost_intelligence.sql`** (`qualitymanagement`, `finance`):
  - `ncr_reports` (Non-Conformance Report: `ncr_no`, `inspection_id`, `job_card_id`, `defect_category_id`, `severity`, `disposition` `REWORK/SCRAP/CONCESSION`, `scrap_posted`, `status`, `version`)
  - `qc_inspection_results` (structured checklist item pass/fail & SPC measurement values)
  - `manufacturing_cost_ledgers` (`production_order_id`, `estimation_id`, `planned_total`, `actual_material_cost`, `actual_furnace_cost`, `actual_labor_cost`, `actual_rework_scrap_cost`, `variance_amount`, `version`)
  - `manufacturing_cost_lines` (cost component breakdown linked to `raw_material_movements`, `operation_runs`, `ncr_reports`)
- **`V44__domain_b_feature_registry_seed.sql`**: Seeds `GLASS_CONFIGURATOR`, `CUTTING_OPTIMIZATION_AI`, `ADVANCED_PLANNING`, `DIGITAL_PASSPORT`, `QUALITY_INTELLIGENCE`, `COST_INTELLIGENCE` into `platform_features` with `default_available = false` (enabled per verification gate).

### M3 (`V50`–`V54`): Domain D (P0) Customer & Dealer Portal
- **`V50__customer_dealer_portal.sql`** (`identity`, `customerportal`):
  - Update `users_role_check` constraint to include all 36 existing roles + `CUSTOMER_PORTAL_USER`, `DEALER_ADMIN`, `DEALER_USER` (39 roles).
  - `portal_account_links` (`user_id` UNIQUE per tenant, `customer_id`, `portal_tier` `CUSTOMER/DEALER/ARCHITECT/CONTRACTOR`, `active`) — server-side source of truth for customer data isolation.
  - `dealer_price_tiers` (`customer_id` / tier discount rules, credit limit visibility).
  - `portal_quote_decisions` (`quotation_id`, `customer_id`, `decided_by_user_id`, `decision` `APPROVED/REJECTED/REVISION_REQUESTED`, `comment`, `decided_at`, `version`).
  - Seed `CUSTOMER_PORTAL` in `platform_features` (`default_available = false`).

### M4 (`V55`–`V59`): Domain C (Smart Factory), Domain D-Advanced (B2B CPQ), Domain E (Facade/Fleet/Warranty)
- **`V55__smart_factory_telemetry_ring_and_oee.sql`** (`smartfactory`):
  - `iot_gateway_endpoints` (protocol `OPC_UA/MQTT`, private-network endpoint URI validation, TLS/auth profile, polling/topic config).
  - `machine_telemetry_ring` (**PostgreSQL `PARTITION BY RANGE (recorded_at)`**, daily/hourly partitions, bounded 7-day hot retention purged by scheduled partition drop/truncate, NEVER unbounded): `(id, tenant_id, machine_id, metric_key, metric_value, unit, quality_code, recorded_at)` with `PRIMARY KEY (id, recorded_at)`. *(See ADR-0003)*
  - `machine_telemetry_rollups` (1-minute & shift-level min/max/avg/count aggregates retained long-term).
  - `oee_shift_metrics` (`machine_id`, `shift_date`, `availability_pct`, `performance_pct`, `quality_pct`, `oee_pct`, `good_units`, `scrap_units`).
  - `predictive_maintenance_alerts` (`machine_id`, `anomaly_rule`, `severity`, `predicted_failure_window`, `acknowledged_by`, `status`).
- **`V56__facade_projects_fleet_and_warranty_claims.sql`** (`projects`, `inventory`):
  - `vehicles` (fleet master: registration, max payload kg, max rack slots, dimensions).
  - `delivery_loading_plans` (links `dispatch_note_id`, `vehicle_id`, `packing_batch_ids_json`, load utilization %).
  - `facade_elevation_boms` (elevation grid, wind-load/thermal spec, linked `site_survey_id` + `glass_configuration_id`).
  - `warranty_claims` (extends `project_warranties` with claim lifecycle, passport reference, inspection outcome, replacement order link).
- **`V57__b2b_architect_contractor_cpq.sql`** (`customerportal`, `estimation`, `glass3dstudio`):
  - `b2b_cpq_sessions` (guided architectural/structural glazing configurator state, instant pricing snapshot, 3D config link).
  - `b2b_submittal_packages` (technical datasheet + 3D GLB + structural/thermal PDF bundle).
  - `b2b_project_workspaces` (shared architect/contractor/dealer project workspace).
  - Seed `SMART_FACTORY`, `B2B_CPQ`, `FACADE_FLEET` (`default_available = false`).

### M5 (`V60`–`V64`): Domain F (BI/Energy/Consolidation) & Domain G (Yasrah AI Copilot)
- **`V60__bi_energy_and_consolidation.sql`** (`finance`, `reporting`):
  - `plant_energy_readings_rollup` (`work_center_id`, `bucket_at`, `kwh_consumed`, `area_processed_m2`, `kwh_per_m2`).
  - `job_profitability_snapshots` (`production_order_id`, `project_id`, `quoted_revenue`, `invoiced_revenue`, `actual_cost`, `gross_margin_pct`, `snapshot_at`).
  - `consolidation_groups` & `intercompany_eliminations` (scoped strictly via `CrossCompanyAccessGrantEntity` / platform-authorized groups).
- **`V61__ai_copilot_and_human_approvals.sql`** (`aiintelligence`):
  - `ai_conversation_audits` (`user_id`, `role`, `tool_calls_json`, `prompt_hash`, `response_summary`, `created_at`).
  - `ai_action_proposals` (`proposal_type`, `target_module`, `target_entity_id`, `payload_json`, `status` `PENDING_APPROVAL/APPROVED/REJECTED/EXECUTED/EXPIRED`, `requested_by`, `approved_by`, `approved_at`, `version`).
  - `ai_document_extractions` (`document_attachment_id`, `source_type` `BOQ/DRAWING/INVOICE`, `extracted_json`, `confidence_score`, `reviewed_by`).
  - `demand_forecasts` & `operational_anomalies` (time-horizon forecasts & statistical/rule anomaly detections).
  - Seed `BI_CONSOLIDATION`, `YASRAH_AI_COPILOT` (`default_available = false`).

### M6 (`V65`–`V69`): Domain H (Marketplace, EDI, India GST, SSO/MFA, SaaS Metering, Compliance, Localization)
- **`V65__marketplace_edi_and_gst_compliance.sql`** (`reporting`, `finance`, `security`, `companymanagement`, `subscriptionmanagement`, `auditmanagement`):
  - `integration_connectors` & `edi_transactions` (X12/EDIFACT/JSON connector registry & payload audit).
  - `gst_einvoice_records` & `gst_eway_bills` (IRN, AckNo, QR payload, EWB number, validity, `invoice_id` / `dispatch_note_id` links).
  - `sso_identity_providers` (OIDC/SAML metadata per tenant) & `user_mfa_enrollments` (TOTP/backup codes).
  - `tenant_branding_configs` (white-label theme tokens, logo ref, custom domain).
  - `tenant_usage_meters` (API calls, storage bytes, telemetry rows, active seats) & `compliance_retention_policies` (DSAR/archive/purge rules).
  - `currency_exchange_rates` (multi-currency FX rates & effective dates).
  - Seed `ENTERPRISE_INTEGRATIONS`, `INDIA_GST`, `SAAS_METERING` (`default_available = false`).
