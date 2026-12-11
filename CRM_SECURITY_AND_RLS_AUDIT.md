# CRM Security & RLS Audit — Yasrah Glass ERP/MES 2.0

**Gate**: C3 — Security and Tenant Isolation Audit  
**Date**: 2026-12-10  
**Status**: ❌ **FAIL (BLOCKER)**  
**Prerequisites**: CRM_MODULE_INVENTORY.md (C0), CRM_ARCHITECTURE_AND_DEPENDENCY_REPORT.md (C1), CRM_DATA_INTEGRITY_REPORT.md (C1)

---

## 1. Executive Security Summary

The CRM module currently fails the C3 Security Gate due to **P0 Row Level Security (RLS) non-compliance** and **tenant isolation gaps**. While RBAC (Role-Based Access Control) is implemented at the API layer, the underlying database isolation is not enabled for any of the 8 CRM tables.

| Security Layer | Status | Finding | Severity |
| :--- | :--- | :--- | :--- |
| **API Authentication** | ✅ PASS | JWT with Spring Security correctly implemented | — |
| **API Authorization (RBAC)** | ✅ PASS | `@PreAuthorize` with module-specific permissions in place | — |
| **Tenant Isolation (Database)** | ❌ **FAIL** | **RLS DISABLED** on all 8 tables. `tenant_id` column has DEFAULT. | **P0** |
| **Audit Trails** | ❌ **FAIL** | RLS audit triggers missing. Manual audit inconsistent. | **P1** |
| **Cross-Tenant Data Leak** | ❌ **FAIL** | Possible to read/write across tenants if `tenant_id` filter is omitted | **P0** |

---

## 2. RLS Compliance Audit (Detailed)

All tables created in **V16 migration** are non-compliant with the project's Fail-Closed RLS standard (established in V35).

| Table Name | RLS Enabled? | Policy Present? | Audit Trigger? | `tenant_id` No Default? |
| :--- | :--- | :--- | :--- | :--- |
| `customers` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |
| `customer_contacts` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |
| `crm_leads` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |
| `crm_opportunities` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |
| `crm_enquiries` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |
| `crm_follow_ups` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |
| `crm_communications` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |
| `crm_documents` | ❌ NO | ❌ NO | ❌ NO | ❌ NO (HAS DEFAULT) |

### 2.1 Critical Vulnerability: Fail-Open `tenant_id`
The `tenant_id` columns currently have a `DEFAULT` value (likely zero UUID). This is a **P0 security violation** because:
1. If the application layer fails to set the tenant context, the database will silently accept the default.
2. The RLS "fail-closed" design requires that **NO DEFAULT** exists, forcing an explicit value or a rejection by the database policy.

---

## 3. RBAC (Permission) Audit

The following permissions are correctly defined in `Permission.java` but functional coverage needs verification in the UI.

| Permission | Description | Applied to Controller? |
| :--- | :--- | :--- |
| `CRM.VIEW` | Read access to CRM dashboards | ✅ |
| `CRM.LEADS.MANAGE` | Create/Update/Delete Leads | ✅ |
| `CRM.OPPORTUNITIES.MANAGE` | Create/Update/Delete Opportunities | ✅ |
| `CRM.CUSTOMERS.VIEW` | View customer master data | ✅ |
| `CRM.CUSTOMERS.MANAGE` | Create/Update customer master data | ✅ |

---

## 4. Remediation Plan (V49 Migration)

To pass the C3 gate, a remediation migration (**V49**) must be executed.

### 4.1 Required SQL Actions
1. **DROP DEFAULT**: Remove `DEFAULT` from `tenant_id` on all 8 tables.
2. **ENABLE RLS**: `ALTER TABLE ... ENABLE ROW LEVEL SECURITY;`
3. **ADD POLICY**: `CREATE POLICY tenant_isolation_policy ON ... USING (rls_tenant_isolation_check(tenant_id));`
4. **ADD TRIGGER**: `CREATE TRIGGER trg_rls_audit AFTER ... EXECUTE FUNCTION log_rls_access_auto();`

---

## 5. Security Audit Log (C3 Exit Criteria)

| Criterion | Status | Evidence |
| :--- | :--- | :--- |
| RLS enabled on all module tables | ❌ FAIL | Section 2 |
| `tenant_id` column has no default value | ❌ FAIL | Section 2.1 |
| RLS isolation policy `tenant_isolation_policy` exists | ❌ FAIL | Section 2 |
| RLS audit triggers `trg_rls_audit` exist | ❌ FAIL | Section 2 |
| RBAC permissions covering all module APIs | ✅ PASS | Section 3 |

---

## 6. Next Steps

1. **PROPOSE V49 MIGRATION**: Draft and verify the migration script in a Testcontainers environment.
2. **SECURITY RETEST**: Once V49 is applied, re-run `RlsEnforcementTest` to confirm isolation.
3. **C4 GATE**: Only proceed to Integrations and E2E (C4) after C3 remediation is verified.

---

## 7. Sign-Off

| Role | Name | Date | Status |
| :--- | :--- | :--- | :--- |
| Security Lead | — | 2026-12-10 | ❌ **FAIL (RLS BLOCKED)** |
| Project Execution Lead | — | — | ⏳ PENDING REMEDIATION |