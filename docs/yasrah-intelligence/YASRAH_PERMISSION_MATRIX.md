# YASRAH GLASS INTELLIGENCE — Canonical Permission & Feature Matrix

**Document Status:** Phase 0 Canonical Deliverable (Shard A)  
**Grounded In:** `UserRole.java`, `RbacModule.java`, `PermissionAction.java`, `Permission.java`, `RecordScope.java`, `PermissionService.java`, `RbacPermissionEngine.java`, `AuthorizationEvaluator.java`, `FeatureRegistryCatalog.java`, `apps/web/src/platform/authorization/{permissions.ts,path-permissions.ts}`, `apps/mobile/src/platform/authorization/{role-access.ts,PermissionContext.tsx}`, `V20`/`V23`/`V25`/`V31`.

---

## 1. UserRole Inventory & `users_role_check` Alignment

`com.project.modules.identity.domain.model.UserRole` defines **36 baseline roles**, all of which are permitted by `V25__seed_default_users.sql` (`users_role_check`). *(Note: `V23` had 30 roles; `V25` added the 6 missing engineering/station roles.)*

| Tier / Hierarchy Level | Roles (`UserRole` Enum) | Scope / Portal Target |
|---|---|---|
| **Platform (1–10)** | `PLATFORM_SUPER_ADMIN` (1), `PLATFORM_ADMIN` (5), `PLATFORM_SUPPORT` (10), `PLATFORM_SUPPORT_ADMIN` (10) | `isPlatformRole() == true`; cross-tenant only via `CrossCompanyAccessGrantEntity` (for `PLATFORM_SUPER_ADMIN`) |
| **Company Executive / Admin (20–30)** | `COMPANY_OWNER` (20), `COMPANY_SUPER_ADMIN` (20), `COMPANY_ADMIN` (30), `ADMIN` (30) | Full `ALL_COMPANY_PERMISSIONS`, `RecordScope.COMPANY` |
| **Company Managers (40)** | `DEPARTMENT_MANAGER`, `MANAGER`, `SALES_MANAGER`, `PROCUREMENT_MANAGER`, `STORE_MANAGER`, `PRODUCTION_MANAGER`, `QUALITY_MANAGER`, `DISPATCH_MANAGER`, `FINANCE_MANAGER` | Department or Company visibility (`COMPANY_WIDE_ROLES` includes all except `DEPARTMENT_MANAGER` & `STORE_MANAGER` in `AuthorizationEvaluator`) |
| **Supervisors (50)** | `SUPERVISOR`, `PRODUCTION_SUPERVISOR` | `RecordScope.DEPARTMENT` / Branch-assigned |
| **Functional Specialists & Operators (60)** | `EXECUTIVE`, `SALES_EXECUTIVE`, `ESTIMATOR`, `ACCOUNTANT`, `QC_INSPECTOR`, `QC`, `PRODUCTION_OPERATOR`, `OPERATOR`, `CUTTING_OPERATOR`, `GRINDING_OPERATOR`, `TEMPERING_OPERATOR`, `IGU_ASSEMBLY_OPERATOR`, `ASSEMBLY_OPERATOR`, `PACKING_OPERATOR`, `PACKING` | `RecordScope.OWN` / `ASSIGNED` (except `ACCOUNTANT` in `COMPANY_WIDE_ROLES`) |
| **Read-Only / Audit (80)** | `AUDITOR`, `VIEWER` | Read-only across permitted ERP modules (`RecordScope.COMPANY`) |
| **M3 Portal Roles (Planned `V50`)** | `CUSTOMER_PORTAL_USER` (90), `DEALER_ADMIN` (85), `DEALER_USER` (90) | Strict **customer-bound** scope via `portal_account_links` (`user_id ↔ customer_id`); `users_role_check` updated in `V50`. Architect/Contractor tiers handled via `portal_tier` (`CUSTOMER`, `DEALER`, `ARCHITECT`, `CONTRACTOR`). |

---

## 2. RBAC Building Blocks (`authorization` Module)

### 2.1 `RbacModule` (13 Baseline → 19 Target)
**Baseline 13 (`RbacModule.java`):** `COMPANY_ADMINISTRATION`, `HR_WORKFORCE`, `PROCUREMENT`, `INVENTORY`, `PRODUCTION`, `SALES_CRM`, `PROJECTS_SITE`, `FINANCE`, `QUALITY`, `DISPATCH_LOGISTICS`, `REPORTING`, `DOCUMENTS`, `NOTIFICATIONS`.  
**Planned Additions:**
- **M1:** `GLASS_ENGINEERING` (`GLASS_CONFIGURATOR`, `CUTTING_OPTIMIZATION_AI`)
- **M3:** `CUSTOMER_PORTAL` (`CUSTOMER_PORTAL`)
- **M4:** `SMART_FACTORY` (`SMART_FACTORY`), `B2B_CPQ` (`B2B_CPQ`)
- **M5:** `AI_COPILOT` (`YASRAH_AI_COPILOT`), `BI_ANALYTICS` (`BI_CONSOLIDATION`)

### 2.2 `PermissionAction` (15 Actions, `V31` Constraint)
`VIEW`, `CREATE`, `EDIT`, `UPDATE`, `DELETE`, `APPROVE`, `REJECT`, `EXECUTE`, `COMPLETE`, `CANCEL`, `EXPORT`, `PRINT`, `ASSIGN`, `CONFIGURE`, `MANAGE`.

### 2.3 `RecordScope` Hierarchy (`RbacPermissionEngine`)
Rank order enforced by `RbacPermissionEngine`:  
`NONE (0)` < `OWN (1)` < `ASSIGNED (2)` < `DEPARTMENT (3)` < `BRANCH (4)` < `COMPANY (5)`  
*(M3 adds customer-ownership enforcement in `AuthorizationEvaluator` via `PortalAccountLink` so `CUSTOMER_PORTAL_USER` / `DEALER_*` can never cross `customer_id` even within the same `tenant_id`.)*

### 2.4 Resolution Precedence (`PermissionService` + `RbacPermissionEngine`)
1. Base `UserRole` enum grants (`PermissionService.ROLE_PERMISSIONS` + `RbacPermissionEngine.seedBaseRolePermissions`).
2. Legacy `company_roles` (`CompanyRoleLookupPort`) + `users.custom_permissions_json` (company-scoped only; `PLATFORM.*` stripped).
3. Multi-role assignments in `rbac_user_roles` → `rbac_role_permissions` (merged `maxScope`).
4. Explicit `rbac_user_permission_overrides` — **explicit `DENY` always wins over any `ALLOW`** (deny-by-default).
5. `AuthorizationEvaluator.allow(auth, perm, featureKey)` checks: authenticated & active user → matching `TenantContext` → tenant status not `SUSPENDED`/`DEACTIVATED` → `FeatureAccessService.isEnabledForTenant(tenantId, featureKey)`.

---

## 3. Canonical Mapping: Backend `Permission` ↔ Web `ModulePermission` ↔ Mobile `role-access.ts`

### 3.1 Baseline Mapping (47 Backend `Permission` Codes ↔ 35 Web `ModulePermission` Strings)

| Domain / Area | Backend `Permission` (`code()`) | Web `ModulePermission` (`permissions.ts`) | Web `PATH_PERMISSIONS` (`path-permissions.ts`) | Mobile (`role-access.ts` / `PermissionContext.tsx`) |
|---|---|---|---|---|
| **Platform** | `PLATFORM.SUPER_ADMIN`, `PLATFORM.COMPANY.MANAGE`, `PLATFORM.USER.MANAGE`, `PLATFORM.ROLE.MANAGE`, `PLATFORM.SUBSCRIPTION.MANAGE`, `PLATFORM.CONFIGURATION.MANAGE`, `PLATFORM.SECURITY.MANAGE`, `PLATFORM.FEATURE_CONFIGURATION.MANAGE`, `PLATFORM.AUDIT_LOG.VIEW`, `PLATFORM.MONITORING.VIEW` | `platform:super-admin`, `platform:companies:manage`, `platform:users:manage`, `platform:roles:manage`, `platform:features:manage`, `platform:audit:view`, `platform:system:view` | `/platform-admin` (role-checked in `PlatformAdminGuard` & `canAccessPath`) | Platform roles blocked from shop-floor mobile ops unless tenant-scoped |
| **Company & Org** | `COMPANY.ADMIN`, `COMPANY.USER.{VIEW,CREATE,UPDATE,DEACTIVATE}`, `ORGANIZATION.MANAGE` | `organization:manage` | `/master-data`, `/settings` | `canAccessInventory`/`canManageOrders` (`ADMIN`, `MANAGER`) — **gap: align to `PermissionContext` in M6** |
| **CRM** | `CRM.MANAGE`, `CRM.CUSTOMER.{VIEW,CREATE,UPDATE,DELETE}` | `crm:manage` | `/crm`, `/customers` | N/A (Web-only) |
| **Sales** | `SALES.{READ,WRITE}`, `SALES.QUOTATION.{VIEW,CREATE,APPROVE}` | `sales:read`, `sales:write` | `/sales`, `/quotations`, `/sales-orders` | `canManageOrders` (`ADMIN`, `MANAGER`) / `canAccessRecords` |
| **Site Survey** | *(No dedicated `Permission` enum yet; guarded via `GLASS_ENGINEERING.MANAGE` / `SALES.WRITE`)* | `site-survey:manage` *(absent from `MODULE_PERMISSION_BACKEND_CODES`!)* | `/site-surveys` | `/survey` drawer item (unrestricted in `role-access.ts`!) — **harden in M1/M6** |
| **Procurement** | `PROCUREMENT.{READ,WRITE}` | `procurement:manage` | `/purchasing`, `/procurement`, `/requisitions`, `/supplier-quotations`, `/grns`, `/inspections`, `/invoices`, `/returns`, `/warehouses` | N/A |
| **Inventory** | `INVENTORY.{READ,WRITE}`, `INVENTORY.STOCK.{VIEW,ADJUST,TRANSFER}` | `inventory:read`, `inventory:write` | `/inventory`, `/inventory/*`, `/materials`, `/bom`, `/packing`, `/dispatch` | `canAccessInventory` (`ADMIN`, `MANAGER`), `canPerformPacking` (`ADMIN`, `MANAGER`, `PACKING`) |
| **Glass Engineering** | `GLASS_ENGINEERING.MANAGE` | `glass-engineering:manage` | `/estimations` *(Note: `/cutting-optimization` currently maps to `production:execute`!)* | N/A (M2 adds `/passport` mobile lookup) |
| **Glass 3D Studio** | `GLASS3D.{VIEW,MANAGE}` | `glass3d:{view,create,edit,upload,approve,publish,export,manage-templates,settings}` | `/glass3d/*` | N/A |
| **Production & Stations** | `PRODUCTION.EXECUTE`, `PRODUCTION.ORDER.{VIEW,CREATE,UPDATE}` | `production:execute`, `production:{cutting,grinding,tempering,assembly}` | `/planning`, `/machines`, `/orders`, `/job-cards`, `/scan`, `/scan?station=*`, `/work-centers`, `/shift-handovers`, `/wip`, `/routings`, `/maintenance` | `canManageOperations` (`ADMIN`, `MANAGER`, `OPERATOR`), `canViewDowntime` |
| **Projects** | `PROJECTS.{MANAGE,VIEW,WRITE}` | `projects:manage` | `/projects` | Covered under site operations workflows |
| **Quality** | `QUALITY.INSPECT`, `QUALITY.INSPECTION.{CREATE,APPROVE}` | `quality:inspect` | `/qc`, `/quality-control` | `canPerformQc` (`ADMIN`, `MANAGER`, `QC`) |
| **Finance** | `FINANCE.{READ,WRITE}` | `finance:read` *(Note: no `finance:write` in web `permissions.ts` yet)* | `/finance` | **Prohibited offline** (ADR-0001) |
| **Reporting & Audit** | `REPORTING.VIEW`, `AUDIT.VIEW` | `reporting:view` | `/dashboard`, `/reports`, `/production-reports`, `/audit`, `/notifications` | `canViewReports` (`ADMIN`, `MANAGER`, `AUDITOR`) |

### 3.2 Planned Permission Additions (M1–M6)
All new permissions MUST be added atomically across `Permission.java`, `PermissionService.java`, `RbacPermissionEngine.java`, `permissions.ts`, `MODULE_PERMISSION_BACKEND_CODES`, and `path-permissions.ts`:
- **M1 (Domain B):** `GLASS.CONFIG.MANAGE`, `CUTTING.OPTIMIZE`, `CUTTING.EXPORT`, `PLANNING.SCHEDULE`, `PASSPORT.VIEW`, `PASSPORT.TRACE`, `QUALITY.NCR.MANAGE`, `COST_INTELLIGENCE.VIEW`, `APPROVAL.DECIDE`
- **M3 (Domain D):** `PORTAL.DASHBOARD.VIEW`, `PORTAL.QUOTE.VIEW`, `PORTAL.QUOTE.DECIDE`, `PORTAL.ORDER.VIEW`, `PORTAL.PASSPORT.VIEW`, `PORTAL.INVOICE.VIEW`, `PORTAL.TICKET.MANAGE`
- **M4 (Domain C/D+/E):** `SMART_FACTORY.VIEW`, `SMART_FACTORY.CONFIGURE`, `OEE.VIEW`, `B2B_CPQ.USE`, `FLEET.MANAGE`, `WARRANTY.CLAIM.MANAGE`
- **M5 (Domain F/G):** `BI.EXECUTIVE.VIEW`, `BI.CONSOLIDATION.VIEW`, `AI.COPILOT.QUERY`, `AI.COPILOT.PROPOSE`, `AI.APPROVAL.DECIDE`
- **M6 (Domain H):** `INTEGRATION.MARKETPLACE.MANAGE`, `GST.COMPLIANCE.MANAGE`, `SSO_MFA.MANAGE`, `SAAS_ADMIN.METER.VIEW`

---

## 4. Centralized Feature Registry (`FeatureRegistryCatalog`) & Fail-Closed Seeding

### 4.1 Baseline Features (`FeatureRegistryCatalog.defaultDefinitions()`)
Baseline seeds **13 top-level modules** (`CRM`, `SALES`, `ESTIMATION`, `PROCUREMENT`, `INVENTORY`, `PRODUCTION`, `QUALITY`, `PACKING`, `DISPATCH`, `FINANCE`, `REPORTS`, `ORGANIZATION`, `GLASS_3D_STUDIO`) and **28 subfeatures** (total **41** entries). Note: `FINANCE` & `FINANCE.CUSTOMER_INVOICE` already demonstrate fail-closed (`defaultAvailable = false`).

### 4.2 Target Feature Keys & `default_available` Lifecycle (M1–M6)
Every new feature MUST be seeded in `platform_features` with **`default_available = false`** and only flipped to enabled for verified tenants (or `default_available = true` upon milestone release sign-off):

| Milestone | Feature Keys to Register in `FeatureRegistryCatalog` + Flyway | Initial `default_available` | Guarded API Prefix (`FeatureAndBoundaryInterceptor`) |
|---|---|---|---|
| **M1 (`V44`)** | `GLASS_CONFIGURATOR`, `CUTTING_OPTIMIZATION_AI`, `ADVANCED_PLANNING`, `DIGITAL_PASSPORT`, `QUALITY_INTELLIGENCE`, `COST_INTELLIGENCE` | `false` | `/api/v1/glass-configurations`, `/api/v1/cutting-optimization`, `/api/v1/planning`, `/api/v1/passports`, `/api/v1/qc/ncr`, `/api/v1/finance/manufacturing-costs` |
| **M3 (`V50`)** | `CUSTOMER_PORTAL` | `false` | `/api/v1/portal/**` |
| **M4 (`V57`)** | `SMART_FACTORY`, `B2B_CPQ`, `FACADE_FLEET` | `false` | `/api/v1/smart-factory/**`, `/api/v1/portal/cpq/**`, `/api/v1/projects/facade/**`, `/api/v1/fleet/**` |
| **M5 (`V61`)** | `BI_CONSOLIDATION`, `YASRAH_AI_COPILOT` | `false` | `/api/v1/bi/**`, `/api/v1/ai/**` |
| **M6 (`V65`)** | `ENTERPRISE_INTEGRATIONS`, `INDIA_GST`, `SAAS_METERING` | `false` | `/api/v1/integrations/marketplace/**`, `/api/v1/finance/gst/**`, `/api/v1/platform/metering/**` |

---

## 5. Identified Authorization Gaps to Close
1. **Mobile Role-String Drift:** `apps/mobile/src/platform/authorization/role-access.ts` checks hardcoded `'ADMIN' | 'MANAGER' | 'OPERATOR' | 'QC' | 'PACKING' | 'AUDITOR'` instead of the 36-role hierarchy (`COMPANY_ADMIN`, `CUTTING_OPERATOR`, `QC_INSPECTOR`, etc.) or `MobilePermissionContext.hasPermission(...)`. Remediate in M2/M6.
2. **Web `site-survey:manage` & `/cutting-optimization` Mapping:** `site-survey:manage` has no entry in `MODULE_PERMISSION_BACKEND_CODES` (falls back to static `ROLE_PERMISSION_MAP`), and `/cutting-optimization` maps to `production:execute` instead of `glass-engineering:manage`. Align in M1/M2.
3. **Portal Customer Binding:** `AuthorizationEvaluator` currently checks `tenantId`, `branchId`, `departmentId`, `ownerId`, and `assignedToId`. M3 must add `hasCustomerAccess(Authentication, UUID customerId)` backed by `portal_account_links` so portal users can never spoof `customer_id` via query parameters or request bodies.
