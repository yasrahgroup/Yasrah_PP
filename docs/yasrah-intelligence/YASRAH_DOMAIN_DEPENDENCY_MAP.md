# YASRAH GLASS INTELLIGENCE — Domain Dependency Map

**Document Status:** Phase 0 Canonical Deliverable (Shard A)  
**Scope:** Cross-module dependency DAG, Spring Modulith `@NamedInterface` / `allowedDependencies` contracts, Sync Port vs Async Event boundaries, and M0–M6 build order.

---

## 1. Verified Baseline Cross-Module Dependency Graph

Static import analysis across `backend/java/src/main/java/com/project/modules/**` confirms the following current compile-time dependencies:

### 1.1 Platform Core Layer (Foundation)
- **Zero-dependency roots:** `identity`, `tenancy`, `auditmanagement`, `platformsettings`, `observability`.
- `security` → `[auditmanagement, authorization, identity, platformsettings, tenancy]`
- `featuremanagement` → `[auditmanagement, security, tenancy]`
- `authorization` → `[auditmanagement, featuremanagement, identity, security, tenancy]`
- `subscriptionmanagement` (**Closed**) → `[tenancy]`
- `companymanagement` (**Closed**) → `[auditmanagement, authorization, identity, platformsettings, security, tenancy]`
- `platformadmin` → `[auditmanagement, authorization, featuremanagement, identity, security, tenancy]`

### 1.2 Business Domain Layer (Current Imports)
- `sitesurvey` → `[platformsettings, tenancy]`
- `glass3dstudio` → `[platformsettings, security, tenancy]`
- `glassengineering` (`@NamedInterface("dto")`) → `[platformsettings, reporting, tenancy]`
- `organization` → `[glassengineering, platformsettings, reporting]`
- `crm` → `[glassengineering, platformsettings, reporting, tenancy]`
- `projects` → `[glassengineering, platformsettings, reporting, tenancy]`
- `procurement` (`allowedDependencies` explicit) → `[auditmanagement, authorization, featuremanagement, identity, platformsettings, security, tenancy]`
- `finance` (**Closed**) → `[platformsettings, procurement, security, tenancy]`
- `estimation` → `[platformsettings, sales, sitesurvey, tenancy]`
- `sales` → `[crm, glassengineering, identity, organization, platformsettings, production, projects, reporting, security, tenancy]`
- `inventory` → `[glassengineering, identity, organization, platformsettings, procurement, production, qualitymanagement, reporting, security, tenancy]`
- `production` → `[authorization, crm, glassengineering, identity, inventory, organization, platformsettings, projects, qualitymanagement, reporting, sales, security, tenancy]`
- `qualitymanagement` → `[crm, glassengineering, identity, inventory, organization, platformsettings, production, projects, reporting, sales, security, tenancy]`
- `reporting` (`@NamedInterface("api")`) → `[authorization, crm, featuremanagement, glassengineering, identity, inventory, organization, platformsettings, production, projects, qualitymanagement, sales, security, tenancy]`
- *(Drift to delete in M0)* `infrastructure` → `[inventory]`

### 1.3 Cycles & Coupling Hotspots Observed in Baseline
1. **Bidirectional `sales` ↔ `production`:** `sales` (`OrderService`) creates/updates `production_orders` and calls `production`, while `production` imports `sales` entities/repositories.
2. **Triangular coupling `production` ↔ `inventory` ↔ `qualitymanagement`:** `production`, `inventory`, and `qualitymanagement` mutually import each other's domain/infrastructure classes instead of using `@NamedInterface("api")` ports or domain events.
3. **`reporting` fan-in (`SyncService`):** `reporting` currently imports 12 business/platform modules directly to orchestrate mobile offline sync.

**Rule for M1–M6:** All **new** cross-module dependencies MUST NOT add new direct `infrastructure.repository.*` imports or new cycles. New modules (`customerportal`, `smartfactory`, `aiintelligence`) and new features inside existing modules MUST depend strictly on `@NamedInterface("api")` (or `"dto"`) subpackages or Spring Modulith domain events (`@ApplicationModuleListener`).

---

## 2. Target Domain Dependency DAG (M0–M6 Evolution)

```
                 ┌──────────────────────────────────────────────┐
                 │           Platform Core & Shared Kernel      │
                 │ identity, tenancy, security, authorization,  │
                 │ featuremanagement, auditmanagement,          │
                 │ platformsettings, observability,             │
                 │ companymanagement, subscriptionmanagement,   │
                 │ platformadmin                                │
                 └──────────────────────┬───────────────────────┘
                                        │ (allowed platform APIs)
      ┌─────────────────┬───────────────┼───────────────┬──────────────────┐
      ▼                 ▼               ▼               ▼                  ▼
┌───────────┐    ┌────────────┐  ┌────────────┐  ┌─────────────┐   ┌──────────────┐
│organization│   │ sitesurvey │  │glass3dstudio│ │ procurement │   │     crm      │
└─────┬─────┘    └─────┬──────┘  └─────┬──────┘  └──────┬──────┘   └──────┬───────┘
      │                │               │                │                 │
      ▼                ▼               ▼                │                 ▼
┌───────────────────────────────────────┐               │          ┌──────────────┐
│           glassengineering            │◄──────────────┼──────────┤  estimation  │
│ (Glass Config Engine, Cutting SPI,    │               │          │ (Cost/BOQ)   │
│  Machine Export Adapters)             │               │          └──────┬───────┘
└──────┬──────────────────────┬─────────┘               │                 │
       │                      │                         │                 ▼
       ▼                      ▼                         ▼          ┌──────────────┐
┌─────────────┐       ┌──────────────┐           ┌────────────┐    │    sales     │
│  inventory  │◄──────┤  production  │◄──────────┤  finance   │◄───┤ (Orders/SO)  │
│ (Stock/FG/  │events │(Plan/Passport│  events   │(GL/AR/AP/  │    └──────┬───────┘
│  Remnants)  │       │ /JobCards)   │           │ MfgCost/GST│           │
└──────┬──────┘       └──────┬───────┘           └─────▲──────┘           │
       │                     │                         │                  │
       │                     ▼                         │                  │
       │             ┌──────────────────┐              │                  │
       │             │qualitymanagement │──────────────┘ (scrap/rework    │
       │             │ (QC, NCR, SPC)   │                 cost events)    │
       │             └────────┬─────────┘                                 │
       │                      │                                           │
       ▼                      ▼                                           ▼
┌─────────────────────────────────────────────────────────────────────────────────┐
│                          projects (Facade, Install, Fleet, Warranty)            │
└───────────────────────────────┬─────────────────────────────────────────────────┘
                                │
        ┌───────────────────────┼───────────────────────┐
        ▼                       ▼                       ▼
┌──────────────────┐   ┌─────────────────┐   ┌────────────────────────┐
│  customerportal  │   │  smartfactory   │   │       reporting        │
│ (M3: Portal/CPQ) │   │ (M4: IoT/OEE/DT)│   │ (Outbox/BI/Webhooks/   │
└────────┬─────────┘   └────────┬────────┘   │  Sync/Consolidation)   │
         │                      │            └───────────▲────────────┘
         └──────────────────────┼────────────────────────┘
                                ▼
                    ┌───────────────────────┐
                    │    aiintelligence     │
                    │ (M5: Copilot/DocIntel │
                    │  /Forecast/Anomaly)   │
                    └───────────────────────┘
```

---

## 3. Spring Modulith `allowedDependencies` & `@NamedInterface` Contracts

### 3.1 Existing `@NamedInterface` Declarations
- `com.project.modules.glassengineering.application.dto` → `@NamedInterface("dto")` (`MasterDataDtos`, etc.)
- `com.project.modules.reporting.api` → `@NamedInterface("api")` (`SyncChangePublisher`)

### 3.2 Target `@NamedInterface("api")` & `allowedDependencies` Additions (M1–M6)

| Module | Package / Type | `@NamedInterface` / `allowedDependencies` Target | Consumed By |
|---|---|---|---|
| `estimation` (M0) | `Type.OPEN` | Add `package-info.java` in M0 | `sales`, `customerportal` (M4) |
| `sitesurvey` (M0) | `Type.OPEN` | Add `package-info.java` in M0 | `estimation`, `projects` |
| `finance` (M1) | Remains closed (`@ApplicationModule`) | Add `finance.api` with `@NamedInterface("api")` (`ManufacturingCostPort`) | `production`, `estimation`, `reporting`, `aiintelligence` |
| `companymanagement` (M1) | Remains closed | Add `companymanagement.api` with `@NamedInterface("api")` (`ApprovalWorkflowPort`, `DocumentStoragePort`) or place in `platformsettings` | `sales`, `estimation`, `glass3dstudio`, `qualitymanagement`, `aiintelligence` |
| `glassengineering` (M1) | `Type.OPEN` | Add `glassengineering.api` (`@NamedInterface("api")`: `GlassSpecQueryPort`, `CuttingOptimizationPort`) | `glass3dstudio`, `estimation`, `inventory`, `production`, `customerportal` |
| `production` (M1) | `Type.OPEN` | Add `production.api` (`@NamedInterface("api")`: `PassportQueryPort`, `ScheduleSummaryPort`) | `qualitymanagement`, `customerportal`, `smartfactory`, `reporting`, `aiintelligence` |
| `customerportal` (M3) | `Type.OPEN` (or explicit `allowedDependencies`) | `allowedDependencies = {"tenancy::api", "identity::domain", "security::api", "authorization::api", "authorization::application", "featuremanagement::application", "auditmanagement::application", "platformsettings::domain", "crm", "sales", "estimation", "glassengineering::api", "production::api", "finance::api", "projects", "glass3dstudio"}` | Web `/portal/**` |
| `smartfactory` (M4) | `Type.OPEN` | Depends on `tenancy::api`, `security::api`, `authorization::application`, `featuremanagement::application`, `organization`, `production::api`, `reporting::api`; publishes telemetry/OEE/maintenance events | `reporting`, `aiintelligence` |
| `aiintelligence` (M5) | `Type.OPEN` | Depends ONLY on `tenancy::api`, `security::api`, `authorization::application`, `featuremanagement::application`, `auditmanagement::application`, `companymanagement::api` (approvals), and read-only `api` ports of `crm`, `sales`, `estimation`, `inventory`, `production`, `qualitymanagement`, `finance`, `projects`, `reporting`, `smartfactory`. **Never** injects external `infrastructure.repository.*` or `EntityManager`. | Web `/ai-copilot/**` |

---

## 4. Synchronous Port vs Asynchronous Event (`@ApplicationModuleListener` + Outbox) Boundaries

### 4.1 When to Use Synchronous `@NamedInterface("api")` Ports
Use synchronous Spring bean calls across `api/` ports ONLY when the caller requires immediate strongly-consistent read data or atomic same-transaction state validation:
- `GlassConfigurationService` validating a spec or generating BOM/routing during `Estimation` / `ProductionOrder` creation.
- `RemnantMatchingService` reserving/allocating a specific remnant sheet during `CuttingOptimization` (`@Transactional` + `@Version`).
- `PortalAccountLink` verifying `user_id ↔ customer_id` ownership in `customerportal`.
- `AiQueryPort` executing RBAC-filtered read queries for Yasrah AI Copilot.
- `ApprovalWorkflowService` creating/advancing `PENDING_APPROVAL` gates.

### 4.2 When to Use Async Domain Events (`@ApplicationModuleListener` + `integration_outbox_events`)
Use Spring Modulith transactional domain events (`ApplicationEventPublisher.publishEvent(...)` inside `@Transactional`) paired with `@ApplicationModuleListener` (which uses Spring Modulith's event publication / transactional outbox semantics) and `IntegrationOutboxService` for cross-domain side effects and external webhooks:

| Event Flow | Producer | Consumer(s) | Delivery Mechanism |
|---|---|---|---|
| `PurchaseOrderApprovedEvent`, `PurchaseOrderReceivedEvent`, `ProcurementGoodsAcceptedEvent`, `SupplierInvoiceApprovedEvent` | `procurement` | `inventory` (`ProcurementInventoryEventListener`), `finance` (`FinanceProcurementEventListener`), `reporting` (outbox/webhooks) | **Existing** Spring `@EventListener` / `@TransactionalEventListener` → migrate to `@ApplicationModuleListener` + outbox in M1 |
| `GlassDesignApprovedEvent` / `EngineeringDesignRevisionApprovedEvent` | `glassengineering` / `glass3dstudio` | `estimation`, `sales`, `production` (impact analysis & auto-recalc flag) | `@ApplicationModuleListener` + `integration_outbox_events` (M1) |
| `CuttingOptimizationCompletedEvent` | `glassengineering` | `inventory` (remnant creation/consumption), `production` (cutting batch ready) | `@ApplicationModuleListener` (M1) |
| `OperationRunCompletedEvent` / `GlassLiteScannedEvent` | `production` | `production` (`GlassPassportService` timeline append), `finance` (actual cost accrual), `reporting` | `@ApplicationModuleListener` + outbox (M1) |
| `QcInspectionCompletedEvent` / `NcrRaisedEvent` / `ScrapPostedEvent` | `qualitymanagement` | `inventory` (scrap stock deduction), `production` (rework/reschedule trigger), `finance` (scrap/rework cost ledger) | `@ApplicationModuleListener` + outbox (M1) |
| `PortalQuoteDecisionEvent` | `customerportal` | `sales` (`QuotationEntity` status), `notifications`, `auditmanagement` | `@ApplicationModuleListener` + outbox (M3) |
| `OeeShiftCalculatedEvent` / `PredictiveMaintenanceAlertEvent` | `smartfactory` | `production` (bottleneck/downtime warning), `reporting`, `notifications` | `@ApplicationModuleListener` + outbox (M4) |
| `AiActionProposalApprovedEvent` | `aiintelligence` | Target domain (`sales`/`procurement`/`production` via `AiActionExecutorPort`) | Synchronous execution *after* explicit human approval commit + audit event (M5) |

---

## 5. Increment Dependency Sequence (M0 → M6)

1. **M0 (Phase 0 — Prerequisite):** Discovery docs + ADRs + `package-info.java` hygiene (`estimation`, `sitesurvey`, delete `infrastructure`) + `TenantAwareDataSourceProxy` / `TenantFilter` session-var fix + baseline green tests.
2. **M1 (P0 — Domain B & Domain A Backend):** Depends on M0. Glass Configuration Engine, AI Cutting Optimization SPI + V15 reconciliation + remnants, Finite-Capacity Planning, Digital Glass Passport, Quality Intelligence (NCR/SPC), Manufacturing Cost Intelligence, Opp→Order, Approval & Document ports, Outbox dispatcher.
3. **M2 (P0 — Domain B Web & Mobile UI):** Depends on M1 OpenAPI regen. Integrates all Domain B workflows into `apps/web` and `apps/mobile` (`passport.tsx`).
4. **M3 (P0 — Domain D Customer & Dealer Portal):** Depends on M1 (Passport, Quotes, Orders, Invoices) & M2 auth/routing patterns. Adds `customerportal` module + `V50` portal roles & `portal_account_links` + web `/portal/**`.
5. **M4 (Phase 2 — Domain C Smart Factory, Domain D-Advanced B2B CPQ, Domain E Facade/Fleet/Warranty):** Depends on M1 (`production` machines/schedules, Glass Configurator) & M3 (`customerportal`). Adds `smartfactory` module + `V55`–`V57`.
6. **M5 (Phase 3 — Domain F BI/Energy/Consolidation & Domain G Yasrah AI Copilot):** Depends on M1 (`manufacturing_cost_ledgers`) & M4 (`smartfactory` telemetry/OEE, B2B projects). Adds `aiintelligence` module + `V60`–`V61`.
7. **M6 (Phase 4 — Domain H Enterprise Marketplace/EDI/GST/SSO/MFA/SaaS/Compliance/CAD-BIM/Mobile Parity & Release Readiness):** Depends on M1–M5; implemented inside existing modules (`ALL_MODULES` stable at 28) + `V65`.
