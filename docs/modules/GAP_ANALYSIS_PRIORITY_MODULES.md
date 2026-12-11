# Gap Analysis: Priority Modules vs Current Implementation

## Overview
This document compares the 15-module Glass ERP specification against the current implementation in the codebase, focusing on the 4 priority modules selected:
1. **Site Survey & Measurement (7.4)**
2. **Estimation & Costing (7.5)**
3. **Procurement (7.6)** - PARTIAL
4. **Inventory & Warehouse (7.7)** - PARTIAL

---

## 1. Site Survey & Measurement (7.4)

### Specification Requirements
| Feature | Required | Current Status |
|---------|----------|----------------|
| Survey scheduling | ✅ | ❌ NOT IMPLEMENTED |
| Survey assignments | ✅ | ❌ NOT IMPLEMENTED |
| Site details capture | ✅ | ❌ NOT IMPLEMENTED |
| Opening measurements (width, height) | ✅ | ❌ NOT IMPLEMENTED |
| Measurement units | ✅ | ❌ NOT IMPLEMENTED |
| Glass thickness | ✅ | ❌ NOT IMPLEMENTED |
| Glass specifications | ✅ | ❌ NOT IMPLEMENTED |
| Drawings and attachments | ✅ | ❌ NOT IMPLEMENTED |
| Measurement revisions | ✅ | ❌ NOT IMPLEMENTED |
| Site verification | ✅ | ❌ NOT IMPLEMENTED |
| Approval workflow | ✅ | ❌ NOT IMPLEMENTED |

### Backend Implementation
- **Module exists**: ❌ No `site-survey` or `survey` module in backend
- **Database tables**: ❌ No survey-related tables in Flyway migrations
- **API endpoints**: ❌ None

### Frontend Implementation
- **Module exists**: ❌ No `site-survey` module in `apps/web/src/modules/`
- **Mobile**: ❌ No survey screens in mobile app

### Gap: **COMPLETELY MISSING** - Requires full new module implementation

---

## 2. Estimation & Costing (7.5)

### Specification Requirements
| Feature | Required | Current Status |
|---------|----------|----------------|
| Glass area calculation | ✅ | ❌ NOT IMPLEMENTED |
| Square-foot calculation | ✅ | ❌ NOT IMPLEMENTED |
| Square-metre calculation | ✅ | ❌ NOT IMPLEMENTED |
| Glass thickness | ✅ | ❌ NOT IMPLEMENTED |
| Glass type | ✅ | ❌ NOT IMPLEMENTED |
| Sheet dimensions | ✅ | ❌ NOT IMPLEMENTED |
| Material consumption | ✅ | ❌ NOT IMPLEMENTED |
| Wastage | ✅ | ❌ NOT IMPLEMENTED |
| Yield | ✅ | ❌ NOT IMPLEMENTED |
| Cutting optimization | ✅ | ❌ NOT IMPLEMENTED |
| Labour cost | ✅ | ❌ NOT IMPLEMENTED |
| Processing cost | ✅ | ❌ NOT IMPLEMENTED |
| Tempering cost | ✅ | ❌ NOT IMPLEMENTED |
| Lamination cost | ✅ | ❌ NOT IMPLEMENTED |
| IGU cost | ✅ | ❌ NOT IMPLEMENTED |
| Packing cost | ✅ | ❌ NOT IMPLEMENTED |
| Transport cost | ✅ | ❌ NOT IMPLEMENTED |
| Installation cost | ✅ | ❌ NOT IMPLEMENTED |
| Overheads | ✅ | ❌ NOT IMPLEMENTED |
| Profit margin | ✅ | ❌ NOT IMPLEMENTED |
| Discounts | ✅ | ❌ NOT IMPLEMENTED |
| Tax | ✅ | ❌ NOT IMPLEMENTED |
| Final quotation amount | ✅ | ❌ NOT IMPLEMENTED |
| Configurable pricing formulas | ✅ | ❌ NOT IMPLEMENTED |

### Existing Related Implementation
- **Glass Engineering Module** (`glassengineering`): Has `ProductEntity` with `routing_stages` JSONB and `lites_per_unit`
- **Glass Cutting Patterns**: `GlassCuttingPatternEntity` and `GlassCuttingPatternPartEntity` exist for cutting optimization
- **Raw Materials**: `RawMaterialEntity` has thickness, width, height, unit_cost

### Backend Implementation
- **Module exists**: ❌ No `estimation` or `costing` module
- **Database tables**: ❌ No estimation/costing tables
- **API endpoints**: ❌ None

### Frontend Implementation
- **Module exists**: ❌ No `estimation` module

### Gap: **MOSTLY MISSING** - Core estimation engine missing, but glass cutting patterns and raw materials exist as foundation

---

## 3. Procurement (7.6) - PARTIAL IMPLEMENTATION

### Specification Requirements vs Current Status

| Feature | Spec Requirement | Current Implementation |
|---------|------------------|------------------------|
| Supplier master | ✅ | ✅ **IMPLEMENTED** - `SupplierEntity`, `SupplierRepository`, CRUD API |
| Purchase requisitions | ✅ | ❌ **MISSING** - No requisition workflow |
| Supplier quotations | ✅ | ❌ **MISSING** - No quotation comparison |
| Supplier comparisons | ✅ | ❌ **MISSING** |
| Purchase orders | ✅ | ✅ **IMPLEMENTED** - `PurchaseOrderEntity`, `PurchaseOrderItemEntity`, status workflow (DRAFT->SUBMITTED->APPROVED->RECEIVED->CANCELLED) |
| Approval workflows | ✅ | ✅ **PARTIAL** - Status transitions exist, but no multi-level approval |
| Goods receipt | ✅ | ❌ **MISSING** - No GRN (Goods Receipt Note) |
| Incoming inspection | ✅ | ❌ **MISSING** - No inspection at receipt |
| Supplier invoices | ✅ | ❌ **MISSING** - No invoice matching (3-way match) |
| Purchase returns | ✅ | ❌ **MISSING** |

### Current Backend Implementation
- **Module**: `com.project.modules.procurement` - Fully structured with domain, application, infrastructure, web layers
- **Database**: V7 migration creates `suppliers`, `purchase_orders`, `purchase_order_items` with tenant isolation
- **API**: `/api/v1/procurement/**` via `ProcurementController`
- **Frontend**: `ProcurementPage.tsx` exists

### Gap: **~40% IMPLEMENTED** - Core PO flow exists, but requisition, quotation, receipt, inspection, invoice matching, returns missing

---

## 4. Inventory & Warehouse (7.7) - PARTIAL IMPLEMENTATION

### Specification Requirements vs Current Status

| Feature | Spec Requirement | Current Implementation |
|---------|------------------|------------------------|
| Raw glass sheets | ✅ | ✅ **IMPLEMENTED** - `RawMaterialEntity` with material_type, dimensions, thickness |
| Processed glass | ✅ | ❌ **MISSING** - No semi-finished/processed glass tracking |
| Finished goods | ✅ | ❌ **MISSING** - No finished goods inventory |
| Accessories | ✅ | ❌ **MISSING** |
| Spacers | ✅ | ❌ **MISSING** (could be raw material type) |
| Sealants | ✅ | ❌ **MISSING** (could be raw material type) |
| Aluminium profiles | ✅ | ❌ **MISSING** |
| Consumables | ✅ | ❌ **MISSING** |
| Warehouse management | ✅ | ❌ **MISSING** - Only single `location` field on stock |
| Rack and location management | ✅ | ❌ **MISSING** |
| Batch and lot tracking | ✅ | ✅ **PARTIAL** - `batch_no` on `raw_material_stock` and `raw_material_movements` |
| Stock reservations | ✅ | ✅ **PARTIAL** - `quantity_reserved`, `quantity_available` fields exist |
| Stock transfers | ✅ | ❌ **MISSING** - No inter-location transfer |
| Stock adjustments | ✅ | ❌ **MISSING** - No adjustment reason codes |
| Material issue and return | ✅ | ❌ **MISSING** - No issue/return to production |
| Scrap and breakage | ✅ | ❌ **MISSING** - No scrap tracking |
| Stock valuation | ✅ | ❌ **MISSING** - No valuation methods (FIFO, weighted avg) |

### Current Backend Implementation
- **Module**: `com.project.modules.inventory` - Has `RawMaterialEntity`, `RawMaterialStockEntity`, `RawMaterialMovementEntity`, `PackingBatchEntity`
- **Database**: V1 baseline has `raw_materials`, `raw_material_stock`, `raw_material_movements`, `packing_batches`
- **API**: `RawMaterialController`, `PackingController`
- **Frontend**: Basic inventory pages exist
- **Mobile**: Full offline-capable inventory module with SQLite sync

### Gap: **~35% IMPLEMENTED** - Strong raw material foundation, but missing processed goods, finished goods, warehouse/location management, transfers, adjustments, issue/return, scrap, valuation

---

## Summary: Implementation Priority

| Module | Completion | Effort Estimate | Dependencies |
|--------|------------|-----------------|--------------|
| Site Survey & Measurement | 0% | **Large** (3-4 weeks) | None |
| Estimation & Costing | 10% (foundation exists) | **Large** (4-5 weeks) | Glass Engineering, Raw Materials |
| Procurement | 40% | **Medium** (2-3 weeks) | Supplier master exists |
| Inventory & Warehouse | 35% | **Medium-Large** (3-4 weeks) | Raw materials exist |

### Recommended Implementation Order
1. **Procurement Completion** (2-3 weeks) - Quick wins, completes PO-to-receipt flow
2. **Inventory & Warehouse Enhancement** (3-4 weeks) - Builds on raw materials, needed for production
3. **Estimation & Costing** (4-5 weeks) - Needs inventory costs, glass cutting data
4. **Site Survey & Measurement** (3-4 weeks) - Standalone, feeds into estimation/sales

---

## Database Migration Requirements

### New Tables Needed

#### Site Survey & Measurement
- `site_surveys` - Survey header (customer, project, status, scheduled_date, assigned_to)
- `survey_openings` - Individual openings (width, height, thickness, glass_spec, drawing_ref)
- `survey_measurements` - Measurement revisions with versioning
- `survey_approvals` - Approval workflow steps
- `survey_attachments` - Drawings, photos, documents

#### Estimation & Costing
- `estimations` - Estimation header (customer, project, status, version)
- `estimation_line_items` - Line items with calculations
- `cost_templates` - Configurable cost formulas per company
- `cutting_optimization_runs` - Optimization results
- `quotation_versions` - Quotation revision history

#### Procurement (Missing)
- `purchase_requisitions` - Requisition header/lines
- `supplier_quotations` - Supplier quotes for comparison
- `goods_receipt_notes` - GRN header/lines
- `incoming_inspections` - Inspection at receipt
- `supplier_invoices` - Invoice matching
- `purchase_returns` - Return to supplier

#### Inventory & Warehouse (Missing)
- `warehouses` - Warehouse master
- `warehouse_locations` - Rack/bin locations
- `processed_glass_stock` - Semi-finished glass
- `finished_goods_stock` - Finished products
- `stock_transfers` - Inter-location transfers
- `stock_adjustments` - Adjustments with reason codes
- `material_issues` - Issue to production
- `material_returns` - Return from production
- `scrap_breakage` - Scrap/breakage tracking
- `stock_valuation_layers` - FIFO/weighted avg layers

---

## Frontend Module Structure Needed

Each new module should follow the existing pattern:
```
apps/web/src/modules/{module-name}/
├── api/           # API client functions
├── components/    # Reusable components
├── hooks/         # React Query hooks
├── pages/         # Page components
├── permissions/   # Permission checks
├── queries/       # React Query keys
├── routes/        # Route constants
├── types/         # TypeScript types
└── index.ts       # Barrel export
```

Mobile modules follow:
```
apps/mobile/src/modules/{module-name}/
├── api/
├── components/
├── hooks/
├── repositories/  # SQLite repositories
├── screens/
├── routes/
├── types/
└── index.ts
```
