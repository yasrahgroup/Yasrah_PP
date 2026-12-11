# YASRAH GLASS INTELLIGENCE — API Contracts & OpenAPI Registry

**Document Status:** Phase 0 Baseline (Grounded in `contracts/openapi/openapi.json` & backend controllers)  
**OpenAPI Spec Version:** `3.1.0` (`2.0.0`, `291` paths, `296` schemas at Phase 0 baseline)  
**Primary Sources:** `backend/java/src/main/java/com/project/modules/**/web/**`, `contracts/openapi/openapi.json`, `contracts/schemas/error-envelope.schema.json`, `infrastructure/scripts/sync-openapi.ps1`

---

## 1. OpenAPI 3 Sync Workflow & CI Drift Enforcement

Every backend REST API addition or DTO modification MUST follow the automated contract pipeline:

1. **Springdoc Generation**: `OpenApiConfig` (`com.project.modules.platformsettings.config.OpenApiConfig`) configures OpenAPI `3.1.0`, `bearerAuth` (HTTP Bearer JWT), and `ModelResolver(objectMapper)` respecting `spring.jackson.property-naming-strategy: SNAKE_CASE`.
2. **Contract Export (`OpenApiExportTest`)**: `backend/java/src/test/java/com/project/OpenApiExportTest.java` boots `@SpringBootTest` (`test` profile), calls `GET /openapi.json`, asserts key endpoints, and writes identical specs to:
   - `documentation/api/openapi.json`
   - `contracts/openapi/openapi.json`
3. **TypeScript Client Regeneration (`@yasrah/api-client`)**: `packages/api-client/package.json` runs `openapi-typescript ../../contracts/openapi/openapi.json -o src/generated/openapi.ts` and compiles `dist/`.
4. **Canonical Sync Script**: Run from repo root:
   ```powershell
   ./infrastructure/scripts/sync-openapi.ps1
   ```
   (Executes `./mvnw.cmd test -B "-Dtest=OpenApiExportTest"`, copies `documentation/api/openapi.json` to `contracts/openapi/openapi.json`, and runs `pnpm --filter @yasrah/api-client build`.)
5. **CI Drift Gate (`.github/workflows/ci.yml`)**: `monorepo-validation` runs `pnpm run build:packages` followed by `git diff --exit-code packages/api-client/src/generated/openapi.ts`. Any un-regenerated drift fails CI.

### Path Versioning Standard
- All new endpoints MUST live under **`/api/v1/**`** (or `/api/v1/portal/**` for Domain D).
- **Existing Non-`/api/v1` Exceptions (`24` paths)**: `/health`, `/`, and `22` `/api/glass3d/**` endpoints (`Glass3dCategoryController`, `Glass3dConfigurationController`, `Glass3dModelController`, `Glass3dExportController`). Keep `/api/glass3d/**` backward-compatible for existing tests/clients, or expose `/api/v1/glass3d/**` aliases only via non-breaking migration if needed.

---

## 2. Standard Error Envelope & Correlation Contract

**Authoritative Schema (`contracts/schemas/error-envelope.schema.json`)**:
```json
{
  "required": ["detail", "code", "timestamp"],
  "properties": {
    "detail": { "type": "string" },
    "code": { "type": "string" },
    "timestamp": { "type": "string", "format": "date-time" },
    "correlation_id": { "type": "string" },
    "tenant_id": { "type": "string", "format": "uuid" }
  }
}
```

**Observed Implementation Gap (`GlobalExceptionHandler.java` & `SecurityConfig.java`)**:
- `GlobalExceptionHandler` (`com.project.modules.platformsettings.web.GlobalExceptionHandler`) currently emits `detail`, `code`, `message`, `timestamp`, plus optional `field_errors` (422 validation) or `conflict` (409 sync/version conflict), **but does not yet inject `correlation_id` (from `MDC.get("correlationId")`) or `tenant_id` (from `TenantContext.getTenantId()`)** into the JSON body.
- `SecurityConfig` (`authenticationEntryPoint` 401 and `accessDeniedHandler` 403) emits `detail`, `code`, `timestamp` only.
- **M0/M1 Remediation Rule**: Enrich `GlobalExceptionHandler.buildError(...)` (and 409 `handleConflict`) + `SecurityConfig` error writers with `correlation_id` and `tenant_id` (when present) so 100% of error responses satisfy `contracts/schemas/error-envelope.schema.json`.
- **Correlation Header**: `CorrelationIdFilter` (`modules/observability/infrastructure/CorrelationIdFilter.java`) reads/generates `X-Correlation-Id`, binds SLF4J `MDC("correlationId")`, and echoes `X-Correlation-Id` on every HTTP response.

---

## 3. DTO-Only API Mandate & Legacy Remediation Register

**Rule (R2 / SPEC §4.4)**: Controllers MUST accept and return immutable Java `record`/DTO types (never JPA `@Entity` classes). Returning `@Entity` leaks internal DB columns, bypasses projection boundaries, breaks H2/Jackson lazy-loading guarantees, and couples OpenAPI schemas to persistence models.

**Repository Audit — Legacy Controllers Currently Returning JPA `@Entity` Types (`15` controllers)**:

| Module | Controller | Exposed `@Entity` Types | Target Remediation Milestone |
|---|---|---|---|
| `companymanagement` | `CompanyAdminController` | `SecurityAuditLogEntity`, `RbacUserPermissionOverrideEntity`, `DepartmentEntity`, `RbacRoleAssignmentHistoryEntity` | **M1 / M3** (when touched) |
| `crm` | `CrmController` | `CustomerContactEntity`, `CrmLeadEntity`, `CrmOpportunityEntity`, `CrmEnquiryEntity`, `CrmFollowUpEntity`, `CrmCommunicationEntity`, `CrmDocumentEntity` | **M1** (Opp→Order & CRM DTOs) |
| `estimation` | `BoqController` | `BoqRecordEntity` | **M1 / M4** (Facade/CPQ BOQ DTOs) |
| `estimation` | `EstimationController` | `TaxConfigurationEntity`, `EstimationRecordEntity` | **M1** (Cost Intelligence & Configurator) |
| `finance` | `FinanceController` | `FinanceSettingsEntity`, `PaymentEntity`, `ApPaymentEntity`, `ExpenseEntity`, `VatReturnEntity`, `ChartOfAccountEntity`, `BankAccountEntity`, `BankStatementLineEntity`, `CreditDebitNoteEntity` | **M1 / M5 / M6** |
| `glassengineering` | `EngineeringDesignRevisionController` | `EngineeringDesignRevisionEntity` | **M1** (Glass Config Engine) |
| `inventory` | `InventoryExtensionController` | `WarehouseRackEntity` | **M1 / M4** |
| `platformadmin` | `PlatformAdminController` | `SecurityAuditLogEntity`, `CrossCompanyAccessGrantEntity`, `RbacUserPermissionOverrideEntity`, `RbacRoleAssignmentHistoryEntity` | **M5 / M6** |
| `production` | `ProductionPlanningController` | `MachineEntity`, `ProductionScheduleEntity`, `ShopFloorTerminalEntity` | **M1** (explicit SPEC requirement) |
| `projects` | `AfterSalesAndProject360Controller` | `ProjectLifecycleReferenceEntity`, `ProjectWarrantyEntity`, `AfterSalesServiceTicketEntity` | **M3 / M4** (Portal & Warranty) |
| `projects` | `InstallationController` | `InstallationTeamEntity`, `InstallationTaskEntity`, `ProjectSnagEntity`, `InstallationTeamMemberEntity`, `ProjectSnagPhotoEntity`, `HandoverChecklistEntity`, `HandoverChecklistItemEntity`, `SiteMaterialConsumptionEntity` | **M4** (Facade/Survey/Install) |
| `qualitymanagement` | `QcExtensionController` | `QcInspectionTemplateEntity`, `QcDefectCategoryEntity` | **M1** (explicit SPEC requirement) |
| `reporting` | `IntegrationOutboxController` | `IntegrationOutboxEventEntity` | **M1** (Outbox Dispatcher) |
| `sales` | `SalesController` | `SalesEnquiryEntity`, `QuotationEntity`, `SalesOrderEntity` | **M1 / M3** (Opp→Order & Portal) |
| `sitesurvey` | `SiteSurveyController` | `SiteSurveyEntity`, `SiteSurveyOpeningEntity`, `SiteSurveyAttachmentEntity` | **M4** (2D/3D Survey) |

*(Note: `AuthorizationController`, `FeatureController`, `HealthController`, `Glass3d*Controller`, `ProductController`, `OrderController`, `ProcurementController`, `RawMaterialController`, `PackingController`, `DispatchController`, `JobCardController`, `ScanController`, `WorkflowController`, `OperationsManagementController`, `QcController`, `DashboardController`, `ReportController`, `RecordController`, `NotificationController`, `SyncController`, `IntegrationController`, `CustomerController`, `WorkCenterController`, `AuthController`, `CompanyController`, `SubscriptionController`, `ProjectController` already use DTOs/Views/Maps.)*

**Strict Rule for M1–M6**: Every new controller and every remediated endpoint MUST use Java `record` DTOs with `@Valid` Jakarta validation, `SNAKE_CASE` JSON fields, and explicit OpenAPI `@Operation`/`@Schema` metadata where helpful. Furthermore, `apps/web/src/shared/api/endpoints.ts` MUST progressively replace `any` generics (lines 680–885) with generated `@yasrah/api-client` types.

---

## 4. Versioned `/api/v1/**` Contract Registry (Milestones M1–M6)

All endpoints below enforce JWT authentication (unless explicitly public token-scoped), `TenantContext` isolation (ignoring any client-supplied `tenant_id` for company/portal users), `@PreAuthorize("@authz.allow(...)")`, and `FeatureAndBoundaryInterceptor` / `FeatureAccessService` gating.

### Milestone M1 — Domain B & Domain A Extensions

| Module / Prefix | Method & Path | Purpose | Required Permission / Feature Key |
|---|---|---|---|
| `glassengineering` `/api/v1/glass-configurations` | `POST /`, `GET /`, `GET /{id}`, `PUT /{id}`, `POST /{id}/validate`, `POST /{id}/generate-bom-routing`, `POST /{id}/approve` | Parametric glass build-up (lites, coatings, spacer, gas, edge/hole/cutouts), rule validation, BOM & dynamic routing generation | `GLASS_ENGINEERING.MANAGE` / `GLASS_CONFIGURATOR` |
| `glassengineering` `/api/v1/cutting-optimizations` | `POST /runs`, `GET /runs`, `GET /runs/{id}`, `POST /runs/{id}/match-remnants`, `GET /runs/{id}/export?format=DXF\|CSV\|OPTIMA` | Multi-order server-side nesting via `CuttingOptimizationEngine` SPI, remnant matching, CNC machine export | `GLASS_ENGINEERING.MANAGE` / `CUTTING_OPTIMIZATION_AI` |
| `inventory` `/api/v1/inventory/remnants` | `GET /`, `POST /`, `POST /{id}/reserve`, `POST /{id}/consume` | Offcut/remnant sheet tracking linked to cutting runs & `@Version` stock control | `INVENTORY.READ` / `INVENTORY.WRITE` / `CUTTING_OPTIMIZATION_AI` |
| `production` `/api/v1/planning` | `GET\|POST /shift-calendars`, `GET\|POST /furnace-profiles`, `POST /finite-schedule`, `GET /bottlenecks`, `POST /reschedule` (plus DTO-refactored `/machines`, `/schedules`, `/terminals`) | Finite-capacity scheduling, thermal/furnace batching, skill-certified assignment, bottleneck alerts, dynamic rescheduling | `PRODUCTION.ORDER.VIEW` / `PRODUCTION.ORDER.CREATE` / `ADVANCED_PLANNING` |
| `production` `/api/v1/passports` | `GET /{passportNo}`, `GET /qr/{qrToken}`, `POST /job-cards/{jobCardId}/generate`, `GET /{id}/timeline` | End-to-end per-lite Digital Glass Passport & role-scoped QR traceability lookup | `PRODUCTION.EXECUTE` (or scoped `CUSTOMER_PORTAL`) / `DIGITAL_PASSPORT` |
| `qualitymanagement` `/api/v1/qc/ncrs` | `GET /`, `POST /`, `PATCH /{id}/disposition`, `POST /{id}/close` | Non-Conformance Reports (NCR), formal release gates, automatic scrap movement event | `QUALITY.INSPECT` / `QUALITY_INTELLIGENCE` |
| `qualitymanagement` `/api/v1/qc/analytics` | `GET /pareto`, `GET /spc`, `GET /release-readiness/{jobCardId}` | Defect Pareto, SPC control metrics, formal QC release sign-off | `QUALITY.INSPECT` / `QUALITY_INTELLIGENCE` |
| `finance` `/api/v1/finance/manufacturing-costs` | `GET /orders/{orderId}`, `POST /orders/{orderId}/recalculate`, `GET /variance` | Planned-vs-actual material, furnace, labor, rework, and scrap cost variance | `FINANCE.READ` / `COST_INTELLIGENCE` |
| `crm` & `sales` | `POST /api/v1/crm/opportunities/{id}/convert-to-sales-order`, `POST /api/v1/sales/sales-orders/{id}/recalculate-impact` | Opportunity→SalesOrder conversion & amendment impact propagation | `CRM.MANAGE`, `SALES.WRITE` |
| `companymanagement` / `platformsettings` | `GET\|POST /api/v1/approvals/workflows`, `GET /api/v1/approvals/pending`, `POST /api/v1/approvals/{requestId}/decision`, `POST\|GET /api/v1/documents/**` | Unified multi-step approval workflow & centralized `DocumentStoragePort` attachments | Authenticated + entity permission |

### Milestone M3 — Domain D: Customer & Dealer Portal

| Module / Prefix | Method & Path | Purpose | Required Permission / Feature Key |
|---|---|---|---|
| `customerportal` `/api/v1/portal` | `GET /summary`, `GET /quotations`, `POST /quotations/{id}/decision`, `GET /orders`, `GET /orders/{id}/passport`, `GET /invoices`, `GET\|POST /tickets`, `GET /dealer/pricing-tiers` | Server-derived `customerId` from `PortalAccountLinkRepository` (never trusts client `customer_id`/`tenant_id`); quote approve/reject, order/passport tracking, invoices, tickets | `CUSTOMER_PORTAL.*` / `CUSTOMER_PORTAL` |
| `platformadmin` / `companymanagement` | `POST\|GET\|DELETE /api/v1/company/portal-links` | Bind `user_id` ↔ `customer_id` + `portal_tier` (`CUSTOMER`, `DEALER`, `ARCHITECT`, `CONTRACTOR`) | `COMPANY.ADMIN` / `CUSTOMER_PORTAL` |

### Milestone M4 — Domain C (Smart Factory), Domain D-Advanced (B2B CPQ), Domain E (Facade / Fleet / Warranty)

| Module / Prefix | Method & Path | Purpose | Required Permission / Feature Key |
|---|---|---|---|
| `smartfactory` `/api/v1/smart-factory` | `GET\|POST /gateways`, `POST /telemetry/ingest`, `GET /machines/{id}/telemetry-summary`, `GET /oee`, `GET /maintenance-alerts`, `POST /maintenance-alerts/{id}/acknowledge` | Private OPC UA/MQTT gateway registry, bounded ring-buffer telemetry ingestion, OEE metrics, predictive maintenance alerts | `SMART_FACTORY.*` / `SMART_FACTORY` |
| `customerportal` `/api/v1/portal/cpq` | `POST /sessions`, `PUT /sessions/{id}/configure`, `POST /sessions/{id}/price-and-bom`, `POST /sessions/{id}/submittal`, `POST /sessions/{id}/convert-to-quote` | Guided B2B Architect/Contractor CPQ, 3D GLB preview, instant BOM/price, submittal PDF | `B2B_CPQ.*` / `B2B_CPQ` |
| `projects` & `inventory` | `GET\|POST /api/v1/projects/{id}/facade-boms`, `GET\|POST /api/v1/fleet/vehicles`, `POST /api/v1/dispatch-notes/optimize-loading`, `GET\|POST /api/v1/warranties/claims` | Facade elevation BOMs linked to survey openings, vehicle fleet master, stillage loading plans, warranty claims | `PROJECTS.MANAGE`, `INVENTORY.WRITE` / `FACADE_FLEET` |

### Milestone M5 — Domain F (BI / Energy / Consolidation) & Domain G (Yasrah AI Copilot)

| Module / Prefix | Method & Path | Purpose | Required Permission / Feature Key |
|---|---|---|---|
| `finance` & `reporting` | `GET /api/v1/reporting/job-profitability`, `GET /api/v1/reporting/energy-intensity`, `GET\|POST /api/v1/finance/consolidation/groups`, `GET /api/v1/finance/consolidation/groups/{id}/statements` | Job profitability P&L snapshots, kWh/m² energy analytics, multi-company elimination/consolidation (gated on `CrossCompanyAccessGrantEntity`) | `BI_ANALYTICS.*` / `BI_CONSOLIDATION` |
| `aiintelligence` `/api/v1/ai` | `POST /copilot/query`, `POST /documents/extract`, `GET /forecasts/demand`, `GET /anomalies`, `GET /proposals`, `POST /proposals/{id}/approve`, `POST /proposals/{id}/reject` | RBAC-scoped AI tool queries (zero raw SQL), PDF/OCR extraction review, forecasting, anomaly alerts, mandatory human approval gate | `AI_COPILOT.*` / `YASRAH_AI_COPILOT` |

### Milestone M6 — Domain H (Marketplace, EDI, India GST, SSO/MFA, SaaS Metering, CAD/BIM)

| Module / Prefix | Method & Path | Purpose | Required Permission / Feature Key |
|---|---|---|---|
| `reporting` `/api/v1/integrations` | `GET\|POST /connectors`, `POST /connectors/{id}/test`, `GET\|POST /edi/transactions` | Integration marketplace connectors & EDI (850/810/856) exchange | `ENTERPRISE_INTEGRATIONS.*` / `ENTERPRISE_INTEGRATIONS` |
| `finance` `/api/v1/finance/gst` | `POST /invoices/{id}/irn`, `POST /invoices/{id}/eway-bill`, `GET /gst-records`, `GET\|POST /fx-rates` | India GST e-Invoice IRP & NIC e-Way Bill gateway adapters, multi-currency FX | `FINANCE.WRITE` / `INDIA_GST` |
| `glassengineering` `/api/v1/glass-configurations/{id}/cad-bim` | `GET /dxf`, `GET /ifc`, `POST /import-dxf` | CAD/CAM/BIM DXF & IFC import/export adapters | `GLASS_ENGINEERING.MANAGE` / `ENTERPRISE_INTEGRATIONS` |
| `security` & `companymanagement` | `GET\|POST /api/v1/auth/sso/{provider}`, `POST /api/v1/auth/mfa/{enroll,verify}`, `GET\|PUT /api/v1/company/branding` | OIDC/SAML SSO, TOTP MFA, white-label tenant theme/branding | Authenticated / `COMPANY.ADMIN` |
| `subscriptionmanagement` & `auditmanagement` | `GET /api/v1/platform/metering`, `GET\|PUT /api/v1/company/compliance/retention-policies`, `POST /api/v1/company/compliance/dsar-export` | SaaS tenant quotas/usage metering, retention/purge policies, DSAR audit export | `PLATFORM.*`, `AUDIT.VIEW` / `SAAS_METERING` |
