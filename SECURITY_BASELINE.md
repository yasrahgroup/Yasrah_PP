# Phase 0.5 Security Remediation - Baseline Report

## Executive Summary
This document establishes the security baseline for the Yasrah Glass ERP/MES platform. The current state shows a partially implemented fail-closed RLS enforcement (V35 migration) with several critical security findings that must be addressed before production release.

---

## 1. Current Security Architecture

### 1.1 Authentication & Authorization Stack
- **JWT-based authentication** with access/refresh tokens (HS256)
- **Spring Security** with stateless session management
- **Role-based access control (RBAC)** with platform and company roles
- **Multi-tenancy** via shared schema with `tenant_id` column on all tenant-scoped tables
- **Tenant context** managed via `ThreadLocal` and PostgreSQL session variables

### 1.2 Key Components
| Component | File | Status |
|-----------|------|--------|
| JWT Service | `JwtService.java` | Implemented |
| Auth Filter | `JwtAuthenticationFilter.java` | Implemented |
| Tenant Context | `TenantContext.java` | Implemented |
| Tenant Filter | `TenantFilter.java` | Implemented |
| Security Config | `SecurityConfig.java` | Implemented |
| RBAC Engine | `RbacPermissionEngine.java` | Implemented |
| Permission Service | `PermissionService.java` | Implemented |

---

## 2. Security Findings (Critical & High Severity)

### 2.1 Finding 1: Super-Admin Authorization Relies on Session-Controlled Variable
**Location:** `V35__rls_fail_closed_enforcement.sql` lines 7-17, 35-47
**Severity:** CRITICAL

**Issue:** The `has_platform_super_admin_role()` function uses `current_setting('app.current_user_role', true)` which is a PostgreSQL session variable that can be set by the application. This means the application itself can manufacture platform-super-admin privileges.

```sql
-- Current implementation (VULNERABLE)
CREATE OR REPLACE FUNCTION has_platform_super_admin_role() RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
    current_user_role TEXT;
BEGIN
    SELECT current_setting('app.current_user_role', true) INTO current_user_role;
    RETURN current_user_role = 'PLATFORM_SUPER_ADMIN';
END;
$$;
```

**Required Fix:** Implement database-role-based authorization where platform super admin is a real PostgreSQL role that cannot be granted by the application.

### 2.2 Finding 2: Required-Table Verification Uses Warnings Instead of Failures
**Location:** `V35__rls_fail_closed_enforcement.sql` lines 202-273
**Severity:** CRITICAL

**Issue:** The verification block at the end of V35 uses `RAISE WARNING` for missing RLS or policies instead of `RAISE EXCEPTION`. A successful migration can silently omit required tenant-scoped tables.

```sql
-- Current implementation (INSUFFICIENT)
IF array_length(missing_rls, 1) > 0 THEN
    RAISE WARNING 'Tables missing RLS: %', array_to_string(missing_rls, ', ');
END IF;

IF array_length(missing_policy, 1) > 0 THEN
    RAISE WARNING 'Tables missing tenant_isolation_policy: %', array_to_string(missing_policy, ', ');
END IF;
```

**Required Fix:** Change to `RAISE EXCEPTION` to fail the migration if any required table is missing RLS or policies.

### 2.3 Finding 3: Missing Explicit USING and WITH CHECK Policies
**Location:** `V35__rls_fail_closed_enforcement.sql` lines 124-129
**Severity:** HIGH

**Issue:** The policy only defines `USING` clause but no `WITH CHECK` clause. This means INSERT/UPDATE operations are not validated against the same policy, allowing potential cross-tenant writes.

```sql
-- Current implementation (MISSING WITH CHECK)
EXECUTE format(
    'CREATE POLICY tenant_isolation_policy ON %I USING (
        rls_tenant_isolation_check(tenant_id)
    )',
    tbl
);
```

**Required Fix:** Add explicit `WITH CHECK` clause matching the `USING` clause.

### 2.4 Finding 4: Audit-Log Access Model Not Enforced
**Location:** `V35__rls_fail_closed_enforcement.sql` lines 149-171
**Severity:** HIGH

**Issue:** The `rls_audit_log` table has a policy that allows both platform super admin AND tenant-scoped access (`tenant_id = current_tenant_context()`). The documentation states platform-only access but the implementation allows tenant access.

```sql
-- Current implementation (MISMATCH)
CREATE POLICY tenant_isolation_policy ON rls_audit_log USING (
    has_platform_super_admin_role()
    OR tenant_id = current_tenant_context()  -- This allows tenant access!
);
```

**Required Fix:** Align policy with documented intent (platform-only) or document tenant-scoped model explicitly.

### 2.5 Finding 5: Automatic RLS Denial Auditing Not Implemented
**Location:** `V35__rls_fail_closed_enforcement.sql` lines 173-190
**Severity:** HIGH

**Issue:** The `log_rls_access` function exists but is never called from the RLS policies. There is no trigger or mechanism to automatically log RLS denials.

**Required Fix:** Implement automatic audit logging via triggers or modify the RLS check function to log denials.

### 2.6 Finding 6: Application Database Role Privileges Not Verified
**Severity:** HIGH

**Issue:** No evidence that the application database user:
- Is NOT a superuser
- Does NOT have BYPASSRLS
- Cannot grant itself privileged roles
- Cannot alter security-sensitive policies
- Does not use migration owner account

**Required Fix:** Add SQL-based verification in migration or startup validation.

### 2.7 Finding 7: PostgreSQL Testcontainers Coverage Incomplete
**Location:** `RlsEnforcementTest.java`, `PostgresTestcontainersTest.java`
**Severity:** HIGH

**Issue:** Current tests cover basic tenant isolation but miss:
- Cross-tenant updates/deletes
- Missing/empty/invalid context scenarios
- Forged platform-super-admin claims
- Connection pool reuse across tenant transitions
- Background job tenant context
- Nested transactions with tenant switching

### 2.8 Finding 8: Migration Compatibility Not Verified
**Severity:** HIGH

**Issue:** No verification of:
- Clean database installation (from scratch)
- Upgrade from V34 schema
- Migration ordering with existing tenant data
- Tenant uniqueness constraints
- Existing indexes and foreign keys

### 2.9 Finding 9: Testcontainers Shutdown Connection-Refused Error
**Severity:** MEDIUM

**Issue:** Reported unresolved connection-refused error during Testcontainers shutdown. Need investigation of:
- Spring application context shutdown order
- Scheduled executors and async task cancellation
- Connection pool cleanup
- Container lifecycle management
- JVM shutdown hooks

---

## 3. Affected Files Requiring Changes

### Backend (Security Workstream)
| File | Required Changes |
|------|------------------|
| `V35__rls_fail_closed_enforcement.sql` | Fix super-admin auth, add WITH CHECK, fail-closed verification, audit log policy, auto-audit |
| `JwtAuthenticationFilter.java` | Set `app.current_user_role` session variable from JWT claims |
| `TenantFilter.java` | Set `app.current_tenant_id` session variable |
| New migration | Database role verification, platform super admin role creation |
| `RlsEnforcementTest.java` | Expand test coverage per Finding 7 |
| New integration test | Migration compatibility tests |
| `PostgresTestcontainersTest.java` | Fix shutdown issues |

### Frontend (No security-sensitive changes allowed)
- Frontend workstream must NOT modify any backend security components

---

## 4. Verification Requirements

### 4.1 Security Gate Criteria (All Must Pass)
- [ ] Super-admin authorization uses database role membership only
- [ ] Required-table verification fails migration on missing RLS/policies
- [ ] All tenant-scoped tables have explicit USING AND WITH CHECK policies
- [ ] Audit-log access model documented and enforced correctly
- [ ] Automatic RLS denial auditing implemented and tested
- [ ] Application database role verified (not superuser, no BYPASSRLS, etc.)
- [ ] PostgreSQL integration tests cover all scenarios in Finding 7
- [ ] Migration compatibility verified (clean install + upgrade)
- [ ] Testcontainers shutdown clean without errors

### 4.2 Evidence Required
- SQL query output showing application role privileges
- Testcontainers test execution logs with assertions
- Migration execution logs (clean + upgrade)
- Independent security review sign-off

---

## 5. Workstream Coordination

### Security Workstream (Agent A, B, C, J)
- **Agent A** (Security Architect): Super-admin auth design, audit log model
- **Agent B** (PostgreSQL Engineer): Migration fixes, RLS policies, WITH CHECK
- **Agent C** (Backend Security Engineer): JWT/Tenant filter integration, role verification
- **Agent J** (Independent Reviewer): Independent verification of all fixes

### Frontend Workstream (Agent D, E, F, G, H, I)
- **Independent** of security workstream
- **Must not modify** any backend security files
- **Coordinate** on API contracts only

---

## 6. Status Summary

| Finding | Status | Owner |
|---------|--------|-------|
| 1. Super-admin auth via session variable | OPEN | Agent A, B |
| 2. Required-table warnings vs failures | OPEN | Agent B |
| 3. Missing WITH CHECK policies | OPEN | Agent B |
| 4. Audit-log access mismatch | OPEN | Agent A, B |
| 5. No automatic RLS denial auditing | OPEN | Agent B, C |
| 6. App DB role not verified | OPEN | Agent B, C |
| 7. Incomplete Testcontainers coverage | OPEN | Agent C |
| 8. Migration compatibility unverified | OPEN | Agent B |
| 9. Testcontainers shutdown error | OPEN | Agent C |

**Overall Phase 0.5 Status:** IN PROGRESS - CRITICAL FINDINGS OPEN
**Production Release:** BLOCKED