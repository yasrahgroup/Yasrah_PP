# Remediation Dependency Graph - Yasrah Glass ERP/MES 2.0

**Generated:** 2026-12-11  
**Phase:** 0 — Baseline and Stabilization  
**Purpose**: Visualize feature and module dependencies to enable correct remediation sequencing

---

## Overview

This graph represents the dependency relationships between features, modules, and business workflows in the Yasrah Glass ERP/MES 2.0 platform. It is derived from the FEATURE_REGISTRY.md and Module Dependency Graph (ARCHITECTURE_BASELINE.md).

The graph confirms that the module dependency graph is a **DAG (Directed Acyclic Graph)**, but feature workflows create cross-module dependencies that must be resolved during remediation.

---

## A. Module Dependency DAG (from Architecture Baseline)

```
Root Modules (no incoming deps):
├── tenancy           ← foundation, no incoming application-module deps
├── observability     ← infrastructure foundation  
└── authorization     ← RBAC framework

Intermediate Modules (depend on root):
├── tenancy::api                          ← all tenant-aware modules
├── authorization::application            ← all RBAC/authorization modules
└── featuremanagement::application        ← feature gating modules

Specialized Modules (depend on intermediate):
├── procurement        ← allowed: tenancy, authorization, featuremanagement, auditmanagement, platformsettings, security, identity
├── reporting          ← allowed: tenancy, security, identity, auditmanagement, featuremanagement
├── featuremanagement  ← allowed: tenancy, authorization, auditmanagement
├── sales              ← depends on crm, estimation, glassengineering
├── crm                ← depends on featuremanagement, authorization
├── finance            ← depends on reporting, subscriptionmanagement
├── glassengineering   ← depends on tenancy, authorization
├── glass3dstudio      ← depends on glassengineering, featuremanagement
├── platformadmin      ← depends on authorization, tenancy
├── subscriptionmanagement ← depends on tenancy, featuremanagement
├── observability      ← infrastructure foundation
├── sitesurvey         ← depends on projects, tenancy
└── companymanagement  ← depends on tenancy, featuremanagement
```

### Confirmed Boundary Violations (Explicit allowedDependencies)

| Module | Dependent Modules (allowed) |
|--------|---------------------------|
| **procurement** | `tenancy::api`, `authorization::application`, `featuremanagement::application`, `auditmanagement::application`, `platformsettings::domain`, `security::api`, `identity::domain` |
| **reporting** | `tenancy::api`, `security::application`, `identity::domain`, `auditmanagement::application`, `featuremanagement::application` |
| **featuremanagement** | `tenancy::api`, `authorization::application`, `auditmanagement::application` |

### Circular Dependencies

- **NONE OBSERVED** — module dependency graph is acyclic

---

## B. Feature Dependency Groups

Features are grouped by business workflow. Dependencies within and across groups are critical for correct remediation sequencing.

### 1. CRM-to-Sales-Order Workflow (CRM-001 → CRM-009 → SALES-001 → SALES-009)

```
CRM Lead Management
    │
    ├── CRM-001: Lead Management → CRM-003: Lead Qualification State Machine
    │         │
    │         ├── CRM-003: Status transitions (NEW→CONTACTED→QUALIFIED→CONVERTED)
    │         │         │
    │         │         ├── SALES-001: Advanced Quotation Builder (needs qualified lead)
    │         │         │
    │         │         └── CRM-012: Email Automation Triggers (follow-up after qualification)
    │         │
    │         └── CRM-011: Lead Scoring Algorithm (optional prioritization)
    │
    ├── CRM-004: Automated Sales Follow-ups
    │
    ├── CRM-005: Customer Communication History
    │
    └── CRM-002: Customer 360° Profile (created after lead conversion)
        
                │
                ├── SALES-001: Quotation Builder (customer context)
                │
                └── SALES-009: Commercial Approval Workflow (customer-specific thresholds)
```

**Dependencies**: CRM-003 → SALES-001, CRM-003 → CRM-012, CRM-002 → SALES-001, CRM-002 → SALES-009

---

### 2. Quotation-to-Sales-Order Workflow (SALES-001 → SALES-005 → SALES-009)

```
Advanced Quotation Builder (SALES-001)
    │
    ├── SALES-005: Discount Management (discount approval thresholds)
    │
    ├── EST-010: Automated Quotation Generation (from glass config)
    │
    ├── EST-001: Glass Calculations (pricing foundation)
    │
    └── SALES-009: Commercial Approval Workflow (maker-checker approval)
                │
                └── SALES-012: Discount Threshold Configuration (fine-grained control)
```

**Dependencies**: SALES-001 → SALES-005, SALES-001 → EST-010, SALES-001 → EST-001, SALES-005 → SALES-009, EST-010 → SALES-009

---

### 3. Glass Estimation Workflow (EST-001 → EST-013)

```
Glass Calculations (EST-001: Single/Double/Triple IGU)
    │
    ├── EST-003: Sheet Calculations (derived from glass config)
    │
    ├── EST-004: Cutting Optimization (nesting from glass config)
    │
    ├── EST-010: Automated Quotation Generation (from estimation)
    │
    ├── EST-011: Recalculation After Dimension Changes (backend verification)
    │
    ├── EST-012: Pricing Revisions (apply to existing configs/quotes)
    │
    ├── EST-013: Multi-currency Support (currency on quotations)
    │
    ├── EST-007: Hardware Costing (cost component)
    │
    ├── EST-008: Accessories Costing (cost component)
    │
    ├── EST-009: Labour Costing (cost component)
    │
    └── EST-006: Wastage Analytics (derived from cutting runs)
                │
                └── INV-005: Lot Tracking (wastage time-sensitivity)
```

**Dependencies**: 
- EST-001 → EST-003, EST-001 → EST-004, EST-001 → EST-010
- EST-003 → EST-005 (Material Yield), EST-003 → INV-010 (Traceability)
- EST-004 → INV-007 (Remnant Creation), EST-004 → INV-008 (Remnant Reuse)
- EST-010 → SALES-001 (Quotation Builder output)
- EST-011 → EST-001 (triggers recalculation)
- EST-012 → SALES-001 (pricing revisions on quotes)
- EST-013 → SALES-001 (multi-currency quotations)

---

### 4. Inventory-Remnant-Procurement Workflow (INV-001 → INV-007/008 → INV-004/009)

```
Multi-warehouse Inventory (INV-001)
    │
    ├── INV-007: Remnant Creation (from cutting optimization)
    │
    ├── INV-008: Remnant Reuse (in new cutting runs)
    │
    ├── INV-004: Batch Tracking (remnant batch/lot numbers)
    │
    ├── INV-005: Lot Tracking (time-sensitive remnants)
    │
    └── INV-009: Advanced Reservations (reserve remnants/time-bound)
                │
                └── INV-012: Reorder Automation (when stock depleted)
                                │
                                └── PROCUREMENT: Purchase Requisition → PO → Goods Receipt
```

**Dependencies**: 
- INV-001 → INV-007, INV-001 → INV-004
- INV-007 → INV-008 (automated match)
- INV-007 → INV-009 (reservation)
- INV-008 → INV-004 (batch tracking on reuse)
- INV-009 → INV-012 (reorder trigger)
- INV-012 → PROCUREMENT (automatic reorder)

---

### 5. Production-Job Workflow (MES-001 → MES-009 → MES-006)

```
Production Scheduling (MES-001)
    │
    ├── MES-003: Machine Integration (CNC job dispatch)
    │
    ├── MES-006: CNC Integration (G-code generation)
    │
    ├── MES-009: IGU Production Workflows (complete production flow)
    │
    ├── MES-002: Capacity Planning (resource allocation)
    │
    ├── MES-014: Production Optimization (throughput improvement)
    │
    ├── MES-011: Machine Utilization (metrics)
    │
    ├── MES-004: OEE (overall equipment effectiveness)
    │
    └── MES-005: Machine Downtime (failure tracking)
                │
                └── MES-013: Predictive Maintenance (failure prediction)
```

**Dependencies**: 
- MES-001 → MES-003, MES-001 → MES-002
- MES-003 → MES-006 (CNC integration)
- MES-006 → MES-009 (G-code → production job)
- MES-009 → MES-004 (OEE tracking), MES-009 → MES-011 (utilization)
- MES-002 → MES-014 (capacity-aware optimization)
- MES-005 → MES-013 (downtime → predictive alerts)

---

### 6. Quality-to-Dispatch Workflow (QMS-001 → QMS-010 → DISP-001/002)

```
Inspection Templates (QMS-001)
    │
    ├── QMS-004: Final Inspection (before dispatch)
    │
    ├── QMS-005: Defects (found during inspection)
    │
    ├── QMS-006: Non-conformance (defect escalation)
    │
    ├── QMS-007: Rework (correct defective products)
    │
    ├── QMS-008: Reinspection (after rework)
    │
    ├── QMS-009: Quality Holds (block release)
    │
    └── QMS-010: Quality Release (mandatory gate before dispatch)
                │
                └── DISP-001: Route Optimization (dispatch planning)
                └── DISP-002: Delivery Tracking (real-time tracking)
                └── DISP-004: POD (Proof of Delivery) (delivery completion)
                └── DISP-009: Customer Delivery Notifications (customer communication)
```

**Dependencies**: 
- QMS-001 → QMS-004 (template-driven inspection)
- QMS-004 → QMS-010 (final inspection → release gate)
- QMS-010 → DISP-001 (released products can be dispatched)
- QMS-010 → DISP-002 (tracking enabled for released products)
- QMS-010 → DISP-004 (POD captured for completed deliveries)
- QMS-010 → DISP-009 (customer notifications sent)

---

### 7. Subscription-Entitlement-Module Workflow (SUB-001 → SUB-018 → All Modules)

```
Subscription Plan Catalogue (SUB-001)
    │
    ├── SUB-002: Tenant Subscription Provisioning (new tenant onboarding)
    │
    ├── SUB-003: Trial Management (trial period)
    │
    ├── SUB-004: Plan Upgrades (upgrade tier)
    │
    ├── SUB-005: Plan Downgrades (downgrade tier)
    │
    ├── SUB-006: Subscription Renewals (renewal workflow)
    │
    ├── SUB-007: Subscription Expiry (expiry detection)
    │
    ├── SUB-008: Suspension (suspend subscription)
    │
    ├── SUB-009: Cancellation (cancel subscription)
    │
    ├── SUB-010: Billing History (billing records)
    │
    ├── SUB-011: Invoices (invoice generation)
    │
    ├── SUB-012: Payment Lifecycle (payment processing)
    │
    ├── SUB-013: Usage Metering (feature/usage quotas)
    │
    ├── SUB-014: User Quotas (user count limits)
    │
    ├── SUB-015: Feature Entitlements (enable/disable features per tier)
    │
    ├── SUB-016: Tenant-level Overrides (tenant-level feature control)
    │
    ├── SUB-017: Feature Activation/Deactivation (feature toggle with effective date)
    │
    └── SUB-018: Subscription Audit History (complete audit trail)
                │
                └── All Modules: Feature access gating (every module checks entitlements)
```

**Dependencies**: 
- SUB-001 → SUB-002 (plan catalogue → provisioning)
- SUB-002 → SUB-003 (provisioning → trial)
- SUB-003 → SUB-007 (trial → expiry detection)
- SUB-007 → SUB-008 (expiry → suspension)
- SUB-008 → SUB-009 (suspension → cancellation)
- SUB-015 → All Modules (feature entitlements gate all module access)
- SUB-015 → SUB-016 (feature entitlements → tenant overrides)
- SUB-015 → SUB-017 (feature entitlements → activation/deactivation)
- SUB-018 → All Modules (audit history on all subscription changes)

---

### 8. Mobile-Offline Synchronization Workflow (MOB-001 → MOB-014)

```
Expo SDK 58 Compatibility (MOB-001)
    │
    ├── MOB-004: Authentication (mobile login, MFA, token refresh)
    │
    ├── MOB-005: Role-based Navigation (role-based screen visibility)
    │
    ├── MOB-006: QR Scanning (product lookup, inventory, site surveys)
    │
    ├── MOB-007: Offline Records (create/edit offline)
    │
    ├── MOB-008: Offline Edits (edit with merge logic on sync)
    │
    ├── MOB-009: Retry (failed sync retry logic)
    │
    ├── MOB-010: Duplicate Prevention (prevent duplicate records sync)
    │
    ├── MOB-011: Synchronization Recovery (recover from sync failures)
    │
    ├── MOB-012: Permission Revalidation (revalidate on reconnection)
    │
    ├── MOB-013: Tenant Switching (switch tenants in mobile app)
    │
    └── MOB-014: Background Synchronization (sync when app in background)
                │
                └── All Mobile APIs: /api/v1/mobile/* (all endpoints need tenant context)
```

**Dependencies**: 
- MOB-001 → MOB-004 (SDK compatibility → authentication)
- MOB-004 → MOB-005 (auth → role-based navigation)
- MOB-005 → MOB-013 (navigation → tenant switching)
- MOB-007 → MOB-008 (offline records → offline edits)
- MOB-008 → MOB-009 (edits → retry on failure)
- MOB-008 → MOB-010 (edits → duplicate prevention)
- MOB-008 → MOB-011 (edits → sync recovery)
- MOB-010 → MOB-011 (duplicate prevention → recovery)
- MOB-012 → MOB-014 (revalidation → background sync)
- MOB-013 → MOB-014 (tenant switching → background sync)

---

### 9. Cross-Module E2E Workflows

| Workflow | Dependencies | Priority |
|----------|-------------|----------|
| **E2E-01: Tenant Onboarding** | Platform Admin → Tenant → Company Config → Subscription → Initial Admin → RBAC → Tenant Activation | P0 |
| **E2E-02: User Authorization** | Login → Tenant Resolution → Authentication → RBAC → Subscription Entitlement → Navigation → API Authorization | P0 |
| **E2E-03: Lead-to-Cash** | CRM → Customer → 3D Configuration → Estimation → Quotation → Approval → Sales Order → Production → Quality → Dispatch → Invoice → Payment → Closure | P1 |
| **E2E-04: Procure-to-Pay** | Material Requirement → Requisition → Approval → Supplier → Purchase Order → Receipt → Inspection → Inventory → Invoice → Payment → Reconciliation | P1 |
| **E2E-05: Glass Manufacturing** | Glass Config → CAD → Engineering → Estimation → Cutting Optimization → Remnant Reuse → CNC → Production → Quality → Finished Goods | P1 |
| **E2E-06: Subscription Enforcement** | Tenant → Plan → Trial → Feature Access → Quota → Upgrade → Downgrade → Expiry → Suspension → Renewal/Cancellation | P1 |
| **E2E-07: Mobile Operations** | Authentication → Offline Record → Offline Edit → Reconnection → Synchronization → Conflict Resolution → Server Persistence | P1 |
| **E2E-08: Cross-Tenant Isolation** | Tenant A and Tenant B simultaneous operation across all modules (CRM, Sales, Customers, Inventory, Warehouse, Production, Quality, Finance, Documents, Events, Webhooks, Mobile sync) | P0 |

**Critical Path Dependencies for E2E-03 (Lead-to-Cash)**:
- CRM-003 (lead qualification) → SALES-001 (quotation builder) → EST-010 (automated quotation) → INV-001 (inventory) → MES-001 (production) → QMS-010 (quality release) → DISP-001 (dispatch) → FIN-010 (financial dashboards)

**Critical Path Dependencies for E2E-05 (Glass Manufacturing)**:
- EST-001 (glass calculations) → EST-004 (cutting optimization) → INV-007/008 (remnants) → MES-006 (CNC) → MES-009 (IGU production) → QMS-010 (quality) → DISP-001 (dispatch)

---

## C. Dependency Priority Matrix

| Dependency Type | Description | Remediation Priority |
|----------------|-------------|---------------------|
| **Critical Path** | Feature must be implemented for downstream feature to function | P0/P1 — must resolve before downstream work |
| **Security Boundary** | Violates tenant isolation, RBAC, or authentication | P0 — must resolve first, blocks all other work |
| **Workflow Enabler** | Required for business workflow completion | P1 — resolve before workflow completion |
| **Integration Prerequisite** | Required for cross-module integration | P1/P2 — resolve before integration testing |
| **Optional Enhancement** | Feature improves capability but not required for baseline | P2/P3 — can be deferred |

---

## D. Remediation Sequence Recommendations

### Phase 1 — P0 Security Foundation (Must Complete First)
1. **INT-EXT-003**: Authentication → RBAC → API Authorization (P0) — enables all other authorization
2. **INT-EXT-004**: Tenant Context → RLS → Repository (P0) — enables multi-tenant queries
3. **P0-1 through P0-8**: All security blockers resolved (already verified in baseline)

### Phase 2 — P1 Core Commercial Workflows
1. **CRM-003**: Lead qualification state machine (enables SALES-001)
2. **SALES-001**: Advanced Quotation Builder (enables SALES-009 and E2E-03)
3. **SALES-005**: Discount Management (enables SALES-009 approval workflow)
4. **SUB-003/004/005**: Trial, Upgrades, Downgrades (enables tenant lifecycle)
5. **SUB-007/008/009**: Expiry, Suspension, Cancellation (completes subscription lifecycle)
6. **INV-001**: Multi-warehouse Inventory (enables production planning)
7. **INV-007/008**: Remnant Creation/Reuse (enables cutting→inventory→production)
8. **MES-003/006**: Machine Integration/CNC (enables production jobs)
9. **CAD-003/004/007/008**: Parametric modelling, dimensions, persistence (enables 3D→estimation)
10. **MOB-001**: Expo SDK 58 compatibility (enables mobile workflows)
11. **MOB-004**: Authentication (enables mobile access)
12. **MOB-007/008**: Offline Records/Edits (enables mobile offline)
13. **INT-EXT-002**: Subscription → Entitlements → Module Access (enables all subscription-gated features)
14. **INT-EXT-005**: Outbox → Event Processing → Downstream (enables event-driven workflows)

### Phase 3 — P2 Important Operational Functionality
1. All remaining PARTIALLY IMPLEMENTED features
2. All MISSING ENTIRELY features at P2 priority
3. Integration between previously independent implementations

### Phase 4 — P3 Minor Defects/Enhancements
1. All MISSING ENTIRELY features at P3 priority
2. Non-critical enhancements
3. Documentation and polishing

---

## E. Key Integration Junctions

These are the critical cross-module dependency points where remediation in one area enables work in another:

| Junction | Dependent Features | Enabling Feature |
|----------|-------------------|------------------|
| **CRM → Sales** | SALES-001, SALES-005, SALES-009, E2E-03 | CRM-003 (lead qualification) |
| **Estimation → Quotation** | EST-010, SALES-001, SALES-009 | EST-001 (glass calculations) |
| **Cutting → Inventory** | INV-007, INV-008, INV-009 | EST-004 (cutting optimization) |
| **Inventory → Production** | MES-001, MES-003, MES-006 | INV-001 (multi-warehouse stock) |
| **3D Studio → Estimation** | EST-010, CAD-015 | CAD-002/003 (3D modelling) |
| **Estimation → Production** | MES-009, MES-006 | EST-010 (automated quotation) |
| **Quality → Dispatch** | DISP-001, DISP-002, DISP-004, DISP-009 | QMS-010 (quality release) |
| **Subscription → All Modules** | All P1/P2 features with subscription entitlements | SUB-015 (feature entitlements) |
| **Mobile → Backend** | MOB-004 through MOB-014 | MOB-001 (SDK 58) + MOB-004 (auth) |
| **Outbox → Downstream** | INT-EXT-005, all event-driven workflows | INT-EXT-002 (entitlement checks) |

---

## F. Dependency Violations to Avoid

| Violation | Description | Risk |
|-----------|-------------|------|
| **Duplicate Implementation** | Two agents implementing same feature independently | Wasted effort, inconsistent API |
| **Circular Dependency** | Feature A depends on B, B depends on A | Build failures, infinite loops |
| **Security Bypass** | Implementing feature without RBAC/tenant isolation | Data leakage, privilege escalation |
| **Integration Without Prerequisite** | Connecting modules before shared contracts are stable | Runtime failures, data inconsistency |
| **Test Skipping** | Skipping tests to "make suite green" | Hidden defects, production failures |
| **Priority Downgrade** | Moving P1 feature to P3 to avoid work | Incomplete commercial readiness, deferred defects |

---
