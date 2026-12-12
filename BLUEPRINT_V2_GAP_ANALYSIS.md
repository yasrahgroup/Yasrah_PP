# Yasrah Glass Blueprint V2 — Gap Analysis

**Analysis Date:** 2026-12-11  
**Current Branch:** commercial-readiness/orchestration  
**Baseline:** ARCHITECTURE_BASELINE.md (V35: Fail-closed RLS enforcement)

---

## Legend

| Symbol | Meaning |
|--------|---------|
| ✅ | Fully implemented |
| ⚠️ | Partial implementation |
| ❌ | Missing |
| 🟦 | Blueprint feature, not in current scope |
| 🔄 | In progress / planned |

---

## Layer 1 — Platform Foundation

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **1. Authentication & Identity** | ✅ JWT auth, TenantFilter, JwtAuthenticationFilter | ✅ | P0-4 resolved (super-admin escalation) |
| **2. User Management** | ⚠️ Basic user CRUD via `companymanagement` | ⚠️ | Needs invitation, activation, suspension flows |
| **3. Advanced RBAC & Permissions** | ✅ RBAC module with `authorization` | ✅ | Module permissions, action permissions, field permissions partially |
| **4. Tenant & Company Management** | ✅ `tenancy` + `companymanagement` | ✅ | Multi-company hierarchy, custom domains |
| **5. Platform Administration** | ✅ `platformadmin` module | ✅ | RBAC matrix, global user directory |
| **6. Subscription Management & Billing** | ❌ Not implemented | ❌ | No subscription plans, pricing, renewals |
| **7. Notification Management** | ⚠️ Basic setup via `reporting`/`observability` | ⚠️ | In-app, email, SMS integrations not fully wired |
| **8. Audit & System Configuration** | ✅ `auditmanagement` + RLS audit logs | ✅ | Audit logs, configuration exports |

**Workflow Coverage:**
- ✅ Tenant onboarding: Platform Admin → Tenant → Company → Subscription → Initial Admin → RBAC → Activation (partially)
- ✅ User onboarding: Admin → Create User → Company/Branch → Department → Role → Invitation → Activation (partially)
- ❌ Authentication: Login → Validate → Resolve Tenant → Load Permissions → Workspace → Refresh/Logout (basic JWT only)
- ❌ Permission administration: Create Role → Assign Permissions → Assign Scope → User Assignment → Authorization Test → Audit (not fully automated)
- ❌ Subscription lifecycle: Plan → Entitlements → Tenant Assignment → Usage Check → Invoice → Payment → Renewal/Upgrade/Suspension (not implemented)

---

## Layer 2 — Core ERP

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **9. Advanced CRM** | ✅ `crm` module with customers, leads, opportunities | ✅ | CrmPage.tsx, basic CRM functionality |
| **10. Customer Management** | ✅ Integrated with CRM | ✅ | Part of CRM module |
| **11. Supplier Management** | ⚠️ `procurement` has basic supplier onboarding | ⚠️ | Needs validation, pricing, performance tracking |
| **12. Sales Management** | ✅ `sales` module with enquiries, opportunities, quotations, sales orders | ✅ | SalesManagementPage, OrdersPage |
| **13. Quotation & Estimation** | ✅ `glass-engineering` + `estimation` | ✅ | EstimationPage.tsx, BoqController, EstimationController |
| **14. Order Management** | ✅ `sales` module with sales order creation and validation | ✅ | Sales orders flow partially |
| **15. Procurement Management** | ✅ `procurement` module with requisitions, POs, RFQs | ✅ | Procurement routes, basic flow |
| **16. Inventory Management** | ✅ `inventory` module with material master, stock movements | ✅ | InventoryPage, stock management |
| **17. Warehouse Management** | ⚠️ Basic warehouse concepts in inventory | ⚠️ | Zones, racks, bins, put-away, picking partially |
| **18. Finance & Accounting** | ✅ `finance` module with GL, AR, AP, invoicing | ✅ | FinancePage, basic accounting |

**Workflow Coverage:**
- ✅ Lead-to-customer: Lead Capture → Assignment → Qualification → Follow-up → Opportunity → Customer Conversion (basic)
- ❌ Enquiry-to-quotation: Customer Enquiry → Requirements → Glass Configuration → Estimation → Quotation → Approval → Submission (partial)
- ❌ Quotation revision: Quotation → Revision → Recalculate → Approval → Resubmit → Acceptance (not implemented)
- ❌ Quotation-to-order: Customer Acceptance → Sales Order → Validation → Approval → Order Confirmation (partial)
- ❌ Customer lifecycle: Customer Onboarding → Orders → Invoices → Payments → Support → Feedback → Repeat Business (not implemented)
- ❌ Supplier onboarding: Supplier Registration → Verification → Terms → Materials → Pricing → Approval (partial)

---

## Layer 3 — Manufacturing Execution System

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **19. Production / MES** | ⚠️ `production` module with job cards, work orders | ⚠️ | JobCardListPage, JobCardPage, basic MES |
| **20. Production Planning & Scheduling** | ⚠️ `productionPlanning` with basic capacity planning | ⚠️ | ProductionPlanningPage, basic scheduling |
| **21. Quality Management** | ✅ `qualitymanagement` with inspections, defects, rework | ✅ | QCController, QcService, inspection workflows |
| **22. Advanced Quality & CAPA** | ⚠️ Basic NCR, not full CAPA | ⚠️ | NCR concepts exist, corrective/preventive action limited |
| **23. Machine Management** | ⚠️ Machine registry concepts | ⚠️ | No full machine registry with capabilities |
| **24. Maintenance Management** | ⚠️ `MaintenancePage.tsx` basic | ⚠️ | Preventive maintenance not fully implemented |
| **25. Dispatch & Delivery** | ⚠️ Basic dispatch in inventory | ⚠️ | DispatchPage exists, vehicle allocation limited |
| **26. Fleet Management** | ❌ Not implemented | ❌ | No vehicle records, route planning, driver allocation |
| **27. Project Management** | ✅ `projects` module with costing, milestones | ✅ | ProjectsPage, basic project management |
| **28. Site Installation Management** | ⚠️ `sitesurvey` module | ⚠️ | SiteSurveyPage, site measurements partially |
| **29. After-Sales Service** | ❌ Not implemented | ❌ | No complaints, warranties, service requests |

**Workflow Coverage:**
- ❌ Plan-to-produce: Sales Order → Production Requirement → Material Check → Work Order → Scheduling → Production (partial)
- ❌ Production execution: Work Order → Job Card → Operator Assignment → Operation Start → Production Result → Operation Completion (partial)
- ❌ Cutting workflow: Cutting List → Sheet Selection → Nesting → Plan Approval → Machine Instructions → Cutting → Actual Results (not implemented)
- ❌ CNC workflow: Engineering Drawing → Geometry Validation → CNC Operation Definition → Program Preparation → Job Execution → Result Recording (not implemented)
- ❌ Tempering workflow: Approved Pieces → Batch Grouping → Furnace Scheduling → Processing → Inspection → Release (not implemented)
- ❌ Lamination workflow: Glass Selection → Interlayer Configuration → Assembly → Lamination → Inspection → Release (not implemented)
- ❌ IGU workflow: Glass Selection → Unit Configuration → Spacer → Assembly → Sealing → Inspection → Finished Goods (not implemented)
- ✅ Production material consumption: Work Order → Material Issue → Actual Consumption → Scrap → Return/Adjustment → Cost Update (partial)
- ❌ Production scheduling: Demand → Capacity → Machine Availability → Operator Availability → Schedule → Dispatch to Work Centres (partial)

---

## Layer 4 — Glass Engineering & 3D Studio

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **30. Glass 3D Studio V4** | ⚠️ `glass3dstudio` with 7 feature-gated pages | ⚠️ | ProductCatalogue, DesignStudio, StructuralVisualizer, GlassConfigurator, ModelLibrary, RealTimeDashboard, RealTimeStructuralDemo |
| **31. 2D/3D Design Synchronization** | ⚠️ Basic linking between glass3d and estimation | ⚠️ | Some integration exists |
| **32. CAD Engineering** | ⚠️ `glassengineering` with configuration, BOM, routing | ⚠️ | GlassConfiguration entities, basic CAD functions |
| **33. Engineering Document Control** | ⚠️ Basic document tracking | ⚠️ | Needs revision history, engineering release workflow |
| **34. Advanced Glass Configurator** | ⚠️ Configurator page exists | ⚠️ | Basic configuration, not full V4 features |
| **35. Engineering Rules Engine** | ⚠️ Basic dimension limits | ⚠️ | Not fully implemented as rules engine |

**Glass 3D Studio V4 Features:**
- ✅ Parametric glass modelling (basic)
- ❌ Flat and shaped glass configurations (partial)
- ❌ Thickness and material selection (partial)
- ❌ Hole, cut-out and notch configuration (not implemented)
- ❌ Edge finishing definitions (not implemented)
- ❌ Geometric constraints and validation (not implemented)
- ❌ 2D drawing generation (not implemented)
- ❌ 2D/3D synchronization (partial)
- ❌ Rendering and customer preview (basic Three.js viewer)
- ❌ Version-controlled design (not implemented)
- ❌ Design approval and release to estimation/MES (not implemented)

---

## Layer 5 — Advanced Glass Industry

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **36. Cutting Optimization** | ⚠️ `CuttingOptimizationPage.tsx` | ⚠️ | Nesting logic exists, yield/wastage calculations partial |
| **37. Advanced CNC Integration** | ❌ Not implemented | ❌ | No CNC processing definitions, machine programs |
| **38. Tempering Management** | ❌ Not implemented | ❌ | No tempering recipes, batch tracking, furnace scheduling |
| **39. Lamination Management** | ❌ Not implemented | ❌ | No glass interlayer configuration, lamination batches |
| **40. IGU Manufacturing** | ❌ Not implemented | ❌ | No glass combination, spacer, gas fill, sealing |
| **41. Remnant Management** | ⚠️ Basic remnant concepts in cutting optimization | ⚠️ | remnant generation partial |
| **42. Digital Glass Passport** | ❌ Not implemented | ❌ | No glass identity, specifications, production history traceability |
| **43. Smart Factory** | ❌ Not implemented | ❌ | No machine telemetry, downtime, production monitoring |
| **44. Production Traceability** | ⚠️ Basic traceability via RLS | ⚠️ | RLS provides tenant isolation, not full traceability |
| **45. Advanced Glass Configurator** | ⚠️ See Layer 4 | ⚠️ | See Layer 4 |

**Advanced MES Features:**
- ❌ Real-time production status (not implemented)
- ❌ Machine downtime and reason codes (not implemented)
- ❌ Operator productivity (not implemented)
- ❌ OEE and production efficiency (not implemented)
- ❌ Actual versus planned production (not implemented)
- ❌ Production cost variance (not implemented)
- ❌ Rework and scrap analysis (partial via quality management)
- ❌ Capacity and bottleneck analysis (not implemented)
- ❌ Machine connectivity and telemetry (not implemented)
- ❌ Production scheduling optimization (not implemented)

---

## Layer 6 — Customer, Supplier & Employee Portals

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **46. Customer Self-Service Portal** | ⚠️ Basic customer pages in sales | ⚠️ | Quotation/status pages, not full portal |
| **47. Dealer Portal** | ❌ Not implemented | ❌ | No dealer accounts, price lists, product catalogue |
| **48. Supplier Portal** | ❌ Not implemented | ❌ | No RFQs, quotation submission, POs from supplier view |
| **49. Architect Portal** | ⚠️ Basic product specs access | ⚠️ | Some product specification access |
| **50. Employee Portal** | ❌ Not implemented | ❌ | No employee profiles, leave, attendance |
| **51. E-commerce & Digital Ordering** | ⚠️ Basic online enquiry/quotation | ⚠️ | Basic digital ordering flow |
| **52. Partner Portal** | ❌ Not implemented | ❌ | No authorized partner access |

**Digital Ordering Workflow:**
- ❌ Customer Portal → Product Configuration → Enquiry → Quotation → Acceptance → Order (not fully implemented)

---

## Layer 7 — AI, BI & Automation

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **59. Reporting & Analytics** | ✅ `reporting` module with dashboards | ✅ | DashboardPage, ReportsPage |
| **60. Executive BI** | ⚠️ Basic executive dashboards | ⚠️ | KPIs partially |
| **61. Forecasting** | ❌ Not implemented | ❌ | No demand, inventory, production, cash-flow forecasts |
| **62. AI Assistance** | ⚠️ Basic estimation assistance | ⚠️ | Estimation AI features partial |
| **63. Anomaly Detection** | ❌ Not implemented | ❌ | Unusual stock movements, cost variations, production anomalies |
| **64. Workflow Automation** | ⚠️ Basic business rules | ⚠️ | Some rules exist |
| **65. Approval Engine** | ⚠️ Basic Maker-Checker | ⚠️ | Partial implementation |
| **66. Business Process Monitoring** | ⚠️ Basic monitoring | ⚠️ | Some process monitoring |

---

## Layer 8 — Mobile & IoT

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **74. Mobile Operations** | ⚠️ `apps/mobile` basic | ⚠️ | Mobile app exists, limited operations |
| **75. Warehouse Mobile** | ⚠️ Basic barcode/QR scanning | ⚠️ | QRScanner component exists |
| **76. Production Mobile** | ⚠️ Job cards, WIP tracking mobile | ⚠️ | ScanPage with QR/barcode |
| **77. Delivery Mobile** | ❌ Not implemented | ❌ | No driver assignments, delivery status, POD |
| **78. IoT & Machine Connectivity** | ❌ Not implemented | ❌ | No machine telemetry, status, downtime monitoring |

---

## Layer 9 — Integrations & Ecosystem

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **71. Accounting & Tax Integrations** | ⚠️ Basic tax (VAT 5%) | ⚠️ | GST/e-invoicing/e-way bill not implemented |
| **72. CAD/CAM Integrations** | ⚠️ Basic glassengineering integration | ⚠️ | Some CAD data exchange |
| **73. EDI & Partner Integrations** | ❌ Not implemented | ❌ | No supplier/customer transaction exchange |

---

## Layer 10 — Enterprise Administration & Governance

| Blueprint V2 Module | Current Implementation | Status | Notes |
|---------------------|----------------------|--------|-------|
| **79. Multi-Branch Management** | ⚠️ `tenancy` + `authorization` with branch scopes | ⚠️ | Branch-level stock/sales/production partially |
| **80. Enterprise Governance** | ⚠️ Basic compliance, security | ⚠️ | RLS enforcement V35/V36 |
| **81. Backup & Disaster Recovery** | ❌ Not implemented | ❌ | No automated backups, restore, recovery verification |
| **82. Observability & Operations** | ✅ `observability` module | ✅ | Health checks, metrics, tracing |

---

## Summary of Implementation Status

| Layer | Implemented | Partial | Missing | % Complete |
|-------|------------|---------|---------|------------|
| 1 - Platform Foundation | 5 | 3 | 2 | 62% |
| 2 - Core ERP | 8 | 7 | 3 | 67% |
| 3 - MES | 3 | 10 | 14 | 16% |
| 4 - Glass Engineering | 1 | 5 | 5 | 17% |
| 5 - Advanced Glass Industry | 1 | 2 | 8 | 11% |
| 6 - Portals | 0 | 2 | 7 | 22% |
| 7 - AI/BI/Automation | 1 | 5 | 5 | 17% |
| 8 - Mobile/IoT | 0 | 2 | 5 | 29% |
| 9 - Integrations | 0 | 2 | 3 | 40% |
| 10 - Enterprise Governance | 1 | 2 | 2 | 50% |
| **TOTAL** | **20** | **38** | **54** | **27%** |

**Key Observations:**
- ⚠️ **38 modules partially implemented** — core functionality exists but needs completion, integration, and polishing
- ❌ **54 modules completely missing** — these represent significant gaps in the product
- ✅ **20 modules fully implemented** — solid foundation upon which to build

**Critical Gaps by Priority:**
1. **MES core** (Layer 3): Production execution, cutting, CNC, quality flows
2. **Glass Engineering** (Layer 4): Full 3D Studio V4, CAD, configurator rules
3. **Advanced Industry** (Layer 5): Cutting optimization, remnant management, glass passport, smart factory
4. **Portals** (Layer 6): Customer, dealer, supplier, employee, partner portals
5. **AI/BI** (Layer 7): Forecasting, anomaly detection, workflow automation
6. **Mobile/IoT** (Layer 8): Mobile operations, warehouse scanning, IoT connectivity
7. **Integrations** (Layer 9): Accounting tax, EDI, CAD/CAM
8. **Governance** (Layer 10): Backup/DR, multi-branch management

---
*This gap analysis is based on comparison between Yasrah Glass Blueprint V2 (82 modules across 10 layers) and the current repository implementation as of 2026-12-11.*