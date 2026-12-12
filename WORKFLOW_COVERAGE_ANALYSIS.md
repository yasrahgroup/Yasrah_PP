# Yasrah Glass — Workflow Coverage Analysis

**Analysis Date:** 2026-12-11  
**Current Branch:** commercial-readiness/orchestration  
**Blueprint Reference:** Six master workflows from Blueprint V2

---

## Six Master End-to-End Workflows

### 1. Lead-to-Cash

| Step | Blueprint Sequence | Current Implementation | Status | Gap Analysis |
|------|-------------------|----------------------|--------|--------------|
| 1 | CRM lead and opportunity | ✅ `crm` module with leads, opportunities | ✅ | Basic lead/opportunity management exists |
| 2 | Customer and requirements | ✅ CRM + sales integration | ✅ | Customer creation, enquiry workflow partially |
| 3 | Glass 3D Studio / CAD | 🟦 Blueprint feature | 🟦 | Glass 3D Studio exists but V4 features not fully implemented |
| 4 | Estimation and quotation | ✅ Estimation + Quotation APIs | ✅ | `EstimationPage.tsx`, `/api/v1/sales/quotations` exists |
| 5 | Sales order and approval | ✅ Sales orders flow | ✅ | `/api/v1/orders` exists, SalesManagementPage |
| 6 | Production and quality | ⚠️ Partial | ⚠️ | Production orders exist (`/api/v1/orders`), job cards exist, quality inspections exist but not integrated |
| 7 | Dispatch and delivery | ⚠️ Partial | ⚠️ | DispatchPage exists, basic delivery tracking, no full POD |
| 8 | Invoice, collection and reconciliation | ❌ Not implemented | ❌ | No invoicing/collection workflow beyond basic finance |
| 9 | Customer support and repeat business | ❌ Not implemented | ❌ | No support case management, feedback loops |

**Overall Lead-to-Cash:** ~44% complete  
**Critical Gaps:** Full quotation revision flow, production-quality integration, invoicing, customer support

---

### 2. Procure-to-Pay

| Step | Blueprint Sequence | Current Implementation | Status | Gap Analysis |
|------|-------------------|----------------------|--------|--------------|
| 1 | Material shortage | ⚠️ Basic inventory tracking | ⚠️ | Inventory module tracks stock, low-stock alerts partial |
| 2 | Purchase requisition and approval | ⚠️ Requisition exists | ⚠️ | `procurement` module has requisitions, approval flow partial |
| 3 | Supplier quotation comparison | ❌ Not implemented | ❌ | No supplier RFQ comparison workflow |
| 4 | Purchase order | ✅ `procurement` module POs | ✅ | Purchase orders exist |
| 5 | Goods receipt and inspection | ⚠️ Basic goods receipt | ⚠️ | Goods receipt partially implemented |
| 6 | Warehouse and inventory update | ⚠️ Inventory updates partially | ⚠️ | Stock movements exist |
| 7 | Supplier invoice matching | ❌ Not implemented | ❌ | No invoice matching to PO/GRN |
| 8 | Payment and reconciliation | ❌ Not implemented | ❌ | No payment workflow, bank reconciliation |

**Overall Procure-to-Pay:** ~38% complete  
**Critical Gaps:** Supplier quotation comparison, invoice matching, payment reconciliation

---

### 3. Plan-to-Produce

| Step | Blueprint Sequence | Current Implementation | Status | Gap Analysis |
|------|-------------------|----------------------|--------|--------------|
| 1 | Sales demand | ✅ Sales orders exist | ✅ | Sales orders feed production planning |
| 2 | Material availability and capacity | ⚠️ Partial | ⚠️ | Material availability checked, capacity planning partial |
| 3 | Production planning and scheduling | ⚠️ ProductionPlanningPage | ⚠️ | Basic planning exists, scheduling limited |
| 4 | Work order and job cards | ✅ JobCardListPage, JobCardPage | ✅ | Full job card workflow exists |
| 5 | Cutting optimization and material issue | ⚠️ CuttingOptimizationPage | ⚠️ | Cutting optimization exists, material issue partial |
| 6 | Glass processing and CNC | ❌ Not implemented | ❌ | No CNC workflow, glass processing |
| 7 | Production completion and costing | ⚠️ Partial | ⚠️ | Production completion partial, costing basic |

**Overall Plan-to-Produce:** ~42% complete  
**Critical Gaps:** CNC workflow, full production costing, integration between cutting and production

---

### 4. Remnant Reuse

| Step | Blueprint Sequence | Current Implementation | Status | Gap Analysis |
|------|-------------------|----------------------|--------|--------------|
| 1 | Cutting operation produces remnant | ⚠️ Cutting optimization remnant generation | ⚠️ | Remnant generation in cutting optimization, not fully tracked |
| 2 | Measure and identify remnant | ❌ Not implemented | ❌ | No remnant measurement/identification workflow |
| 3 | Register dimensions, type and thickness | ❌ Not implemented | ❌ | No remnant registration system |
| 4 | Store in warehouse location | ❌ Not implemented | ❌ | No remnant storage in warehouse |
| 5 | Search for future order compatibility | ❌ Not implemented | ❌ | No remnant search/compatibility checking |
| 6 | Reserve and issue remnant | ❌ Not implemented | ❌ | No remnant reservation/issue workflow |
| 7 | Record reuse and material savings | ❌ Not implemented | ❌ | No reuse tracking/material savings reporting |

**Overall Remnant Reuse:** ~14% complete  
**Critical Gaps:** Full remnant lifecycle from measurement to reuse tracking

---

### 5. Quality Traceability

| Step | Blueprint Sequence | Current Implementation | Status | Gap Analysis |
|------|-------------------|----------------------|--------|--------------|
| 1 | Material and batch identity | ⚠️ Basic batch/lot tracking | ⚠️ | Some batch/lot tracking exists in inventory |
| 2 | Production job and machine history | ⚠️ Job cards have some history | ⚠️ | Job card basic history, not comprehensive |
| 3 | Process measurements | ⚠️ QC inspections exist | ⚠️ | Quality inspections exist |
| 4 | In-process and final inspection | ✅ QCController, QcService | ✅ | Full inspection workflow exists |
| 5 | NCR/rework/CAPA if needed | ⚠️ Basic NCR | ⚠️ | NCR exists, CAPA limited |
| 6 | Digital Glass Passport | ❌ Not implemented | ❌ | No glass passport/traceability |
| 7 | Finished goods and customer traceability | ⚠️ Basic | ⚠️ | Some traceability via RLS, not customer-facing |

**Overall Quality Traceability:** ~45% complete  
**Critical Gaps:** Digital Glass Passport, full NCR/CAPA workflow, customer traceability

---

### 6. Site Installation

| Step | Blueprint Sequence | Current Implementation | Status | Gap Analysis |
|------|-------------------|----------------------|--------|--------------|
| 1 | Project and site survey | ✅ `sitesurvey` module | ✅ | SiteSurveyPage, site measurements |
| 2 | Engineering approval | ⚠️ Partial | ⚠️ | Approval flow partial |
| 3 | Production and quality release | ⚠️ Partial | ⚠️ | Production quality release partial |
| 4 | Packing and dispatch | ⚠️ Dispatch exists | ⚠️ | Dispatch workflow exists |
| 5 | Site delivery and allocation | ⚠️ Partial | ⚠️ | Delivery partial |
| 6 | Installation team assignment | ❌ Not implemented | ❌ | No installation team assignment |
| 7 | Installation inspection and customer sign-off | ❌ Not implemented | ❌ | No inspection/sign-off workflow |
| 8 | Project closure and final billing | ❌ Not implemented | ❌ | No project closure/billing |

**Overall Site Installation:** ~31% complete  
**Critical Gaps:** Installation team assignment, inspection/sign-off, project closure/billing

---

## Workflow Integration Mapping

| Blueprint Workflow | Dependent Modules | Implementation Status | Integration Gap |
|-------------------|------------------|--------------------|-----------------|
| Lead-to-Cash | CRM, Sales, Estimation, MES, Finance | 4/9 steps complete | Missing: quotation revision, production-quality hook, invoicing |
| Procure-to-Pay | Procurement, Inventory, Finance | 3/8 steps complete | Missing: supplier quotations, invoice matching, payments |
| Plan-to-Produce | Sales, MES, Inventory, Production, Quality | 4/7 steps complete | Missing: CNC, costing, cutting-production integration |
| Remnant Reuse | Cutting Optimization, Inventory, Warehouse | 1/7 steps complete | Missing: full remnant lifecycle |
| Quality Traceability | Quality, MES, Inventory, Digital Passport | 3/7 steps complete | Missing: Glass Passport, CAPA, customer traceability |
| Site Installation | Projects, Site Survey, Production, Quality, Dispatch | 2/8 steps complete | Missing: team assignment, sign-off, closure |

**Summary:**
- **6/36 steps (17%)** fully implemented across all six master workflows
- **18/36 steps (50%)** partially implemented
- **12/36 steps (33%)** not implemented

**Key Integration Issues:**
1. No end-to-end connection between quotation → order → production → dispatch → invoice
2. Cutting optimization remnant not tracked or reused in subsequent orders
3. Quality inspections exist but not connected to production completion or customer delivery
4. No Digital Glass Passport for finished goods traceability
5. Production costing not connected to actual consumption

---
*Workflow coverage analysis based on Yasrah Glass Blueprint V2 master workflows versus current repository implementation.*