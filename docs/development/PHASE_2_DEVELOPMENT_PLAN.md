# Phase 2 Development Programme: Core ERP / MES Modules & Business Logic Enhancement

**Project:** Yasrah_PP  
**Target:** Global Glass Manufacturing ERP / MES Platform  
**Date:** 2026-11-29  
**Status:** In Progress

---

## 1. Phase 2 Scope & Objectives

Building directly upon the hardened, 100% verified Phase 1 foundation (217/217 tests passing across Web, Mobile, and Backend), Phase 2 evolves the platform into a commercial-grade Glass Manufacturing ERP/MES solution.

### Core Focus Areas:
1. **Glass MES & Cutting Optimization (7.8, 7.9, 7.10):**
   - Enhance the 2D MaxRects cutting optimizer with multi-stock sheet selection, Kerf allowance, edge trim margins, and cutting layout persistence.
   - Expand manufacturing execution tracking across specialized glass processes: Toughening/Tempering, Double Glazing / Insulating Glass (IGU with primary & secondary seal, spacer, argon gas), Laminating (PVB/EVA interlayer autoclaving), and CNC Polishing/Beveling.
   - Machine scheduling and shop-floor downtime telemetry integration.

2. **Inventory, Warehouse & Procurement (7.6, 7.7):**
   - Specialized glass raw material tracking (glass sheets by thickness/coating/dimensions, spacers, sealants, desiccant, corner keys, PVB film rolls).
   - Multi-warehouse, multi-rack storage allocation (`warehouse_racks`).
   - Material issue notes, scrap/breakage recording with reason codes, and automated replenishment alerts.
   - Complete procurement loop: Purchase Requisitions (PR) -> Purchase Orders (PO) -> Goods Receipt Notes (GRN) -> Stock Movement.

3. **Commercial Engine: CRM, Site Survey & Estimation (7.2, 7.3, 7.4, 7.5):**
   - CRM Leads, Enquiries, and Customer Communication Log.
   - Site Survey & Measurement capturing structured opening dimensions (width, height, thickness, glass type, location tag).
   - Glass Estimation & Costing engine: Area calculation (m² / sq.ft), material cost, process rate cards (tempering, lamination, polishing, hole drilling, cutout), waste factor, transport, overhead, and margin.
   - Quotation generation, revision history, customer approval, and direct 1-click conversion into Production Orders.

4. **Quality Management & Conformance Certification (7.11):**
   - Configurable QC inspection templates per station (Cutting, Edging, Tempering, Lamination, IGU, Final).
   - Defect logging with severity, photos, and Non-Conformance Reports (NCR).
   - Rework & hold disposition workflows.
   - Automated Certificate of Conformance (COC) PDF generation with digital verification signatures.

5. **Dispatch, Delivery & Installation Management (7.12, 7.13):**
   - Dispatch note generation with A-frame/stillages/rack assignment and vehicle details.
   - Proof of Delivery (POD) signature and note tracking.
   - Installation project management, site team assignment, milestone tracking, and snag list resolution.

6. **Financial Operations & Subscription Management (7.1, 7.14):**
   - Tax-compliant invoicing (VAT 5% GCC default with configurable tax rates).
   - Accounts Receivable / Accounts Payable records and GL journal entries.
   - Multi-company feature enablement and subscription tier licensing enforcement.

---

## 2. Implementation Work Breakdown & Verification Plan

| Module | Persistence / Backend | API & Contracts | Web & Mobile UI | Automated Test Verification |
|---|---|---|---|---|
| **Glass Cutting & MES** | `machines`, `production_schedules`, `operation_runs` | `/api/v1/production/*`, `/api/v1/cutting-patterns/*` | `CuttingOptimizationPage.tsx`, `ProductionPlanningPage.tsx` | Cutting algorithm unit tests, station routing tests |
| **Inventory & Procurement** | `raw_materials`, `warehouse_racks`, `purchase_orders` | `/api/v1/inventory/*`, `/api/v1/procurement/*` | `InventoryPage.tsx`, `WarehouseRacksPage.tsx`, `MaterialIssuePage.tsx` | Stock movement & FIFO valuation tests |
| **CRM & Estimation** | `crm_leads`, `crm_enquiries`, `estimations`, `quotations` | `/api/v1/crm/*`, `/api/v1/estimations/*`, `/api/v1/sales/*` | `CrmPage.tsx`, `EstimationPage.tsx`, `SalesManagementPage.tsx` | Pricing engine & area calculation unit tests |
| **Quality & Certification** | `qc_inspections`, `qc_defect_categories`, `rework_items` | `/api/v1/qc/*`, `/api/v1/orders/{id}/certificate` | `QCPage.tsx`, PDF viewer | PDFBox certificate generation & rework disposition tests |
| **Dispatch & Projects** | `dispatch_notes`, `projects`, `installation_tasks` | `/api/v1/dispatch/*`, `/api/v1/projects/*` | `DispatchPage.tsx`, `ProjectsPage.tsx` | E2E delivery & snag resolution tests |
| **Finance & Billing** | `invoices`, `payments`, `vat_returns`, `journal_entries` | `/api/v1/finance/*` | `FinancePage.tsx` | Invoice balance calculation & GL audit tests |
