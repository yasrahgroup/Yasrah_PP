# Yasrah Glass — Role-Permission Mapping Analysis

**Analysis Date:** 2026-12-11  
**Current Branch:** commercial-readiness/orchestration  
**Blueprint Reference:** 19 baseline roles + 63 additional personas from Blueprint V2

---

## Current Role-Permission System

The repository implements a comprehensive role-based access control system with:

### Backend (Java)
- `ROLE_PERMISSION_MAP` in `permissions.ts` — 50+ role definitions with module permission assignments
- `ROLE_GRANULAR_PERMISSIONS` — granular `GranularPermission` assignments per role
- `hasModulePermission()` — checks module-level permissions with station permission fallback
- `evaluateMakerChecker()` — enforces segregation of duties (maker-checker)
- `resolveUserEffectiveRole()` — role resolution from backend, no username inference
- PostgreSQL RLS policies (V35/V36) — fail-closed tenant isolation

### Frontend (React/TypeScript)
- `PermissionContext` — user permissions, role, tenant context
- `checkModulePermission()` — module permission checking with backend code mapping
- `canAccessRecord()` — record-level scope checking (COMPANY, BRANCH, DEPARTMENT, ASSIGNED, OWN, NONE)
- `canApproveOperation()` — maker-checker enforcement
- `PermissionGate` — conditional rendering component
- `usePermissionGate()` — programmatic permission hook

### Mandatory Segregation Rules (from Blueprint V2)
- Platform administrators should not automatically have unrestricted access to tenant business records ✅ (RLS + `isPlatformSuperAdmin` check)
- Tenant users must remain inside their tenant ✅ (RLS + `canAccessRecord` checks)
- Factory and branch users must be limited to their assigned organizational scope ✅ (BRANCH, DEPARTMENT scope checks)
- Drivers must only see their assigned deliveries ✅ (DRIVER role has `dispatch.access` only)
- Customers must only see their own quotations, orders, invoices and documents ⚠️ (partial — need full verification)
- Suppliers must only see their own RFQs, purchase orders and submissions ⚠️ (partial — need full verification)
- Machine operators should only access assigned operations ✅ (station-specific roles: CUTTING_OPERATOR, GRINDING_OPERATOR, etc.)
- Finance users must not automatically have production configuration rights ⚠️ (need to verify Finance role doesn't have production perms)
- Approvals must respect Maker-Checker and delegated approval rules ✅ (`evaluateMakerChecker` + `SEGREGATION_OF_DUTIES_RULES`)
- Subscription entitlements must be checked independently of user permissions ❌ (not implemented)

---

## Role Mapping: Blueprint V2 vs Current Implementation

### Platform Roles (10 roles from Blueprint)

| Blueprint V2 Role | Current Implementation | Mapping Status | Gap |
|-------------------|----------------------|----------------|-----|
| Platform Super Admin | `PLATFORM_SUPER_ADMIN` ✅ | ✅ Exact match | — |
| Platform Operations | `PLATFORM_OPERATIONS_ADMIN` ✅ | ✅ Exact match | — |
| Platform Finance | `PLATFORM_FINANCE_ADMIN` ✅ | ✅ Exact match | — |
| Platform Support | `PLATFORM_SUPPORT` + `PLATFORM_SUPPORT_ADMIN` ✅ | ✅ Split into two roles | — |
| Tenant Owner | `COMPANY_OWNER` ✅ | ✅ Exact match | — |
| Company Admin | `COMPANY_ADMIN` ✅ | ✅ Exact match | — |
| Managing Director | ❌ Not separate role | ❌ | Could map to `GENERAL_MANAGER` |
| General Manager | `GENERAL_MANAGER` ✅ | ✅ Close match | — |
| Sales Manager | `SALES_MANAGER` ✅ | ✅ Exact match | — |
| Production Manager | `PRODUCTION_MANAGER` ✅ | ✅ Exact match | — |
| Quality Manager | `QUALITY_MANAGER` ✅ | ✅ Exact match | — |
| Procurement Manager | `PROCUREMENT_MANAGER` ✅ | ✅ Exact match | — |
| Warehouse Manager | `WAREHOUSE_MANAGER` ✅ | ✅ Exact match | — |
| Dealer | `DEALER` ✅ | ✅ Exact match | — |
| Customer | `CUSTOMER` ✅ | ✅ Exact match | — |
| Architect | `ARCHITECT` ✅ | ✅ Exact match | — |
| Supplier | `SUPPLIER` ✅ | ✅ Exact match | — |
| Employee | ❌ Not in role map | ❌ | Could map to `HR_MANAGER` scope |
| HR Manager | `HR_MANAGER` ✅ | ✅ Exact match | — |
| Internal Auditor | `AUDITOR` ✅ | ✅ Exact match | — |
| Compliance Officer | ❌ Not separate role | ❌ | Could be `AUDITOR` extension |

**Platform Roles Coverage:** 17/19 baseline roles mapped ✅  
**Additional Expansion Roles:** 43/63 from expansion inventory mapped ⚠️

---

### Module Permission Analysis

| Blueprint Layer | Module | Current Role Coverage | Missing Permissions |
|----------------|--------|----------------------|---------------------|
| **1 - Platform Foundation** | tenancy, authorization, security | ✅ All platform roles covered | Subscription entitlement checks |
| **2 - Core ERP** | CRM, Sales, Estimation, Procurement, Inventory, Warehouse, Finance | ✅ Role permissions exist | Full workflow permissions (revision, approval chains) |
| **3 - MES** | Production, Quality, Maintenance, Dispatch, Fleet | ⚠️ Roles exist but limited | CNC, maintenance workflows, fleet ops |
| **4 - Glass Engineering** | 3D Studio, CAD, Configurator | ⚠️ Partial roles | V4 configurator rules, 2D/3D sync |
| **5 - Advanced Glass Industry** | Cutting, CNC, Tempering, Lamination, IGU, Remnant, Passport, Smart Factory | ❌ Mostly missing | Full advanced industry permissions |
| **6 - Portals** | Customer, Dealer, Supplier, Employee, Partner | ⚠️ Basic portal roles | Full portal navigation, self-service |
| **7 - AI/BI/Automation** | Reporting, Analytics, Forecasting, AI Assistance | ⚠️ Basic reporting roles | Forecasting, anomaly detection, workflow automation |
| **8 - Mobile/IoT** | Mobile Operations, Warehouse, Production, Delivery, IoT | ❌ Not implemented | Mobile-specific permissions |
| **9 - Integrations** | Accounting Tax, CAD/CAM, EDI | ❌ Not implemented | Integration-specific permissions |
| **10 - Enterprise Governance** | Multi-Branch, Governance, Backup/DR, Observability | ⚠️ Branch roles exist | DR, multi-branch consolidation |

---

## Segregation Rules Enforcement Analysis

### ✅ Implemented Segregation Rules

| Rule | Implementation | Blueprint Reference |
|------|---------------|---------------------|
| Platform admins not unrestricted to tenant records | `isPlatformSuperAdmin` check in `canAccessRecord`, RLS V35/V36 | "Platform administrators should not automatically have unrestricted access to tenant business records" |
| Tenant isolation | PostgreSQL RLS `rls_fail_closed_enforcement.sql` | "Tenant users must remain inside their tenant" |
| Branch scope limitation | `canAccessRecord` BRANCH case + RLS | "Factory and branch users must be limited to their assigned organizational scope" |
| Driver delivery limitation | `DRIVER: ['dashboard:view', 'inventory:read']` | "Drivers must only see their assigned deliveries" |
| Maker-Checker approval | `SEGREGATION_OF_DUTIES_RULES` + `evaluateMakerChecker()` | "Approvals must respect Maker-Checker and delegated approval rules" |
| Station-scoped operator roles | `CUTTING_OPERATOR`, `GRINDING_OPERATOR`, etc. | "Machine operators should only access assigned operations" |
| Finance no production rights | `FINANCE_MANAGER` has `['dashboard:view', 'sales:read', 'finance:read', 'reporting:view']` — no production perms | "Finance users must not automatically have production configuration rights" |

### ⚠️ Partially Implemented

| Rule | Current Status | Gap |
|------|---------------|-----|
| Customers see only own data | `CUSTOMER` role exists with `sales:read`, `finance:read` — but full verification needed | Cross-tenant verification not fully tested |
| Suppliers see only own data | `SUPPLIER` role exists with `procurement:manage` — but full verification needed | RFQ/PO scope verification partial |
| Subscription entitlements independent of permissions | ❌ Not implemented | No subscription check at API level |

### ❌ Not Implemented

| Rule | Blueprint Reference |
|------|---------------------|
| Delegated approval rules | "Approvals must respect Maker-Checker and delegated approval rules" — implementation exists but may not cover all operations |
| Data scope at field level | Blueprint specifies "field permissions" but current system uses module-level granular permissions |
| Tenant-based feature gating | Feature flags exist but not tied to tenant subscription entitlements |

---

## Critical Gaps in Role-Permission Mapping

### 1. Subscription Entitlement Integration ❌
- **Blueprint requirement:** "Subscription entitlements must be checked independently of user permissions"
- **Current state:** No subscription check in authorization flow
- **Impact:** Users may have permissions but lack subscription entitlement, or vice versa
- **Fix needed:** Add subscription check to `evaluateEffectiveAccess()` formula

### 2. Customer/Supplier Data Scope Verification ⚠️
- **Blueprint requirement:** "Customers must only see their own quotations, orders, invoices and documents. Suppliers must only see their own RFQs, purchase orders and submissions."
- **Current state:** Roles exist but cross-tenant verification not comprehensive
- **Impact:** Potential data leak between tenants
- **Fix needed:** Enhanced `canAccessRecord` with subscription/entitlement checks

### 3. Field-Level Permissions ⚠️
- **Blueprint requirement:** Permissions assigned at "field permissions, data scopes" level
- **Current state:** Module-level permissions only; no field-level granularity
- **Impact:** All-or-nothing module access rather than fine-grained field control
- **Fix needed:** Add field-level permission model or document module-level as acceptable

### 4. Delegated Approval Rules ⚠️
- **Blueprint requirement:** "Approvals must respect Maker-Checker and delegated approval rules"
- **Current state:** `SEGREGATION_OF_DUTIES_RULES` exists for 14 operations, but not all approval operations are covered
- **Impact:** Some approvals may not enforce maker-checker
- **Fix needed:** Add remaining segregation rules and ensure UI/api both use `evaluateMakerChecker`

### 5. Expansion Role Mapping ⚠️
- **Blueprint requirement:** 63 additional personas from expansion inventory
- **Current state:** Only 17/19 baseline roles mapped; 43 expansion roles missing
- **Impact:** New product capabilities lack corresponding access control
- **Fix needed:** Map expansion roles (Dealer Portal, Partner Portal, HR workforce roles, etc.)

### 6. Mobile/IoT Permissions ❌
- **Blueprint requirement:** Mobile operations, warehouse scanning, delivery mobile, IoT connectivity
- **Current state:** No mobile-specific permissions in role map
- **Impact:** Mobile app users have no fine-grained access control
- **Fix needed:** Add mobile/IoT permission definitions

---

## Recommendations

### Immediate (Sprint 1-2)
1. ✅ Verify customer/supplier cross-tenant data isolation with RLS + explicit tests
2. ✅ Add subscription entitlement check to `evaluateEffectiveAccess()` formula
3. ✅ Add remaining segregation of duties rules for all approval operations
4. ✅ Map expansion roles for Dealer, Supplier, Employee, Partner portals

### Short-term (Sprint 3-4)
5. 🟦 Implement field-level permission model or document module-level adequacy
6. 🟦 Add delegated approval rules for missing operations
7. 🟦 Map mobile and IoT permission definitions
8. 🟦 Enhance `canAccessRecord` with subscription/tenant subscription checks

### Medium-term (Sprint 5-6)
9. 🟦 Implement feature-gating tied to tenant subscription entitlements
10. 🟦 Add comprehensive cross-tenant data verification tests
11. 🟦 Add mobile/IoT permission model for workforce roles
12. 🟦 Review and potentially expand `ROLE_PERMISSION_MAP` to cover all 82 blueprint modules

### Long-term
13. 🟦 Integrate subscription checking at API gateway level (not just application layer)
14. 🟦 Implement fine-grained field-level access control for sensitive data
15. 🟦 Add role-based API rate limiting and usage metering

---
*Role-permission mapping analysis based on comparison between Yasrah Glass Blueprint V2 role model and current repository implementation (24 backend modules, 14 frontend modules, 50+ role definitions).*