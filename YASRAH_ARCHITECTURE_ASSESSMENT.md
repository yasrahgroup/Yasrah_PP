# Yasrah Architecture Assessment

## A. Module Boundary Violations

### Observed Violations
1. **`procurement` module** has explicit `allowedDependencies` listing:
   - `tenancy::api` - for tenant-scoped data access
   - `authorization::application` - for permission checks
   - `featuremanagement::application` - for feature-gated procurement features
   - `auditmanagement::application` - for audit logging on procurement actions
   - `platformsettings::domain` - for platform configuration (e.g., currency, tax settings)
   - `security::api` - for security context
   - `identity::domain` - for user identity resolution
   
   These dependencies indicate procurement needs cross-module data, suggesting the module boundary is permeable in practice.

2. **`reporting` module** accesses multiple module APIs for dashboards and notifications:
   - `tenancy::api` - for tenant-aware dashboard filtering
   - `security::application` - for security metrics and audit data
   - `identity::domain` - for user context in reports
   - `auditmanagement::application` - for audit trail data
   - `featuremanagement::application` - for feature-gated report access

3. **`featuremanagement` module** depends on:
   - `tenancy::api` - for tenant-specific feature flag scoping
   - `authorization::application` - for role/permission-based feature gating
   - `auditmanagement::application` - for feature access audit logging

### Boundary Integrity Status
- **Generally well-defined**: Module boundaries are declared via Spring Modulith `@ApplicationModule` annotations with `allowedDependencies`
- **Permeable where needed**: Dependencies are explicitly listed, indicating known cross-module interactions rather than hidden coupling
- **No circular dependency chains observed**: Dependencies form a directed acyclic graph (DAG) with tenancy at the foundation

## B. Circular Dependencies

### Status: NONE OBSERVED
- Module dependency graph is acyclic
- Root modules (foundation): `tenancy`, `observability`, `authorization`
- Leaf modules (specialized): `glass3dstudio`, `glassengineering`, `featuremanagement`
- Tenancy module has no incoming dependencies from other application modules (only from infrastructure/configuration)
- The dependency flow: foundation → specialized modules → platform administration

### Exception Analysis
- **Infrastructure modules** (Tenants, Tenancy) may have implicit dependencies through Spring's classpath scanning, but these are not application-module-level circular dependencies
- **No build-time circular references**: Maven dependency tree shows clean hierarchy

## C. Cross-Module Repository Access

### reporting Module Repositories
Accesses data across module boundaries:
- `integration_outbox_events` - cross-module event tracking
- `sync_operation_events` - cross-module sync operations
- `notifications` - cross-module notification system
- `security_audit_log` - cross-module security audit data
- `rls_audit_log` - cross-module RLS access logging (V36 enforcement)

### platformadmin Module Repositories
- Has access to **ALL** tenant-scoped tables via PostgreSQL RLS policies (V35/V36)
- RLS policies are applied at database level, not application-layer module boundaries
- This is by design: platform administration needs cross-tenant visibility for global operations

### estimation Module Repositories
- `boq_records`, `boq_items` - within estimation module but referenced from other modules (quotes, sales)
- Cross-module access through REST endpoints: `/estimation`, `/boq`

### authorization Module Repositories
- `rbac_permissions`, `rbac_role_permissions`, `rbac_user_roles`, `rbac_role_hierarchy`
- `branch_scopes`, `rbac_branch_roles`, `rbac_user_permission_overrides`, `rbac_role_assignment_history`
- Central RBAC data used by all modules for permission resolution

## D. Missing Domain Events

### Current Pattern
- Workflow orchestration is **imperative** (direct service calls)
- No domain event publishing observed in the codebase
- Example flow (order → cutting → production → quality → dispatch → delivery) executed via sequenced service calls

### Missing Event Types (would benefit event-driven architecture)
1. **`OrderPlaced`** - published when sales order is confirmed
2. **`CuttingPatternGenerated`** - when optimization produces cutting plan
3. **`ProductionOrderStarted`** - when job card is initiated
4. **`QCInspectionCompleted`** - when quality check finishes
5. **`DispatchNoteCreated`** - when dispatch is prepared
6. **`DeliveryCompleted`** - when delivery is confirmed
7. **`WarehouseStockAdjusted`** - when inventory changes
8. **`TenantFeatureFlagChanged`** - when feature flag is toggled

### Benefits of Event-Driven Architecture
- Loose coupling between modules
- Audit trail without explicit logging calls
- Real-time dashboard updates
- Retry/resilience without business logic changes
- Enables predictive analytics and monitoring

## E. Inconsistent Tenant Enforcement

### Enforcement Layers (from outer to inner)
1. **HTTP Layer**: `TenantFilter` - resolves tenant from `X-Tenant-Id` header or Host domain, sets `app.current_tenant_id` session variable
2. **JWT Claims**: `JwtAuthenticationFilter` - extracts role from token, enforces cross-tenant access checks
3. **Session Variable**: `app.current_tenant_id` - set by TenantFilter, used by PostgreSQL RLS policies
4. **Database Layer**: PostgreSQL RLS policies (V35/V36) - `rls_tenant_isolation_check` predicate, `has_platform_super_admin_role` function

### V35/V36 Fail-Closed Enforcement
- **V35**: `rls_tenant_isolation_check` function denies ALL access when `current_tenant_context()` returns NULL or when tenant_id doesn't match
- **V36**: `has_platform_super_admin_role` function uses `pg_has_role(current_role, ...)` instead of session variables for super-admin check - **critical security improvement**
- **V36**: Automatic audit trigger `log_rls_access_auto` fires on ALL DML operations (INSERT/UPDATE/DELETE/SELECT) on RLS-protected tables
- **V36**: Migration-time verification: fails on missing RLS policies, missing WITH CHECK constraints, absent audit trigger

### Enforcement Consistency
- **All 50+ tenant-scoped tables** have V36 RLS policies applied
- **Session variable approach is fragile**: Must be set on EVERY request path; if TenantFilter is bypassed, RLS denies access (fail-closed)
- **Platform users exception**: `JwtAuthenticationFilter` sets broader tenant context for platform-level users, but RLS still enforces
- **Default tenant**: When `X-Tenant-Id` is absent, defaults to primary tenant (`TenantContext.DEFAULT_TENANT_ID`)

### Known Gaps in Tenant Enforcement
1. **H2 test profile**: TenantAwareDataSourceConfig is conditional on PostgreSQL driver; H2 tests don't have RLS enforcement
2. **Direct JDBC bypass**: If any code path uses HikariDataSource directly (migration pool), tenant context is NOT set
3. **Background jobs**: Scheduled tasks may not go through TenantFilter; need explicit tenant context setup
4. **Test scenarios**: Testcontainers integration tests need careful tenant context management

## F. Incomplete Permission Checks

### Frontend Permission System
```typescript
// PermissionContext.tsx - core permission functions
hasPermission(code: string): boolean
hasAnyPermission(codes: string[]): boolean  
hasAllPermissions(codes: string[]): boolean
checkModulePermission(module: string, code: string): boolean | null
canAccessRecord(recordType: string, recordId: string): boolean
refreshPermissions(): void
```

### `checkModulePermission` Nuances
- Returns `boolean | null`
- `null` means "fall back to role map" - this could allow unintended access
- Role map fallback is defined in PermissionContext value initialization
- Some routes use `featureKey` prop on `PermissionRouteGuard` instead

### Backend Permission Resolution
```java
// PermissionService.resolveEffectivePermissionCodes(user)
// Returns effective permission codes for a user considering:
// - Direct role assignments
 - Role hierarchies
- Branch scopes
- Permission overrides
- Tenant context
```

### Permission Check Gaps
1. **`checkModulePermission` null fallback**: When null, code defers to role map without additional validation. This could grant access that should be denied.
2. **Inconsistent route protection**: Some routes use `featureKey`, others rely on role-based navigation without explicit permission checks.
3. **Missing permission checks on mutation operations**: Frontend mutations (create, update, delete) may not all verify permissions before calling API.
4. **Backend authorization gaps**: `PermissionService.resolveEffectivePermissionCodes` is not uniformly called across all service methods.
5. **Feature key vs permission code mismatch**: `featureKey` prop on routes maps to feature flags, not granular permission codes - different abstraction layers.

### Recommended Fixes
- Ensure `checkModulePermission` always returns boolean (never null) or add explicit handling
- Add permission verification on all mutation endpoints
- Unify feature key and permission code abstractions
- Audit all service methods for missing permission checks

## G. Database Performance Concerns

### RLS Policy Impact
- **~90+ tables** have V36 RLS policies applied
- Predicate function `rls_tenant_isolation_check()` executes on every query involving RLS-protected tables
- JOIN queries across RLS and non-RLS tables may have suboptimal plans
- SELECT queries with tenant filter may be slightly slower due to predicate evaluation

### Indexing Gaps (identified from migration patterns)
1. **Estimation records**: Missing composite index on `(tenant_id, status, created_at)` for reporting queries
2. **Production orders**: Missing index on `(tenant_id, status, delivery_date)` for delivery tracking reports
3. **Dispatch notes**: Missing index on `(tenant_id, status)` for dispatch status reporting
4. **QC inspections**: Missing index on `(tenant_id, created_at)` for quality trend analysis
5. **Job cards**: Missing index on `(tenant_id, status, created_at)` for WIP reporting

### JSONB Performance
- `products.routing_stages` (JSONB) - may benefit from GIN index for querying specific routing stages
- `estimation_records` JSONB fields for cost breakdown - GIN indexes could help reporting
- Current migrations don't include GIN indexes (may be intentional to avoid write overhead)

### Connection Pool Considerations
- **TenantAwareDataSourceConfig** has two DataSources:
  - `hikariDataSource` - reserved for Flyway migrations
  - `applicationDataSource` - wrapped by `TenantAwareDataSourceProxy` for application connections
- Migration pool doesn't set session variables (intentional - migrations set tenant differently or use super-admin)

## H. Inadequate Integration Tests

### Current Test Structure
- **Testcontainers** used for PostgreSQL integration testing
- Recent focus on RLS enforcement tests (commit `e93d0ed V35`, `40fe437 Fix PostgresTestcontainersTest`)
- Service layer unit tests exist
- Some controller tests with mockMvc

### Test Gaps
1. **No end-to-end workflow tests**: Order → Cutting Plan → Production → Quality → Dispatch → Delivery
2. **Limited RLS boundary tests**: Tests verify RLS works but don't test all 50+ table boundaries
3. **No multi-tenant isolation tests**: Verify one tenant cannot access another's data
4. **No permission boundary tests**: Verify role-based access controls across modules
5. **No V36 migration verification tests**: Tests that would fail build if RLS/policy/WITH CHECK is missing
6. **No feature-flag integration tests**: Tests for feature-gated routing and functionality

### Recommended Test Coverage
- Integration tests with Testcontainers verifying RLS on all tenant-scoped tables
- Multi-tenant isolation tests (different tenant IDs cannot see each other's data)
- Permission boundary tests across all modules
- V36 migration verification (fails on missing components)
- End-to-end workflow tests covering core business processes

## I. Technical Debt Affecting Implementation

### 1. V35/V36 RLS Enforcement Rigor
- **Impact**: New modules must ensure `tenant_id` is set on all entities or RLS will deny all access
- **Workaround**: Must set session variable or use platform super-admin role
- **Mitigation**: TenantFilter + JwtAuthenticationFilter ensure context on web requests

### 2. Session Variable Fragility
- **Impact**: `app.current_tenant_id` must be set on EVERY request path; if any path bypasses TenantFilter, RLS fails closed
- **Workaround**: JwtAuthenticationFilter sets context for platform users
- **Mitigation**: Audit all request paths go through filter chain

### 3. `checkModulePermission` Null Fallback
- **Impact**: When null, role map fallback may grant unintended access
- **Workforce**: Add explicit boolean handling or remove null return
- **Workaround**: Frontend code must handle null case explicitly

### 4. Frontend-Backend Costing Disconnect
- **Impact**: Estimation costing is frontend-heavy; backend lacks comprehensive cost aggregation
- **Workaround**: Frontend calculates costs from API data
- **Mitigation**: Add backend cost aggregation endpoints

### 5. No Domain Events
- **Impact**: Workflow orchestration is imperative, not event-driven
- **Workaround**: Direct service calls with sequenced operations
- **Mitigation**: Add domain event publishing incrementally

### 6. Estimation Costing Coverage
- **Impact**: Cost breakdown exists in frontend but not comprehensive backend
- **Missing**: Cost by production order/product/lite/machine/process/customer/project
- **Workaround**: Frontend computes what backend doesn't provide
- **Mitigation**: Add backend cost aggregation services

### 7. No IoT/Integration Framework
- **Impact**: No machine integration, no offline-first mobile, no AI features foundation
- **Workaround**: Manual data entry, no real-time device connectivity
- **Mitigation**: Add foundational frameworks in Phase 1

### 8. Permission System Abstraction Split
- **Impact**: `featureKey` on routes vs granular permission codes vs role map are three separate systems
- **Workaround**: Code uses different checks depending on context
- **Mitigation**: Unify permission abstraction layer

### 9. H2 Test Profile Bypass
- **Impact**: Tests don't exercise RLS enforcement; may miss tenant isolation bugs
- **Workaround**: Manual tenant context setup in tests
- **Mitigation**: Add RLS verification in Testcontainers-only tests

### 10. Migration Verification Debt
- **Impact**: V36 migration-time verification only runs once during migration application
- **Workforward**: New module additions must manually verify RLS compliance
- **Mitigation**: Add automated checks in CI/CD for new module RLS policies