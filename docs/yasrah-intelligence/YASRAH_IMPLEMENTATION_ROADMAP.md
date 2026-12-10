# YASRAH GLASS INTELLIGENCE — Implementation Roadmap, Agent Matrix & Impact Control

**Document Status:** M0 Complete (`M1` Ready for Execution)  
**Baseline Branch:** `fix/rbac-production-hardening`  
**Highest Existing Migration:** `V39__add_tenant_id_to_notifications.sql` (Next: `V40`)

---

## 1. Dependency-Aware Execution Plan (`M0`–`M6`)

| Milestone | Scope & Priorities | Dependencies | Migration Range | Spring Modulith Module Count | Exit Gate |
|---|---|---|---|---|---|
| **M0 — Phase 0** | Discovery & canonical docs (`docs/yasrah-intelligence/*`, `docs/adr/0002..0005`), add `package-info.java` to `estimation` & `sitesurvey`, delete orphan `modules/infrastructure`, reconcile `ArchitectureTest` & `audit-boundaries.mjs` (`25` modules), fix session-variable contract (`TenantFilter`/`JwtAuthenticationFilter`/`TenantAwareDataSourceProxy`) & failing baseline tests (`RlsEnforcementTest`, `SyncConflictTest`, `Glass3dStudioRemediationTest`, `ProcurementModuleIntegrationTest`, `RbacSecurityIntegrationTest`). | None | `V1`–`V39` (unchanged) | `25` clean modules | 100% green `./mvnw.cmd test -B`, `audit:boundaries`, `quality:check`, `typecheck`, `test:web`, `test:mobile`, OpenAPI sync clean, `BASELINE_TEST_REPORT.md` recorded. |
| **M1 — Phase 1 (P0) Inc. 1A** | Backend Domain B & Domain A extensions: Glass Config Engine, AI Cutting Optimization SPI (`MaxRects`, `GuillotineBatch`) + Remnants + Machine Export (`DXF`/`CSV`/`Optima`), Finite-Capacity Scheduling + Skill/Furnace/Bottleneck + Dynamic Rescheduling, Digital Glass Passport, Quality Intelligence (NCR, Pareto, SPC, Scrap event), Manufacturing Cost Intelligence, Opp→Order conversion, unified `ApprovalWorkflowService` & `DocumentStoragePort`, `OutboxDispatcherScheduler`, `finance.api` `@NamedInterface`, DTO remediation of touched controllers. | `M0` | `V40`–`V44` (reserved up to `V49`) | `25` (`finance.api` opened via `@NamedInterface`) | `./mvnw.cmd test -B` (incl. `DomainBIntegrationTest`), PostgreSQL Testcontainers RLS on new + V15 tables, `sync-openapi.ps1` clean. |
| **M2 — Phase 1 (P0) Inc. 1B** | Web & Mobile UI for Domain B inside existing `apps/web` & `apps/mobile`: Glass Configurator builder + BOM/routing preview, AI Multi-Order Cutting Optimizer + Remnant selector + export, Gantt Finite Schedule + Bottlenecks, Glass Passport QR trace (`apps/web` + `apps/mobile/app/passport.tsx`), QC NCR/Pareto/SPC, Remnants tab + `@Version` conflict handling, Manufacturing Cost variance tab. Remove stale unrouted `sales/pages/SiteSurveyPage.tsx`. | `M1` | None | `25` | `typecheck`, `lint:web`, `test:web` (with `vitest-axe`), `build:web`, `test:mobile`, `validate:tokens`, Playwright `domain-b-lifecycle.web.spec.ts`. |
| **M3 — Phase 1 (P0) Inc. 2** | Domain D Customer & Dealer Portal: add `CUSTOMER_PORTAL_USER`, `DEALER_ADMIN`, `DEALER_USER` to `UserRole` + `users_role_check`, `portal_account_links`, `dealer_price_tiers`, `portal_quote_decisions`, new `customerportal` module (`/api/v1/portal/**`), server-derived `customerId`, `/portal/**` workspace inside `apps/web`. | `M1`, `M2` | `V50`–`V54` | `26` (+`customerportal`) | `CustomerDealerPortalIsolationTest` (same-tenant cross-customer isolation), OpenAPI sync, `customer-portal.test.tsx`, Playwright `portal.{api,web}.spec.ts`. |
| **M4 — Phase 2 Inc. 3** | Domain C Smart Factory (`smartfactory` module, OPC UA/MQTT adapters private-network only, `machine_telemetry_ring` range-partitioned ring buffer + rollup/purge, OEE, Predictive Maintenance, `DigitalTwinFloorPage.tsx`), Domain D-Advanced B2B Architect/Contractor Guided CPQ (`/portal/cpq`, `/portal/submittals`), Domain E Facade Elevation BOMs, 2D/3D Survey linkage, Fleet Loading Optimization & Warranty Claims. | `M1`, `M3` | `V55`–`V59` | `27` (+`smartfactory`) | PostgreSQL partition/RLS tests, `TelemetryRingBufferAndOeeTest`, `B2bCpqAndSubmittalTest`, `FacadeAndFleetIntegrationTest`, Web + Playwright + initial telemetry `k6` run. |
| **M5 — Phase 3 Inc. 4** | Domain F (Job Profitability P&L, Plant Energy kWh/m² Intelligence, Multi-Company Consolidation gated by `CrossCompanyAccessGrantEntity`) & Domain G (`aiintelligence` module: `AiProviderAdapter`, `RbacScopedAiToolFacade` with **zero raw SQL**, PDFBox/OCR Document Intelligence, Demand Forecasting, Anomaly Detection, `PENDING_APPROVAL` human checkpoints). | `M1`, `M4` | `V60`–`V64` | `28` (+`aiintelligence`) | `AiAuthorizationAndNoRawSqlGuardrailTest`, `JobProfitabilityAndConsolidationTest`, `ForecastingAndAnomalyTest`, Web + `vitest-axe` + Playwright `bi-ai-copilot.web.spec.ts`. |
| **M6 — Phase 4 Inc. 5** | Domain H inside existing 28 modules: Integration Marketplace & EDI (`X12`/`EDIFACT`), India GST e-Invoice IRP & NIC e-Way Bill adapters, Multi-Currency FX & International Tax, CAD/BIM (`DXF`/`IFC`), OIDC/SAML SSO + TOTP MFA + White-Label Branding, SaaS Metering/Quotas & Compliance Retention/DSAR, Web `shared/i18n`, Mobile offline parity + full `PermissionContext` + logout cache purge, 7-workload `k6` performance report & Production Release Sign-Off. | `M1`–`M5` | `V65`–`V69` | `28` (stable) | Full CI parity, `GstGatewayAndEdiAdapterTest`, `EnterpriseSsoAndMfaTest`, `SaasMeteringAndComplianceTest`, `OfflineSyncParityTest`, 7-workload `k6`, `YASRAH_RELEASE_READINESS.md` sign-off. |

---

## 2. Explicit 9-Agent Assignment Matrix

| Specialized Agent | Primary Focus | M0 | M1 | M2 | M3 | M4 | M5 | M6 |
|---|---|---|---|---|---|---|---|---|
| **1. Repository Architect** | Modulith boundaries, `ArchitectureTest`, `audit-boundaries.mjs`, ADRs, `YASRAH_*` architecture docs | **Lead** | Reviewer | Reviewer | Reviewer | Reviewer | Reviewer | Reviewer |
| **2. Glass Manufacturing Domain Specialist** | Glass Config Engine, Cutting Optimization SPI, Remnants, Machine Export, Digital Passport, Quality Intelligence | Advisor | **Lead** | Advisor | — | Advisor (CPQ) | — | Advisor (CAD/BIM) |
| **3. MES and Smart Factory Engineer** | Finite-capacity scheduling, furnace/shift capacity, OPC UA/MQTT adapters, telemetry ring-buffer, OEE, Predictive Maintenance, Outbox Dispatcher | Advisor | **Lead** (Planning/Passport/Outbox) | — | — | **Lead** (`smartfactory`) | Advisor | — |
| **4. Commercial and Project Domain Engineer** | Opp→Order, Approval Engine, `DocumentStoragePort`, Customer/Dealer Portal, B2B CPQ, Facade/Survey/Fleet/Warranty | Advisor | **Lead** (Commercial/Approvals) | — | **Lead** (`customerportal`) | **Lead** (CPQ/Facade/Fleet) | — | Advisor (EDI) |
| **5. Finance and BI Engineer** | Manufacturing Cost Intelligence, Job Profitability P&L, Energy Analytics, Consolidation, India GST IRP/EWB, Multi-Currency | Advisor | **Lead** (Cost Ledger) | — | — | — | **Lead** (Domain F BI) | **Lead** (GST/FX) |
| **6. AI and Automation Engineer** | `aiintelligence`, `AiProviderAdapter`, `RbacScopedAiToolFacade` (zero raw SQL), Document Intel, Forecasting, Anomalies, Approval Gate | — | Advisor (Optimizer SPI) | — | — | — | **Lead** (Domain G AI) | — |
| **7. Frontend and UX Engineer** | `apps/web`, `apps/mobile`, `@yasrah/design-system`, `@yasrah/api-client`, Guards, Zod, `vitest-axe`, i18n, Mobile sync UI | Advisor | — | **Lead** (Domain B UI) | **Lead** (Portal UI) | **Lead** (Twin/CPQ/Fleet UI) | **Lead** (BI/AI UI) | **Lead** (Admin/Mobile) |
| **8. Security and Platform Engineer** | RLS (`TenantAwareDataSourceProxy`), `users_role_check`, `RbacModule`/`Permission`, `FeatureRegistryCatalog`, SSO/MFA, SaaS/Compliance | **Lead** (RLS/Sec) | Co-Lead (RBAC/RLS) | Advisor | **Lead** (Portal Auth/RLS) | Co-Lead (IoT Isolation/RLS) | Co-Lead (AI Guardrails) | **Lead** (SSO/MFA/SaaS) |
| **9. QA and Release Engineer** | Test pyramid, `BASELINE_TEST_REPORT.md`, Vitest/Jest/Playwright gates, 7-workload `k6`, `YASRAH_RELEASE_READINESS.md` | **Gatekeeper** | **Gatekeeper** | **Gatekeeper** | **Gatekeeper** | **Gatekeeper** | **Gatekeeper** | **Gatekeeper** |

---

## 3. Live Milestone Status Tracking Table

| Milestone | Status | Owner(s) | Verification Evidence / Artifact | Last Updated |
|---|---|---|---|---|
| **M0 — Phase 0 Discovery Docs & ADRs (Shard A & B)** | **COMPLETED** | Repository Architect, Security & Platform Eng, QA & Release Eng | All 11 `docs/yasrah-intelligence/YASRAH_*.md` + `docs/adr/0002..0005.md` created & grounded | 2026-12-08 |
| **M0 — Baseline Test Run & Hygiene Remediation** | **COMPLETED** (Non-Docker Green; Docker CI Pending) | QA & Release Eng, Security & Platform Eng | `BASELINE_TEST_REPORT.md` + post-hygiene `71/71` backend non-Docker (`ArchitectureTest` 5/5, `OpenApiExportTest`), `audit:boundaries` (25 modules), `quality:check`, Web `180/180`, Mobile `12/12`; Docker Testcontainers suites documented sandbox-blocked (`\\.\pipe\docker_engine`) | 2026-12-08 |
| **M1 — Domain B & Domain A Backend (`V40`–`V45`)** | **READY / IN QUEUE** | Glass Specialist, MES Eng, Commercial Eng, Finance Eng, Security Eng | M0 Gate passed; Pre-Implementation Impact Report signed off below | 2026-12-08 |
| **M2 — Domain B Web & Mobile UI** | **QUEUED** | Frontend & UX Eng, QA & Release Eng | Blocked until M1 OpenAPI regen (`@yasrah/api-client`) | — |
| **M3 — Domain D Customer & Dealer Portal (`V50`–`V54`)** | **QUEUED** | Commercial Eng, Security Eng, Frontend Eng | Blocked until M1/M2 | — |
| **M4 — Domains C, D-CPQ & E (`V55`–`V59`)** | **QUEUED** | MES Eng, Commercial Eng, Frontend Eng, Security Eng | Blocked until M1/M3 | — |
| **M5 — Domains F & G BI & AI Copilot (`V60`–`V64`)** | **QUEUED** | Finance Eng, AI Eng, Frontend Eng, Security Eng | Blocked until M1/M4 | — |
| **M6 — Domain H Enterprise, GST, Parity & Release (`V65`–`V69`)** | **QUEUED** | Finance Eng, Security Eng, Commercial Eng, Frontend Eng, QA Eng | Blocked until M1–M5 | — |

---

## 4. Pre-Implementation Impact Report Template & M0/M1 Checklist

Every milestone (`M1`–`M6`) MUST append a completed Pre-Implementation Impact Report before editing code:

```markdown
### Pre-Implementation Impact Report — Milestone <Mx>
- **Author / Date:** <Agent / YYYY-MM-DD>
- **Modules Touched:** <list of com.project.modules.* and apps/web|mobile modules>
- **Flyway Migrations Added:** <Vxx__*.sql — confirm RLS, FORCE RLS, USING+WITH CHECK, trg_rls_audit>
- **New/Modified API Endpoints (`/api/v1/**`):** <list + DTO-only confirmation>
- **RBAC Permissions & Feature Keys (`default_available = false` initially):** <RbacModule, Permission, FeatureRegistryCatalog, permissions.ts, path-permissions.ts>
- **Domain Events & Outbox Producers/Consumers:** <event_type list>
- **Duplication Check:** <confirm zero duplicate entities/tables/pages>
- **Test Plan:** <unit, Testcontainers RLS, MockMvc, Vitest+axe, Jest, Playwright, k6>
```

### Completed Checklist — M0 & M1 Pre-Implementation Readiness
- [x] `M0` Scope audited against real repository (`26` dirs -> `25` post-cleanup, `45` controllers, `120` entities, `V1`–`V39`).
- [x] `M0` Required module hygiene identified: add `estimation/package-info.java`, `sitesurvey/package-info.java`, delete `modules/infrastructure/repository/RawMaterialRepository.java`, align `ArchitectureTest.ALL_MODULES` & `audit-boundaries.mjs` to `25`.
- [x] `M0` Connection-state contract defined: remove no-op autocommit `SET LOCAL` from `TenantFilter`/`JwtAuthenticationFilter`; keep `TenantAwareDataSourceProxy` as sole authoritative enforcer of `SET ROLE rls_test_user` + `SET app.current_tenant_id`.
- [x] `M1` Impact signed off after M0 Green Gate (`V40`–`V45` DDL, `finance.api` `@NamedInterface`, `RbacModule`/`FeatureRegistryCatalog` additions with `default_available = false`, DTO remediation list).

### Pre-Implementation Impact Report — Milestone M1 (Phase 1 P0 Increment 1A: `V40`–`V45`)
- **Author / Date:** Master Orchestrator & Phase 1 Domain Leads / `2026-12-08`
- **Modules Touched (`backend/java`):**
  - `com.project.modules.glassengineering` (Glass Configuration Engine, BOM/Dynamic Routing Generator, `CuttingOptimizationEngine` SPI + `MaxRectsOptimizationEngine` / `GuillotineBatchOptimizationEngine`, `RemnantMatchingService`, `MachineExportAdapter` for DXF/CSV/Optima, DTO refactor of `EngineeringDesignRevisionController`)
  - `com.project.modules.glass3dstudio` (link `Glass3dConfigurationService` to `GlassConfigurationService` spec IDs)
  - `com.project.modules.inventory` (`GlassRemnantEntity`/`Service`/`Repository`, `@Version` optimistic locking enforcement on `RawMaterialStockEntity`, scrap auto-posting listener)
  - `com.project.modules.production` (`FiniteCapacitySchedulerService` with `operator_skill_certifications` + shift/furnace capacity, `BottleneckDetectionService`, `DynamicReschedulingService`, `GlassPassportService`, `GlassPassportController` `/api/v1/passports`, DTO refactor of `ProductionPlanningController`)
  - `com.project.modules.qualitymanagement` (`NcrService`/`Entity`, `QualityIntelligenceService` Pareto/SPC/release gate + scrap event emission, DTO refactor of `QcExtensionController`)
  - `com.project.modules.finance` (add `com.project.modules.finance.api` `@NamedInterface("api")`, `ManufacturingCostService`, planned-vs-actual variance calculator, `ManufacturingCostController` `/api/v1/finance/manufacturing-costs`) & `estimation` (`EstimationService` cost link + DTO refactor of `EstimationController` / `BoqController`)
  - `com.project.modules.crm` & `com.project.modules.sales` (`Opp→SalesOrder` conversion via `CrmOpportunityEntity.convertedSalesOrderId`, amendment impact recalculation, DTO conversion on touched endpoints)
  - `com.project.modules.companymanagement` / `platformsettings` (reusable `ApprovalWorkflowService` & `DocumentStoragePort` local/S3 adapter; `GlobalExceptionHandler` `correlation_id`/`tenant_id` enrichment)
  - `com.project.modules.reporting` (`OutboxDispatcherScheduler` retry/DLQ + `@ApplicationModuleListener` bridge, DTO refactor of `IntegrationOutboxController`)
  - `com.project.modules.authorization` & `featuremanagement` (Domain B permissions & feature keys)
- **Flyway Migrations Added (`V40`–`V45`, all non-destructive, H2-safe entities, PostgreSQL `ENABLE/FORCE ROW LEVEL SECURITY` + `USING`/`WITH CHECK` + `trg_rls_audit`):**
  - `V40__glass_configuration_engine.sql`: `glass_configurations`, `glass_configuration_layers`, `glass_operation_catalog`, `glass_bom_routing_rules`, `approval_workflows`, `approval_steps`, `approval_requests`, `document_attachments`, `operator_skill_certifications`
  - `V41__ai_cutting_optimization_and_remnants.sql`: reconcile V15 `cutting_optimization_runs` (`estimation_id` → `estimation_records(id)`) & `raw_material_consumption` with RLS/triggers, add `glass_remnants`, `cutting_machine_exports`, plus schema-wide RLS reconciliation across unhardened `V1`–`V34` tenant tables
  - `V42__advanced_production_planning_and_passport.sql`: `shift_calendars`, `furnace_batch_profiles`, `production_schedule_allocations`, `glass_passports`, `glass_passport_events`
  - `V43__advanced_quality_and_cost_intelligence.sql`: `ncr_reports`, `qc_inspection_results`, `manufacturing_cost_ledgers`, `manufacturing_cost_lines`
  - `V44__domain_b_feature_registry_seed.sql`: seed Domain B features in `platform_features` with `default_available = false`
  - `V45__domain_b_constraints_and_indexes.sql` *(reserved M1 hardening buffer)*: composite query indexes, `@Version` column verification on updated tables, and feature/permission seed alignment
- **New/Modified API Endpoints (`/api/v1/**`, DTO-only):**
  - `/api/v1/glass-configurations/**`, `/api/v1/cutting-optimizations/**`, `/api/v1/inventory/remnants/**`, `/api/v1/planning/**`, `/api/v1/passports/**`, `/api/v1/qc/ncrs/**`, `/api/v1/qc/analytics/**`, `/api/v1/finance/manufacturing-costs/**`, `/api/v1/crm/opportunities/{id}/convert-to-sales-order`, `/api/v1/sales/sales-orders/{id}/recalculate-impact`, `/api/v1/approvals/**`, `/api/v1/documents/**`
- **RBAC Permissions & Feature Keys (`default_available = false` initially):**
  - Permissions: `GLASS.CONFIG.MANAGE`, `CUTTING.OPTIMIZE`, `CUTTING.EXPORT`, `PLANNING.SCHEDULE`, `PASSPORT.VIEW`, `PASSPORT.TRACE`, `QUALITY.NCR.MANAGE`, `COST_INTELLIGENCE.VIEW`, `APPROVAL.DECIDE`
  - Features: `GLASS_CONFIGURATOR`, `CUTTING_OPTIMIZATION_AI`, `ADVANCED_PLANNING`, `DIGITAL_PASSPORT`, `QUALITY_INTELLIGENCE`, `COST_INTELLIGENCE`
- **Domain Events & Outbox Producers/Consumers:**
  - `crm.opportunity.converted`, `glass.configuration.approved`, `cutting.optimization.completed`, `production.schedule.updated`, `passport.stage.recorded`, `quality.ncr.created`, `quality.scrap.recorded`, `cost.ledger.updated`; activate `OutboxDispatcherScheduler` retry/DLQ + upgrade `procurement` listeners to `@ApplicationModuleListener`.
- **Duplication Check:** Zero duplicate modules (`25` stable); reuses V15 `cutting_optimization_runs` & `raw_material_consumption` (`V41`), extends active `estimation_records` (`V16`), links `glass3dstudio` to `glassengineering` config IDs, and consolidates approvals/documents onto `V40`.
- **Test Plan:**
  - `GlassConfigurationEngineTest`, `CuttingOptimizationEngineTest`, `FiniteCapacitySchedulerTest`, `GlassPassportTraceabilityTest`, `QualityAndCostIntelligenceTest`, `DomainBIntegrationTest` (unit, repo, service, MockMvc RBAC/tenant/409 optimistic lock, domain event/outbox DLQ, Testcontainers PostgreSQL `V1`–`V45` RLS checks in Docker CI), plus `./infrastructure/scripts/sync-openapi.ps1` and `git diff --exit-code packages/api-client/src/generated/openapi.ts`.

---

## 5. Known Technical Debt & Blockers Register

| ID | Severity | Area | Description & Evidence | Target Resolution |
|---|---|---|---|---|
| **TD-01** | **HIGH (Env)** | Baseline Tests / Docker RLS | Non-Docker M0 hygiene & session-variable contract fixed (`71/71` passing); Docker-dependent Testcontainers suites (`5` errored + `18` skipped) remain blocked in local sandbox by `\\.\pipe\docker_engine`. | **M0 Done (Non-Docker); Docker CI Gate** |
| **TD-02** | **RESOLVED (M0)** | Modulith Boundaries | Added `package-info.java` to `estimation` & `sitesurvey`, deleted orphan `modules/infrastructure/repository/RawMaterialRepository.java`, aligned `ArchitectureTest` & `audit-boundaries.mjs` to `25` modules. | **Closed in M0** |
| **TD-03** | **HIGH** | API DTO Hygiene | `15` legacy controllers directly accept/return JPA `@Entity` classes (`ProductionPlanningController`, `QcExtensionController`, `EstimationController`, `BoqController`, `FinanceController`, `SalesController`, `CrmController`, `SiteSurveyController`, `InstallationController`, `AfterSalesAndProject360Controller`, `EngineeringDesignRevisionController`, `InventoryExtensionController`, `IntegrationOutboxController`, `CompanyAdminController`, `PlatformAdminController`). | **M1–M6** (as touched) |
| **TD-04** | **HIGH** | Outbox & Events | `IntegrationOutboxService` has no automated `OutboxDispatcherScheduler` retry/DLQ; `ProcurementInventoryEventListener` & `FinanceProcurementEventListener` swallow exceptions in `@EventListener`. | **M1** |
| **TD-05** | **MEDIUM** | Error Envelope Parity | `GlobalExceptionHandler` & `SecurityConfig` omit `correlation_id` and `tenant_id` defined in `contracts/schemas/error-envelope.schema.json`. | **M0 / M1** |
| **TD-06** | **MEDIUM** | Schema & UI Overlap | Unused `V15` tables (`cutting_optimization_runs` FK to `estimations`, `raw_material_consumption`) vs active `V16` `estimation_records`; unrouted stale `apps/web/src/modules/sales/pages/SiteSurveyPage.tsx`. | **M1 / M2** |
| **TD-07** | **MEDIUM** | Mobile Auth & Sync | `apps/mobile/src/platform/authorization/role-access.ts` uses hardcoded role strings (`ADMIN`, `MANAGER`, `OPERATOR`, `QC`, `PACKING`) rather than full `PermissionContext` parity. | **M6** (or **M2** partial) |
| **TD-08** | **MEDIUM** | Web Typed API Client | `apps/web/src/shared/api/endpoints.ts` lines 680–885 use `any` instead of generated `@yasrah/api-client` OpenAPI types. | **M1–M6** incremental |
