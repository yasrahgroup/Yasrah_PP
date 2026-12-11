# CRM E2E Workflow & Integration Report

**Gate**: C4 — Integrations and E2E Workflows  
**Date**: 2026-12-10  
**Status**: ⚠️ **CONDITIONAL** (Dependent on C3 RLS Remediation)  
**Prerequisites**: CRM_MODULE_INVENTORY.md (C0), CRM_ARCHITECTURE_AND_DEPENDENCY_REPORT.md (C1), CRM_GAP_ANALYSIS.md (C2), CRM_SECURITY_AND_RLS_AUDIT.md (C3)

---

## 1. Primary CRM Workflow Map

The following end-to-end workflows define the CRM module's integration points within the Yasrah ecosystem.

### 1.1 Lead-to-Customer-to-Opportunity (Internal)
- **Path**: `CrmService.createLead()` → `convertLeadToCustomer()` → `createOpportunity()`
- **Status**: ⚠️ Partial (Gap identified in C2: No explicit conversion workflow)
- **Integration**: Single module transaction.

### 1.2 Opportunity-to-Sales-Order (CRM ↔ Sales)
- **Path**: `CrmService.convertOpportunityToSalesOrder()` → `OpportunitySalesOrderPort.createFromOpportunity()`
- **Status**: ⚠️ Verified (Contract Only)
- **Integration**: Cross-module via Port. Requires implementation in `Sales` module.
- **Verification**: `CrmService.java` calls the port but successful round-trip not yet tested in E2E.

### 1.3 Customer Master Sync (CRM ↔ Global)
- **Path**: `CustomerController.createCustomer()` → `SyncChangePublisher`
- **Status**: ✅ Active
- **Integration**: Event-driven (Transactional Outbox expected but current implementation is direct).

---

## 2. Integration Point Inventory

| Integration | Type | Direction | Port/Interface | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Tenancy** | Infrastructure | Inbound | `TenantContext` | ✅ Active |
| **Authorization** | Security | Inbound | `RbacPermissionEngine` | ✅ Active |
| **Sales Module** | Business | Outbound | `OpportunitySalesOrderPort` | ⚠️ Pending Verification |
| **Reporting** | Event | Outbound | `OutboxPublisher` | ⚠️ Optional/Inactive |
| **Global Master** | Data | Bidirectional | `customers` table | ⚠️ Ambiguous Ownership |

---

## 3. E2E Test Scenarios (Pending Verification)

The following scenarios must be verified once the C3 RLS Remediation (V49) is applied.

| Scenario ID | Workflow | Test Type | Expected Result |
| :--- | :--- | :--- | :--- |
| **E2E-CRM-01** | Create Lead and Convert to Customer | Integration | Lead status 'CONVERTED', new Customer record created with same details |
| **E2E-CRM-02** | Convert Opportunity to Sales Order | Cross-Module | Sales Order created in Sales module; Opportunity status 'CLOSED_WON' |
| **E2E-CRM-03** | Tenant Isolation on CRM Objects | Security | Tenant A cannot see Lead/Opp/Comm from Tenant B |
| **E2E-CRM-04** | RBAC Enforcement on CRM APIs | Security | User without CRM.VIEW receives 403; User without MANAGE receives 403 on POST/PUT |

---

## 4. Integration Risks & Mitigations

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Sales Port Unavailable** | CRM cannot convert opportunities | Use `ObjectProvider` (already implemented) to handle missing Sales module gracefully |
| **Data Mismatch on Sync** | External systems get stale customer data | Enforce `SyncChangePublisher` usage in `CrmService` (currently only in `CustomerController`) |
| **Cross-Tenant Leakage** | Database-level exposure | Execute V49 RLS Remediation (C3 Blocker) |

---

## 5. C4 Exit Criteria Checklist

| Criterion | Status | Evidence |
| :--- | :--- | :--- |
| All outbound ports documented and verified | ⚠️ Partial | Section 2 |
| Cross-module workflows (CRM ↔ Sales) mapped | ✅ | Section 1.2 |
| Event publication (crm.opportunity.converted) verified | ❌ | Section 1.3 |
| E2E test scenarios defined for all major paths | ✅ | Section 3 |

---

## 6. Next Steps

1. **Verify Sales Port Implementation**: Search `Sales` module for `OpportunitySalesOrderPort` implementation.
2. **Execute C3 Remediation**: Required before E2E testing can proceed.
3. **C5 GATE**: Performance and Production Readiness.

---

## 7. Sign-Off

| Role | Name | Date | Status |
| :--- | :--- | :--- | :--- |
| Integration Review | — | 2026-12-10 | ⚠️ **CONDITIONAL** |
| Production Readiness | — | — | ⏳ PENDING C5 |