# Glass ERP Business Modules - Gap Analysis

**Date:** 2026-11-27
**Scope:** Section 7 (7.1-7.15) of the Glass ERP target product architecture vs. the current Yasrah codebase.
**Codebase:** `backend/java` (Spring Boot modular monolith), `apps/web` (React), `apps/mobile` (Expo), Flyway `V1`-`V12`, `contracts/openapi/openapi.json`.

**Status legend**

| Status | Meaning |
|---|---|
| Done | A working implementation exists (API + persistence + UI where applicable). |
| Partial | Some layers/fields/workflow exist, but the capability is incomplete or not configurable. |
| Missing | No implementation; at most a feature-registry key, permission string, or unused table. |

Status reflects **what the code does today**, not what documentation claims.

---

## 1. Executive Summary

The platform is a strong **glass manufacturing execution system (MES)** with a thin platform/administration layer. It is **not yet the full glass ERP** described in section 7: the commercial front office (CRM depth, quotation, estimation/costing) and the financial back office (invoicing, AR/AP, tax) are effectively absent. Fulfilment beyond packing (dispatch, installation) is absent. Production planning is order/job-card execution, not scheduling or capacity planning.

**Overall spec coverage: 187 capability rows -> 43 Done (23%), 50 Partial (27%), 94 Missing (50%).**

### 1.1 Maturity heatmap

| Spec | Module | Done | Partial | Missing | Verdict |
|---|---|---|---|---|---|
| 7.1 | Platform Administration | 7 | 1 | 1 | Strong foundation; subscription is dead code |
| 7.2 | CRM & Customer Management | 1 | 1 | 8 | Very weak (customer master only) |
| 7.3 | Sales Management | 0 | 3 | 7 | Very weak (direct order entry only) |
| 7.4 | Site Survey & Measurement | 0 | 3 | 10 | Absent |
| 7.5 | Estimation & Costing | 4 | 4 | 16 | Mostly absent; no pricing engine |
| 7.6 | Procurement | 2 | 2 | 6 | PO lifecycle only; no requisitions/GRN/invoices |
| 7.7 | Inventory & Warehouse | 7 | 8 | 2 | Strong material stock; no warehouse/FG depth |
| 7.8 | Production Planning | 6 | 3 | 3 | Execution strong; scheduling/capacity absent |
| 7.9 | Manufacturing Execution | 3 | 3 | 9 | Narrow fixed 6-stage operation set |
| 7.10 | QR & Shop-Floor Tracking | 7 | 4 | 0 | Strongest area; offline regressions |
| 7.11 | Quality Management | 4 | 6 | 2 | Job-card QC only; no templates/NCR/incoming |
| 7.12 | Packing & Dispatch | 1 | 2 | 7 | Packing only; no dispatch |
| 7.13 | Installation & Project Mgmt | 0 | 0 | 8 | Absent |
| 7.14 | Finance & Accounts | 0 | 0 | 12 | Stub endpoint only |
| 7.15 | Reporting & Analytics | 1 | 10 | 3 | Production-centric reporting |

**Top 5 blockers to being an ERP**

1. No estimation/costing engine and no quotation domain - the commercial loop (enquiry -> quote -> order) does not exist (7.3, 7.5).
2. No finance domain - invoices, receivables, payables, tax, project costing, profitability (7.14).
3. Feature registry advertises capabilities that have no implementation (leads, follow-ups, enquiries, quotation approval, cutting cost, dispatch, customer invoicing).
4. No document/attachment storage anywhere - drawings, customer documents, packing labels, POD (7.2, 7.4, 7.12).
5. Fulfilment stops at packing - no dispatch, delivery, or installation (7.12, 7.13).

---

## 2. Module-by-Module Gap Analysis

### 7.1 Platform Administration

| Capability | Status | Evidence / Notes |
|---|---|---|
| Company management | Done | `PlatformAdminController` `/api/v1/platform/companies` create/list/get/status/health. No update/delete. |
| Platform users | Done | `/api/v1/platform/admins` create/list/status. |
| Feature enablement | Done | `FeatureAccessService`, `/platform/companies/{id}/features`; dependencies + effective dates. |
| Feature registry | Done | `platform_features` + `FeatureRegistryCatalog`; seeded by `FeatureRegistryInitializer`. |
| Module configuration | Partial | Only feature JSON config and `company_capabilities` (e.g. `invoiceTrigger`); no generic module settings. |
| Subscription / licensing readiness | Missing | `tenant_subscriptions` exists (V6) but has no entity/repo; `SubscriptionValidationService` is in-memory and unreferenced. |
| Platform audit logs | Done | Append-only `security_audit_logs`; `/platform/audit-logs`, `/company/audit-logs`. |
| Platform dashboard | Done | `/api/v1/platform/dashboard` (counts/health). |
| Demo company configuration | Done | `/platform/companies/{id}/features/demo-preset`. |

**Notes:** Feature registry declares modules that do not exist in code (`CRM.LEAD_MANAGEMENT`, `CRM.FOLLOW_UP`, `SALES.ENQUIRY_MANAGEMENT`, `SALES.QUOTATION`, `SALES.QUOTATION_APPROVAL`, `ESTIMATION.CUTTING_COST`, `DISPATCH.DELIVERY`, `FINANCE.CUSTOMER_INVOICE`). This makes feature enablement misleading and can route users to empty screens.

### 7.2 CRM and Customer Management

| Capability | Status | Evidence / Notes |
|---|---|---|
| Customer registration | Done | `customers` table; `/api/v1/customers` CRUD (repository-direct, no service/domain validation). |
| Customer contacts | Missing | Only a single `customers.name/code`; no contact records. |
| Customer classification | Missing | No segment/industry/rating/credit fields. |
| Leads | Missing | Feature key only (`CRM.LEAD_MANAGEMENT`). |
| Enquiries | Missing | Feature key only (`SALES.ENQUIRY_MANAGEMENT`). |
| Follow-ups | Missing | Feature key only (`CRM.FOLLOW_UP`). |
| Customer communication | Missing | Generic notifications exist; no customer communication log. |
| Customer history | Partial | Orders and audit events can be filtered, but no customer 360 timeline. |
| Customer documents | Missing | No attachment/file storage anywhere in the backend. |

### 7.3 Sales Management

| Capability | Status | Evidence / Notes |
|---|---|---|
| Sales enquiries | Missing | No entity/endpoint. |
| Product requirements | Partial | `production_orders` has free-text `glass_spec`, `width_mm`, `height_mm`, `quantity`; `products` has `product_type` and `routing_stages`. No structured requirement model. |
| Quotation preparation | Missing | Only permissions (`SALES.QUOTATION.*`) and a feature key. |
| Quotation revisions | Missing | No quotation entity at all. |
| Quotation approvals | Missing | Feature key only. |
| Customer purchase orders | Missing | No customer PO reference/number on `production_orders`. |
| Sales order conversion | Partial | `POST /api/v1/orders` creates an order directly; no quote-to-order conversion. |
| Order amendments | Partial | `PUT /api/v1/orders/{id}` recalculates area; no amendment history/versioning/approval. |
| Sales pipeline | Missing | No stages/opportunities. |
| Customer portal readiness | Missing | No portal, no customer-scoped auth. |

**Web reality:** `/quotations`, `/customers`, `/sales-orders` all render the same `OrdersPage`; menu breadth overstates capability (`apps/web/src/app/router/router.tsx:84`).

### 7.4 Site Survey and Measurement

| Capability | Status | Evidence / Notes |
|---|---|---|
| Survey scheduling | Missing | No survey entity. |
| Survey assignments | Missing | No site teams/assignments. |
| Site details | Missing | `projects` has only name/code. |
| Opening measurements | Partial | Width/height captured on the order, not on a survey/opening. |
| Width and height | Partial | `width_mm`/`height_mm` only (no per-opening rows). |
| Measurement units | Missing | Millimetres hardcoded; no unit selection/conversion. |
| Glass thickness | Missing | Only free-text `glass_spec`; thickness not structured on orders. |
| Glass specifications | Partial | Free-text `glass_spec`; `raw_materials`/cutting patterns have thickness but not linked to order lines. |
| Drawings and attachments | Missing | `drawing_ref` is a text field; no upload/storage. |
| Measurement revisions | Missing | No revision history. |
| Site verification | Missing | No verification step. |
| Approval workflow | Missing | No approval model. |

### 7.5 Estimation and Costing

| Capability | Status | Evidence / Notes |
|---|---|---|
| Glass area calculation | Done | `OrderService.calculateAreaM2(...)` server-side. |
| Square-foot calculation | Missing | Only m² stored (`area_m2`). |
| Square-metre calculation | Done | `production_orders.area_m2`. |
| Glass thickness | Partial | Present on `raw_materials` and cutting patterns; not on order/quote lines. |
| Glass type | Partial | `products.product_type` + free-text spec; not a structured catalogue. |
| Sheet dimensions | Done | `glass_cutting_patterns` + parts. |
| Material consumption | Missing | No BOM consumption calculation. |
| Wastage | Partial | Cutting optimizer reports utilization; no costed wastage. |
| Yield | Partial | Optimizer utilization only. |
| Cutting optimization | Done | Client-side MaxRects 2D nesting (`apps/web/src/modules/glass-engineering/utilities/cuttingOptimizer.ts`); patterns persisted via API. |
| Labour cost | Missing | - |
| Processing cost | Missing | - |
| Tempering cost | Missing | - |
| Lamination cost | Missing | - |
| IGU cost | Missing | - |
| Packing cost | Missing | - |
| Transport cost | Missing | - |
| Installation cost | Missing | - |
| Overheads | Missing | - |
| Profit margin | Missing | - |
| Discounts | Missing | - |
| Tax | Missing | No tax codes/rates. |
| Final quotation amount | Missing | No quotation/price model. |
| Configurable where practices differ | Missing | There is no pricing engine, let alone a configurable one. No rate cards, cost components, or company-level commercial settings. |

**Critical:** The spec's "never hardcode a single company's pricing formula" is moot because **no pricing formula exists**. `ESTIMATION.CUTTING_COST` is registered but unimplemented.

### 7.6 Procurement

| Capability | Status | Evidence / Notes |
|---|---|---|
| Supplier master | Done | `suppliers` + `/api/v1/procurement/suppliers`. |
| Purchase requisitions | Missing | No PR entity. |
| Supplier quotations | Missing | No RFQ/quote comparison. |
| Supplier comparisons | Missing | - |
| Purchase orders | Done | `purchase_orders` + items; create/list/submit/approve/receive/cancel. |
| Approval workflows | Partial | Single `approve` transition; no configurable multi-level approval. |
| Goods receipt | Partial | `receive` updates received quantities; no GRN document, no per-line receipt/batch capture. |
| Incoming inspection | Missing | QC is production/job-card only; no incoming inspection. |
| Supplier invoices | Missing | No AP invoice entity. |
| Purchase returns | Missing | No return-to-supplier flow. |

**Notes:** `PurchaseOrderApprovedEvent`/`PurchaseOrderReceivedEvent` are published but **no listeners exist**, so receipt does not post inventory movements or trigger AP.

### 7.7 Inventory and Warehouse

| Capability | Status | Evidence / Notes |
|---|---|---|
| Raw glass sheets | Done | `raw_materials` (`GLASS_SHEET`). |
| Processed glass | Missing | No processed-glass stock identity/lifecycle. |
| Finished goods | Partial | "Finished goods ready for dispatch" is derived from orders in the UI; no FG stock ledger. |
| Accessories | Partial | `MaterialType` covers SPACER/SEALANT/GAS/DESICCANT/CORNER_KEY/OTHER. |
| Spacers | Partial | Enum only, no IGU-specific stock logic. |
| Sealants | Partial | Enum only. |
| Aluminium profiles | Missing | Not in `MaterialType`. |
| Consumables | Partial | `OTHER` catch-all. |
| Warehouse management | Partial | Single implicit location string; no warehouse master/multi-warehouse. |
| Rack and location management | Partial | `location` on stock, free-text `rack_no` on packing; no rack master/occupancy. |
| Batch and lot tracking | Done | `raw_material_stock.batch_no`, movements, expiry. |
| Stock reservations | Done | `MovementType.RESERVE/RELEASE`; `quantity_reserved`/`quantity_available`. |
| Stock transfers | Done | `TRANSFER` movement + `/raw-materials/stock-move`. |
| Stock adjustments | Done | `ADJUSTMENT` movement + stock PATCH. |
| Material issue and return | Done | `ISSUE`/`RETURN` movements; `MaterialIssuePage`. |
| Scrap and breakage | Done | `SCRAP` movement; operation runs capture `breakage_qty`. |
| Stock valuation | Partial | `unit_cost` stored; no valuation method/report (FIFO/weighted average). |

### 7.8 Production Planning

| Capability | Status | Evidence / Notes |
|---|---|---|
| Production orders | Done | `production_orders`, `OrderService`. |
| Work orders | Partial | Job cards act as work orders; no separate work-order entity. |
| Job cards | Done | One per order, QR token, routing steps. |
| Production routing | Done | `products.routing_stages` JSON -> `routing_steps`; fixed stage enum. |
| Work centers | Done | `work_centers` with stage. |
| Machine management | Partial | Work centers double as equipment; no machine master/maintenance history. |
| Production scheduling | Missing | No scheduler, Gantt, or sequence planning. |
| Capacity planning | Missing | No capacity/load model. |
| Material availability | Partial | `/raw-materials/availability` and stock, but no order-level reservation/availability check. |
| Work-in-progress tracking | Done | `operation_runs`, WIP page, workflow dashboard. |
| Production priorities | Missing | No priority field/queue ordering. |
| Production progress | Done | `/api/v1/workflows` + dashboard summary. |

**Web caveat:** the routed 10-step workflow uses static demo data for steps 3-10 (`apps/web/src/modules/production/components/production-workflow/`), and a second workflow implementation is dead code. Planning screens (`/planning`, `/wip`) are presentation/alias screens, not schedulers.

### 7.9 Manufacturing Execution

| Capability | Status | Evidence / Notes |
|---|---|---|
| Glass cutting | Done | `CUTTING`. |
| Edge grinding | Done | `GRINDING`. |
| Polishing | Missing | Not in `StageEnum`. |
| Drilling | Missing | Not in `StageEnum`. |
| Notching | Missing | Not in `StageEnum`. |
| Hole processing | Missing | Not in `StageEnum`. |
| Washing | Missing | Not in `StageEnum`. |
| Toughening/tempering | Done | `TEMPERING`. |
| Heat soaking | Missing | Not in `StageEnum`. |
| Lamination | Missing | Not in `StageEnum`. |
| Double glazing / IGU assembly | Partial | `ASSEMBLY` is a generic stage, no IGU-specific model. |
| Silk-screen printing | Missing | Not in `StageEnum`. |
| Other configurable operations | Missing | `StageEnum` is a hardcoded 6-value enum; DB CHECK constraints enforce it. |
| Not every operation in-house | Partial | Routing per product is configurable, but the operation vocabulary is fixed. |
| Configurable routing by product/company | Partial | Per-product `routing_stages`; no company-level capability profile. |

**Root cause:** `organization/domain/model/StageEnum.java` (CUTTING, GRINDING, TEMPERING, ASSEMBLY, QC, PACKING) plus `work_centers.stage` and `routing_steps.stage` CHECK constraints. A configurable `operation` catalogue is required.

### 7.10 QR and Shop-Floor Tracking

| Capability | Status | Evidence / Notes |
|---|---|---|
| QR-enabled job cards | Done | Opaque QR token, expiry, rotation; `/job-cards/{id}/qr`. |
| Operation start and close | Done | `POST /api/v1/scans`, START/CLOSE; web + mobile. |
| Sequential stage validation | Done | Server-side previous-step/step-status/locked-job-card checks in `ScanService`. |
| Server-side timestamps | Done | `scan_events.scanned_at`, DB defaults. |
| Quantity reconciliation | Partial | Quantities captured/validated server-side; no planned-vs-actual reconciliation report/gate beyond packable balance. |
| Scan event audit logs | Done | Append-only `scan_events` + `/scans/audit`. |
| Production tracking | Done | WIP/workflow/dashboard. |
| Offline scan synchronization | Partial | Real SQLite queue/backoff/pull; but scan lookup is online-only, and offline job-card generation is mapped to an `UPDATE order` that cannot create a job card. |
| Conflict handling | Partial | Server supports KEEP_SERVER/FORCE_CLIENT; mobile UI offers only keep-server/apply-mine (no merge/retry). |
| Device registration | Done | `mobile_devices`, `/devices/register`, push tokens. |
| Preserve and improve existing implementation | Partial | Core is preserved and strong; several offline regressions/gaps remain (see section 3). |

### 7.11 Quality Management

| Capability | Status | Evidence / Notes |
|---|---|---|
| Incoming inspection | Missing | No receiving/incoming QC. |
| In-process inspection | Partial | Inspections attach to any `routing_step`, but UI/flow is QC-station oriented. |
| Final inspection | Partial | Final QC before packing via packable-balance gate; no distinct final-inspection model. |
| Inspection templates | Missing | No templates/checklists/parameters. |
| Defect categories | Partial | Hold quantity + free-text reason/comments; no defect code catalogue. |
| Rejection | Done | Hold/reject quantities; rework items. |
| Quality holds | Done | `hold_qty`, `packable-balance` prevents packing. |
| Rework | Done | `rework_items`, resolve decision RELEASED/REJECTED. |
| Scrap | Partial | `ReworkDisposition.SCRAPPED`; no scrap inventory posting. |
| Release approval | Partial | Packable-balance release; no formal release approval/sign-off. |
| Quality traceability | Done | Job card, routing step, scan events, audit. |
| Quality reports | Partial | Reports page QC tab/rework list; no defect Pareto/trend analysis. |

**Notes:** The web "Non-Conformance" tab reuses the rework list; there is no NCR entity.

### 7.12 Packing and Dispatch

| Capability | Status | Evidence / Notes |
|---|---|---|
| Packing batches | Done | `packing_batches`; rack, packed qty, comments. |
| Rack management | Partial | Free-text `rack_no`; no rack master/occupancy/QR. |
| Packing labels | Missing | No label generation/printing. |
| Glass identification | Partial | Job-card QR identifies the batch; no per-piece/unit label. |
| Loading plans | Missing | - |
| Vehicle assignment | Missing | - |
| Dispatch notes | Missing | - |
| Delivery tracking | Missing | - |
| Proof of delivery | Missing | - |
| Delivery exceptions | Missing | - |

**Notes:** `DISPATCH.DELIVERY` feature exists in the registry and nav has `/dispatch`, but no route/page/API exists.

### 7.13 Installation and Project Management

| Capability | Status | Evidence / Notes |
|---|---|---|
| Installation scheduling | Missing | `projects` is master data only. |
| Site teams | Missing | - |
| Installation assignments | Missing | - |
| Installation progress | Missing | - |
| Material consumption | Missing | - |
| Site issues | Missing | - |
| Snag management | Missing | - |
| Completion confirmation | Missing | - |
| Customer handover | Missing | - |

### 7.14 Finance and Accounts

| Capability | Status | Evidence / Notes |
|---|---|---|
| Customer invoices | Missing | `FinanceController` `/api/v1/finance/summary` returns hardcoded zeros. |
| Supplier invoices | Missing | - |
| Receivables | Missing | - |
| Payables | Missing | - |
| Customer receipts | Missing | - |
| Payment allocation | Missing | - |
| Credit notes | Missing | - |
| Debit notes | Missing | - |
| Tax configuration | Missing | No tax codes/rates; only `invoiceTrigger` capability flag. |
| Project costing | Missing | - |
| Profitability | Missing | - |
| Financial reporting | Missing | - |
| Country-specific accounting/tax validation | Missing | Cannot be validated because no accounting design exists. |

**Notes:** `FINANCE.CUSTOMER_INVOICE` is registered (default unavailable) with a configurable dependency on `SALES_ORDER` or `DELIVERY_CONFIRMATION`, but there is no invoice implementation behind it.

### 7.15 Reporting and Analytics

| Capability | Status | Evidence / Notes |
|---|---|---|
| Sales dashboards | Partial | Dashboard/orders KPIs; no quote conversion/pipeline metrics. |
| Production dashboards | Done | `/api/v1/reports/production-summary`, workflow dashboard. |
| Inventory reports | Partial | Stock/availability views; no aging/valuation/turnover. |
| Purchase reports | Partial | Procurement summary only. |
| QC reports | Partial | Rework list + QC tab. |
| Dispatch reports | Missing | No dispatch domain. |
| Project profitability | Missing | No project cost/revenue model. |
| Machine utilization | Partial | Downtime captured; no utilization/OEE report. |
| Production efficiency | Partial | Throughput/status summaries; no OEE/cycle-time analysis. |
| Wastage analysis | Partial | Cutting utilization only. |
| Breakage analysis | Partial | `breakage_qty` captured; no trend/cost report. |
| Delivery performance | Partial | On-time KPI derived from `delivery_date`; no dispatch actuals. |
| Financial summaries | Missing | Stub only. |
| Tenant and user permission enforcement | Partial | Report endpoints are role-gated, but child tables lack `tenant_id`/RLS (see 3.5) and reports are not feature-gated. |

---

## 3. Cross-Cutting Findings

| ID | Severity | Finding |
|---|---|---|
| X-1 | Critical | **No commercial core.** No quotation, price book, rate card, cost component, tax, or margin model. The product can execute orders but cannot produce a customer quote or price. |
| X-2 | Critical | **No finance domain.** Only a hardcoded summary. Spec 7.14's country-specific accounting/tax validation is impossible until an accounting design exists. |
| X-3 | High | **Feature registry overstates product.** `FeatureRegistryCatalog` enables/declares CRM leads/follow-ups, sales enquiries, quotation approval, cutting cost, dispatch delivery, and customer invoicing with no implementation. |
| X-4 | High | **No document/attachment capability.** `drawing_ref` is text; no multipart endpoints or storage abstraction. Blocks customer documents, survey drawings, packing labels, POD. |
| X-5 | High | **Tenant isolation incomplete.** `tenant_id` exists on core parent tables only; child tables (`routing_steps`, `operation_runs`, `scan_events`, `rework_items`, `packing_batches`, stock/movements, cutting patterns, shift/downtime) are scoped only by FK. Procurement tables have `tenant_id` but no RLS. The RLS GUC policy permits all rows when `app.current_tenant_id` is unset. |
| X-6 | High | **Procurement events are unconsumed.** `PurchaseOrderReceivedEvent` has no listener, so goods receipt does not post inventory or AP. |
| X-7 | High | **Fixed operation vocabulary.** `StageEnum` + DB CHECK constraints prevent drilling, notching, washing, lamination, IGU, silk-screen, heat soak, and company-specific operations (7.9). |
| X-8 | High | **No scheduling/capacity.** Production planning is order/job-card execution; no finite scheduling, capacity, or priority model (7.8). |
| X-9 | High | **Offline sync regressions.** Mobile `GENERATE_JOB_CARD` maps to an order UPDATE (cannot create a job card); scan lookup is online-only; inventory queue is manual and lacks idempotency keys; logout does not purge inventory cache. Contradicts 7.10 "preserve and improve". |
| X-10 | Medium | **UI overstates capability.** `/quotations`, `/customers`, `/sales-orders` share `OrdersPage`; workflow steps 3-10 use static demo data; a second workflow implementation is dead code; Settings roles/config and Maintenance tasks are static. |
| X-11 | Medium | **Subscription/licensing is dead code.** `tenant_subscriptions` has no entity/repo; `SubscriptionValidationService` is in-memory and unreferenced. |
| X-12 | Medium | **Documentation drift.** `docs/implementation-guide.md` describes the removed Python/FastAPI MVP; `SECURITY_AND_TENANT_ISOLATION.md` claims migrations V1-V6 while V1-V12 exist; `FLAWS_REPORT.md` is historical. |
| X-13 | Medium | **Quality depth missing.** No NCR entity, defect catalogue, inspection templates, or incoming inspection; "NCR" UI reuses rework. |
| X-14 | Medium | **No warehouse/rack master.** Single location string and free-text rack numbers; no occupancy or multi-warehouse model. |
| X-15 | Medium | **Reporting permission model incomplete.** Reports are role-gated but not consistently feature-gated, and several reports are derived client-side from order lists rather than tenant-safe aggregates. |

---

## 4. Recommended Roadmap

Sizing assumes one experienced full-stack engineer; S < 1 week, M 1-3 weeks, L 3-6 weeks, XL > 6 weeks. Estimates are order-of-magnitude and exclude country-specific tax/accounting sign-off.

### P0 - Commercial core and security hardening (0-3 months)

| # | Workstream | Size | Depends on |
|---|---|---|---|
| 1 | **Estimation & costing engine**: structured glass spec, sq m/sq ft units, material consumption/BOM, wastage/yield, configurable rate cards and cost components (labour, processing, tempering, lamination, IGU, packing, transport, installation, overhead), margin, discounts, tax, final amount. Company-configurable; no hardcoded formula. | XL | - |
| 2 | **Quotation domain**: quotation + line items, revisions, approval workflow, PDF, customer PO capture, quote-to-order conversion, amendment history. | L | 1 |
| 3 | **CRM depth**: contacts, classification, leads, enquiries, follow-ups, communication log, customer 360 history, documents. | L | - |
| 4 | **Document/attachment service**: storage abstraction, upload/download, entity links, virus/type/size controls; wire to customers, surveys, orders, packing, POD. | M | - |
| 5 | **Tenant isolation hardening**: `tenant_id` on child tables, RLS on procurement, remove permissive GUC fallback, isolation tests. | M | - |
| 6 | **Finance foundations**: invoice entity with configurable trigger (already modelled), AR/AP, receipts and allocation, credit/debit notes, tax configuration, project costing. **Validate accounting/tax design for target countries before release.** | XL | 2, 4 |

### P1 - Fulfilment completeness (3-6 months)

| # | Workstream | Size | Depends on |
|---|---|---|---|
| 7 | **Site survey & measurement**: scheduling, assignments, site/opening details, units, structured thickness/spec, drawings, revisions, verification, approval. | L | 3, 4 |
| 8 | **Dispatch module**: rack master/occupancy, labels, loading plans, vehicle assignment, delivery notes, delivery tracking, POD, exceptions. | L | 1, 4 |
| 9 | **Installation & project execution**: teams, assignments, progress, material consumption, site issues, snags, completion, handover. | L | 7, 4 |
| 10 | **Procurement completion**: requisitions, supplier quotes/comparison, GRN with batch capture, incoming inspection, supplier invoices, purchase returns; consume PO events. | L | 6, 5 |
| 11 | **Inventory completion**: warehouse/rack masters, processed-glass and finished-goods stock, valuation method, stock aging. | M/L | 8 |
| 12 | **Offline sync fixes**: correct job-card creation mapping, cached scan lookup, inventory auto-sync + idempotency keys, conflict merge/retry, logout purge. | M | - |
| 13 | **Feature-registry truth-up**: mark unimplemented features unavailable until shipped; fix interceptor route map (`/work-center-downtimes`, `/inventory`, `/scan`). | S | - |

### P2 - Planning, quality depth, analytics (6-9 months)

| # | Workstream | Size | Depends on |
|---|---|---|---|
| 14 | **Production planning**: scheduling/sequencing, capacity/load, priorities, order-level material availability/reservation. | L | 11 |
| 15 | **Configurable operation catalogue**: replace `StageEnum`/CHECK constraints with configurable operations, per-company capability profiles, routing by product/company. | M | 14 |
| 16 | **Quality depth**: incoming/in-process/final inspection templates, defect categories, NCR, formal release approval, scrap posting. | M/L | 10 |
| 17 | **Reporting expansion**: dispatch, project profitability, wastage/breakage, machine utilization/OEE, financial summaries; tenant-safe aggregates and feature gating. | M | 6, 8, 9 |
| 18 | **Subscription/licensing**: plans, seat limits, enforcement, renewal; replace dead `SubscriptionValidationService`. | S/M | 6 |
| 19 | **Docs refresh**: rewrite implementation guide, migration/security docs, and mark historical reports. | S | - |

---

## 5. Target Data Model Additions (high level)

| Domain | Tables to add |
|---|---|
| CRM | `customer_contacts`, `customer_classifications`, `leads`, `enquiries`, `follow_ups`, `customer_communications`, `attachments` |
| Sales | `quotations`, `quotation_items`, `quotation_revisions`, `quotation_approvals`, `customer_purchase_orders`, `order_amendments` |
| Survey | `site_surveys`, `survey_assignments`, `survey_openings`, `measurement_revisions`, `survey_verifications` |
| Estimation | `price_books`, `rate_cards`, `cost_components`, `tax_codes`, `product_costings`, `costing_lines` |
| Procurement | `purchase_requisitions`, `supplier_quotations`, `supplier_quotation_lines`, `goods_receipts`, `goods_receipt_lines`, `incoming_inspections`, `supplier_invoices`, `purchase_returns` |
| Inventory | `warehouses`, `racks`, `rack_slots`, `finished_goods_stock`, `processed_glass_stock`, `stock_valuations` |
| Planning | `production_schedules`, `capacity_calendars`, `operation_catalog`, `operation_capabilities`, `order_priorities` |
| Quality | `inspection_templates`, `inspection_template_items`, `defect_categories`, `non_conformance_reports`, `release_approvals` |
| Dispatch | `dispatch_orders`, `dispatch_lines`, `vehicles`, `loading_plans`, `delivery_notes`, `delivery_events`, `proofs_of_delivery` |
| Installation | `installation_jobs`, `installation_teams`, `installation_assignments`, `installation_progress`, `site_issues`, `snags`, `handovers` |
| Finance | `invoices`, `invoice_lines`, `receivables`, `payables`, `receipts`, `payment_allocations`, `credit_notes`, `debit_notes`, `tax_rates`, `project_costs` |
| Platform | `subscription_plans`, `tenant_subscription_usage` (replace dead `tenant_subscriptions`) |

---

## 6. Evidence Index

| Area | Key files |
|---|---|
| Module registry | `backend/java/src/main/java/com/project/modules/*/package-info.java` |
| Platform admin | `.../companymanagement/web/controller/PlatformAdminController.java`, `.../company/controller/CompanyAdminController.java` |
| Features | `.../featuremanagement/application/service/FeatureRegistryCatalog.java`, `FeatureAccessService.java`, `FeatureAndBoundaryInterceptor.java` |
| Sales / orders | `.../sales/application/service/OrderService.java`, `.../sales/web/controller/OrderController.java` |
| Production / QR | `.../production/application/service/ScanService.java`, `JobCardService.java`, `WorkflowService.java` |
| Inventory | `.../inventory/application/service/RawMaterialService.java`, `.../domain/model/MovementType.java`, `MaterialType.java` |
| Procurement | `.../procurement/application/service/ProcurementService.java`, `.../domain/model/PurchaseOrderEntity.java` |
| Quality | `.../qualitymanagement/application/service/QcService.java`, `.../domain/model/*` |
| Finance | `.../finance/application/service/FinanceService.java` |
| Migrations | `backend/java/src/main/resources/db/migration/V1__baseline.sql` ... `V12__*` |
| Web routes | `apps/web/src/app/router/router.tsx`, `apps/web/src/platform/navigation/navigation.ts` |
| Web modules | `apps/web/src/modules/{sales,production,inventory,procurement,quality,platform-admin,glass-engineering,reporting}` |
| Mobile sync | `apps/mobile/src/offline-sync/**`, `apps/mobile/src/database/schema.ts` |
| Contract | `contracts/openapi/openapi.json` (137 operations, 104 paths) |

---

## 7. Verification Notes

- Findings were derived from source inspection on 2026-11-27, not from documentation claims.
- Absence checks: searches for quotation/estimation/costing, invoice/receivable/payable/payment, survey/measurement/installation/dispatch/delivery/vehicle, and `MultipartFile`/`@RequestPart` returned no business implementations.
- The only pricing arithmetic in the UI is procurement line math (`orderedQty * unit_price`, display only) and cutting-optimizer geometry.
- The OpenAPI contract has no paths for quotations, estimation, surveys, dispatch, installation, or finance beyond `/finance/summary`.
- Row counts in the heatmap are capability rows from section 7; some spec bullets were split (e.g., sq ft vs sq m) and a few related bullets were merged.
