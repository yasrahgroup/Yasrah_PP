# CRM Remediation Backlog & Action Plan

**Gate**: C5 — Performance & Production Readiness (Backlog)  
**Date**: 2026-12-10  
**Status**: 📋 READY FOR EXECUTION  
**Prerequisites**: C0–C4 Complete

---

## 1. Remediation Backlog (Ranked by Severity)

This backlog contains all identified issues across the CRM Module from Discovery (C0) to Workflows (C4).

| ID | Category | Severity | Item | Effort | Blocker For |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **REM-01** | Security / RLS | **P0** | **Execute V49 RLS Remediation Migration**: Enable RLS, remove `tenant_id` default, add policy and triggers to all 8 CRM tables. | Medium | **C3 / G3** |
| **REM-02** | Security / RLS | **P0** | **Fix Fail-Open Fallback in `TenantFilter`**: Reject unresolved tenants with 401 instead of falling back to PRIMARY. | Low | **G3.1** |
| **REM-03** | Testing | **P1** | **Create CRM Unit & Integration Tests**: Implement `CrmServiceTest` and `CrmRlsEnforcementTest` with Testcontainers. | High | **C5** |
| **REM-04** | Architecture | **P1** | **Consolidate Duplicate Customer APIs**: Deprecate `/api/v1/customers` and unify under `/api/v1/crm/customers`. | Medium | **C1** |
| **REM-05** | Functional | **P1** | **Implement Lead Conversion Workflow**: Add explicit validation and state transition for Lead → Customer + Opportunity. | Medium | **C2** |
| **REM-06** | Integrations | **P1** | **Verify Sales Module Port Implementation**: Ensure `OpportunitySalesOrderPort` is properly implemented in the Sales module. | Low | **C4** |
| **REM-07** | Data Integrity | **P2** | **Add Soft-Delete Logic**: Add `@Where(clause = "status != 'ARCHIVED'")` or dedicated boolean flags to entities. | Medium | **C1** |
| **REM-08** | Data Integrity | **P2** | **Polymorphic Integrity Enforcement**: Implement application-level checks for `crm_communications` and `crm_documents`. | Medium | **C1** |
| **REM-09** | Architecture | **P3** | **Refactor `CrmService`**: Split the 573-line class into domain-specific services (`LeadService`, `OpportunityService`). | High | Post-G3 |

---

## 2. Phase 1 Execution Plan (Immediate Actions)

These items must be resolved immediately to unblock the CRM module for G3 integration.

```mermaid
graph TD
    REM01[REM-01: V49 Migration] --> TEST[REM-03: CRM Test Suite]
    REM02[REM-02: TenantFilter Fix] --> TEST
    REM06[REM-06: Sales Port Check] --> WORKFLOW[REM-05: Lead Conversion]
    TEST --> SIGN_OFF[C5 Production Sign-Off]
```

### Action 1: Draft Migration V49
- **File**: `backend/java/src/main/resources/db/migration/V49__crm_rls_compliance.sql`
- **Scope**: Tables: `customers`, `customer_contacts`, `crm_leads`, `crm_opportunities`, `crm_enquiries`, `crm_follow_ups`, `crm_communications`, `crm_documents`.

### Action 2: Implement CRM RLS Tests
- **File**: `backend/java/src/test/java/com/project/modules/crm/CrmRlsEnforcementTest.java`
- **Scope**: Test cross-tenant read/write blocking on `customers` and `crm_leads` using Testcontainers.

---

## 3. Production Readiness Criteria Checklist

| Readiness Pillar | Criteria | Target |
| :--- | :--- | :--- |
| **Security** | Zero P0/P1 security vulnerabilities | 100% Resolved |
| **Tenant Isolation** | Database-level RLS fail-closed enforcement | Verified via Tests |
| **Test Coverage** | Line coverage on `CrmService` and Controllers | > 80% |
| **Performance** | API Response times under load | < 200ms (p95) |
| **Integrations** | Zero missing port implementations | Verified |

---

## 4. Sign-Off

| Role | Name | Date | Status |
| :--- | :--- | :--- | :--- |
| Engineering Lead | — | 2026-12-10 | 📋 **BACKLOG APPROVED** |
| QA Lead | — | — | ⏳ PENDING TEST RUNS |