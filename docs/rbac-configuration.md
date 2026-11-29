# Yasrah Glass ERP - RBAC Configuration Guide

## Overview

This document describes the Role-Based Access Control (RBAC) configuration for the Yasrah Glass ERP system. The system implements a granular permission model with:

- **13 ERP Modules** (RbacModule enum)
- **10 Granular Actions** (PermissionAction enum)
- **5 Data Scopes** (RecordScope enum)
- **30+ Pre-defined Roles** with specific module/action/scope combinations

## Module Definitions

| Module Key | Display Name | Feature Key |
|------------|-------------|-------------|
| COMPANY_ADMINISTRATION | Company Administration | COMPANY_ADMIN |
| HR_WORKFORCE | HR & Workforce Management | HR_WORKFORCE |
| PROCUREMENT | Procurement & Purchase | PROCUREMENT |
| INVENTORY | Inventory & Warehouse | INVENTORY |
| PRODUCTION | Production Management | PRODUCTION |
| SALES_CRM | Sales & CRM | SALES_CRM |
| PROJECTS_SITE | Project & Site Operations | PROJECTS |
| FINANCE | Finance & Accounts | FINANCE |
| QUALITY | Quality Management | QUALITY |
| DISPATCH_LOGISTICS | Dispatch & Logistics | DISPATCH |
| REPORTING | Reports & Analytics | REPORTING |
| DOCUMENTS | Document Management | DOCUMENTS |
| NOTIFICATIONS | Notifications & Communication | NOTIFICATIONS |

## Permission Actions

| Action | Description |
|--------|-------------|
| VIEW | Read-only access to module data |
| CREATE | Create new records |
| EDIT | Modify existing records |
| DELETE | Delete records |
| APPROVE | Approve workflow transitions |
| REJECT | Reject workflow transitions |
| EXPORT | Export data (Excel, PDF, etc.) |
| PRINT | Print documents/reports |
| ASSIGN | Assign records to users/departments |
| CONFIGURE | Configure module settings |

## Data Scopes (Hierarchical)

| Scope | Rank | Description |
|-------|------|-------------|
| NONE | 0 | No data access |
| OWN | 1 | Only records owned by user |
| ASSIGNED | 2 | Records assigned to user |
| DEPARTMENT | 3 | Records in user's department |
| BRANCH | 4 | Records in user's branch |
| COMPANY | 5 | All records in company |

## Role Definitions

### Platform Roles (Global)

| Role | Scope | Description |
|------|-------|-------------|
| PLATFORM_SUPER_ADMIN | PLATFORM | Full platform administration |
| PLATFORM_ADMIN | PLATFORM | Platform administration |
| PLATFORM_SUPPORT | PLATFORM | Platform support access |
| PLATFORM_SUPPORT_ADMIN | PLATFORM | Platform support with admin rights |

### Company Executive Roles

| Role | Scope | Description |
|------|-------|-------------|
| COMPANY_OWNER | COMPANY | Full company access |
| COMPANY_SUPER_ADMIN | COMPANY | Full company access |
| COMPANY_ADMIN | COMPANY | Full company access |
| ADMIN | COMPANY | Full company access |
| MANAGER | COMPANY | Full company access |
| DEPARTMENT_MANAGER | COMPANY | Department-level access |

### Sales & CRM Roles

| Role | Key Permissions | Data Scope |
|------|-----------------|------------|
| EXECUTIVE | SALES_CRM (VIEW, CREATE, EDIT, EXPORT, PRINT), REPORTING (VIEW) | OWN |
| SALES_EXECUTIVE | SALES_CRM (VIEW, CREATE, EDIT, EXPORT, PRINT), REPORTING (VIEW) | OWN |
| SALES_MANAGER | SALES_CRM (VIEW, CREATE, EDIT, APPROVE, REJECT, EXPORT, PRINT, ASSIGN) | DEPARTMENT |

### Procurement & Inventory Roles

| Role | Key Permissions | Data Scope |
|------|-----------------|------------|
| PROCUREMENT_MANAGER | PROCUREMENT (VIEW, CREATE, EDIT, APPROVE, REJECT, EXPORT, PRINT), INVENTORY (VIEW), REPORTING (VIEW) | COMPANY |
| STORE_MANAGER | INVENTORY (VIEW, CREATE, EDIT, APPROVE, EXPORT, PRINT) | BRANCH |

### Production Management Roles

| Role | Key Permissions | Data Scope |
|------|-----------------|------------|
| PRODUCTION_MANAGER | PRODUCTION (VIEW, CREATE, EDIT, APPROVE, ASSIGN, EXPORT, PRINT) | COMPANY |
| PRODUCTION_SUPERVISOR | PRODUCTION (VIEW, CREATE, EDIT, ASSIGN, PRINT), INVENTORY (VIEW, EDIT), QUALITY (VIEW, CREATE) | DEPARTMENT |

### Production Station-Specific Roles (Granular Access)

These roles are designed for operators working at specific production stations. They only see the modules relevant to their station.

| Role | Modules & Actions | Data Scope | Navigation Access |
|------|-------------------|------------|-------------------|
| **CUTTING_OPERATOR** | PRODUCTION (VIEW, EDIT), INVENTORY (VIEW), NOTIFICATIONS (VIEW) | ASSIGNED | Glass Cutting station only |
| **GRINDING_OPERATOR** | PRODUCTION (VIEW, EDIT), INVENTORY (VIEW), NOTIFICATIONS (VIEW) | ASSIGNED | Edge Grinding station only |
| **TEMPERING_OPERATOR** | PRODUCTION (VIEW, EDIT), INVENTORY (VIEW), NOTIFICATIONS (VIEW) | ASSIGNED | Tempering station only |
| **IGU_ASSEMBLY_OPERATOR** | PRODUCTION (VIEW, EDIT), INVENTORY (VIEW), NOTIFICATIONS (VIEW) | ASSIGNED | IGU Assembly station only |
| **PACKING_OPERATOR** | PRODUCTION (VIEW, EDIT), INVENTORY (VIEW, EDIT), DISPATCH_LOGISTICS (VIEW, CREATE, EDIT), NOTIFICATIONS (VIEW) | ASSIGNED | Packing & Dispatch only |
| **QC_INSPECTOR** | QUALITY (VIEW, CREATE, EDIT, APPROVE, REJECT), PRODUCTION (VIEW), SALES_CRM (VIEW), NOTIFICATIONS (VIEW) | ASSIGNED | Quality Control & Rework only |

### Quality & Maintenance Roles

| Role | Key Permissions | Data Scope |
|------|-----------------|------------|
| QUALITY_MANAGER | QUALITY (VIEW, CREATE, EDIT, APPROVE, REJECT, EXPORT, PRINT) | COMPANY |

### Dispatch & Finance Roles

| Role | Key Permissions | Data Scope |
|------|-----------------|------------|
| DISPATCH_MANAGER | DISPATCH_LOGISTICS (VIEW, CREATE, EDIT, APPROVE, ASSIGN, PRINT) | COMPANY |
| FINANCE_MANAGER | FINANCE (VIEW, CREATE, EDIT, APPROVE, EXPORT, PRINT) | COMPANY |
| ACCOUNTANT | FINANCE (VIEW, CREATE, EDIT, APPROVE, EXPORT, PRINT) | COMPANY |

### Audit & View Roles

| Role | Key Permissions | Data Scope |
|------|-----------------|------------|
| AUDITOR | All modules (VIEW except COMPANY_ADMINISTRATION) | COMPANY |
| VIEWER | SALES_CRM (VIEW), INVENTORY (VIEW), REPORTING (VIEW) | COMPANY |

### Default (Unmatched Roles)

| Role | Key Permissions | Data Scope |
|------|-----------------|------------|
| *default* | PRODUCTION (VIEW, EDIT), NOTIFICATIONS (VIEW) | ASSIGNED |

## Navigation Access Mapping

### Workspace (All Roles)
- Dashboard
- Notifications

### Business Operations (Sales, Procurement, Executive)
- CRM & Customers → SALES_MANAGER, SALES_EXECUTIVE, EXECUTIVE
- Sales & Quotations → SALES_MANAGER, SALES_EXECUTIVE, EXECUTIVE
- Site Surveys → SALES_MANAGER, SALES_EXECUTIVE, EXECUTIVE
- Estimation & Costing → SALES_MANAGER, SALES_EXECUTIVE, EXECUTIVE
- Procurement → PROCUREMENT_MANAGER

### Manufacturing Operations (Production, QC, Packing)
- **Planning** → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_OPERATOR, OPERATOR
  - Production Workflow
  - Cutting Optimization → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR, CUTTING_OPERATOR, PRODUCTION_OPERATOR, OPERATOR
  - Production Orders → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR
  - Job Cards & QR → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_OPERATOR, OPERATOR, CUTTING_OPERATOR, GRINDING_OPERATOR, TEMPERING_OPERATOR, IGU_ASSEMBLY_OPERATOR, PACKING_OPERATOR, QC_INSPECTOR

- **Production Operations** → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_OPERATOR, OPERATOR, CUTTING_OPERATOR, GRINDING_OPERATOR, TEMPERING_OPERATOR, IGU_ASSEMBLY_OPERATOR, PACKING_OPERATOR, QC_INSPECTOR
  - Shift Handover → All production roles
  - Work Center Downtime → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR
  - **Glass Cutting** (/scan?station=WC-CUT-01) → CUTTING_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER
  - **Edge Grinding** (/scan?station=WC-EDG-01) → GRINDING_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER
  - **Tempering** (/scan?station=WC-TMP-01) → TEMPERING_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER
  - **IGU Assembly** (/scan?station=WC-IGU-01) → IGU_ASSEMBLY_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER

- **Quality & Rework** → QUALITY_MANAGER, QC_INSPECTOR, QC, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER, PRODUCTION_OPERATOR, OPERATOR
  - Quality Control → QC_INSPECTOR, QC, QUALITY_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR
  - Rework Management → QC_INSPECTOR, QC, QUALITY_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR

- **Packing & Completion** → PACKING_OPERATOR, PACKING, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER, DISPATCH_MANAGER, QC_INSPECTOR, QC, QUALITY_MANAGER
  - Packing & Dispatch → PACKING_OPERATOR, PACKING, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER, DISPATCH_MANAGER
  - Production Tracking → All production roles + QC
  - Completed Job Cards → QC_INSPECTOR, QC, QUALITY_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER

### Inventory & Warehouse (Store, Procurement, Production, Packing)
- Inventory Management → STORE_MANAGER, PROCUREMENT_MANAGER, PRODUCTION_MANAGER, PACKING_OPERATOR, PACKING, PRODUCTION_OPERATOR, OPERATOR
- Raw Materials → STORE_MANAGER, PROCUREMENT_MANAGER, PRODUCTION_MANAGER, PACKING_OPERATOR, PACKING, PRODUCTION_OPERATOR, OPERATOR, CUTTING_OPERATOR, GRINDING_OPERATOR, TEMPERING_OPERATOR, IGU_ASSEMBLY_OPERATOR
- Glass Stock → STORE_MANAGER, PROCUREMENT_MANAGER, PRODUCTION_MANAGER, PRODUCTION_OPERATOR, OPERATOR, CUTTING_OPERATOR, GRINDING_OPERATOR, TEMPERING_OPERATOR, IGU_ASSEMBLY_OPERATOR
- Work in Progress → STORE_MANAGER, PROCUREMENT_MANAGER, PRODUCTION_MANAGER, PRODUCTION_OPERATOR, OPERATOR, CUTTING_OPERATOR, GRINDING_OPERATOR, TEMPERING_OPERATOR, IGU_ASSEMBLY_OPERATOR, PACKING_OPERATOR, QC_INSPECTOR
- Finished Goods → STORE_MANAGER, PROCUREMENT_MANAGER, PRODUCTION_MANAGER, DISPATCH_MANAGER, PACKING_OPERATOR, PACKING
- Stock Movements → STORE_MANAGER, PROCUREMENT_MANAGER, PRODUCTION_MANAGER, PRODUCTION_OPERATOR, OPERATOR
- Rack Management → STORE_MANAGER, PRODUCTION_MANAGER, PRODUCTION_OPERATOR, OPERATOR, PACKING_OPERATOR, PACKING

### Quality & Maintenance (Quality, Production Management)
- Quality Management → QUALITY_MANAGER, QC_INSPECTOR, QC, PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR
- Inspections → QUALITY_MANAGER, QC_INSPECTOR, QC, PRODUCTION_SUPERVISOR, SUPERVISOR
- Non-Conformance → QUALITY_MANAGER, QC_INSPECTOR, QC, PRODUCTION_SUPERVISOR, SUPERVISOR
- Maintenance → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR
- Equipment Management → PRODUCTION_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR

### Insights & Administration (Management, Executive, Admin)
- Reports & Analytics → ADMIN, MANAGER, PRODUCTION_MANAGER, QUALITY_MANAGER, DISPATCH_MANAGER, FINANCE_MANAGER, ACCOUNTANT, AUDITOR, PROCUREMENT_MANAGER, STORE_MANAGER, SALES_MANAGER, EXECUTIVE
- Master Data → ADMIN, MANAGER, PRODUCTION_MANAGER, QUALITY_MANAGER, PROCUREMENT_MANAGER, STORE_MANAGER, SALES_MANAGER, DISPATCH_MANAGER
- User Management → ADMIN, MANAGER, COMPANY_OWNER, COMPANY_SUPER_ADMIN, COMPANY_ADMIN, DEPARTMENT_MANAGER
- Roles & Permissions → ADMIN, MANAGER, COMPANY_OWNER, COMPANY_SUPER_ADMIN, COMPANY_ADMIN
- Settings → ADMIN, MANAGER, COMPANY_OWNER, COMPANY_SUPER_ADMIN, COMPANY_ADMIN, DEPARTMENT_MANAGER
- Projects & Installation → ADMIN, MANAGER, PRODUCTION_MANAGER, PROJECTS_SITE, SALES_MANAGER, EXECUTIVE
- Finance & VAT → ADMIN, MANAGER, FINANCE_MANAGER, ACCOUNTANT, AUDITOR, DISPATCH_MANAGER

## Station-Specific Path Permissions

The following paths are restricted to specific operator roles:

| Path | Required Role(s) | Module Permission |
|------|-----------------|-------------------|
| /scan?station=WC-CUT-01 | CUTTING_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER | production:execute |
| /scan?station=WC-EDG-01 | GRINDING_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER | production:execute |
| /scan?station=WC-TMP-01 | TEMPERING_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER | production:execute |
| /scan?station=WC-IGU-01 | IGU_ASSEMBLY_OPERATOR, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER | production:execute |
| /qc | QC_INSPECTOR, QC, QUALITY_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR, ADMIN, MANAGER | quality:inspect |
| /qc?view=rework | QC_INSPECTOR, QC, QUALITY_MANAGER, PRODUCTION_SUPERVISOR, SUPERVISOR, ADMIN, MANAGER | quality:inspect |
| /packing | PACKING_OPERATOR, PACKING, PRODUCTION_OPERATOR, OPERATOR, PRODUCTION_SUPERVISOR, SUPERVISOR, PRODUCTION_MANAGER, DISPATCH_MANAGER, ADMIN, MANAGER | inventory:write |

## Implementation Notes

### Frontend Enforcement
1. **Navigation Filtering**: `filterNavigationCategories()` in `navigation.ts` filters visible menu items based on user role
2. **Route Guards**: `RouteGuard` component in `RouteGuard.tsx` prevents unauthorized route access
3. **Component-Level Gates**: `PermissionGate` and `ModuleGate` components for fine-grained UI control

### Backend Enforcement
1. **RbacPermissionEngine**: Central permission resolution in `RbacPermissionEngine.java`
2. **AuthorizationController**: REST endpoints for permission checking
3. **JWT Claims**: Role and permissions embedded in access tokens

### Adding New Roles
1. Add role to `ROLE_PERMISSION_MAP` in `permissions.ts` (frontend)
2. Add role case to `seedBaseRolePermissions()` in `RbacPermissionEngine.java` (backend)
3. Add role to relevant navigation items in `navigation.ts`
4. Add role to path permissions if station-specific access needed

### Adding New Modules
1. Add to `RbacModule` enum in backend
2. Add to `ModulePermission` type in frontend
3. Update `PATH_PERMISSIONS` and `NAVIGATION_CATEGORIES`
4. Update `ROLE_PERMISSION_MAP` for relevant roles

## Testing Checklist

For each new role, verify:
- [ ] Navigation menu shows only authorized items
- [ ] Direct URL access is blocked for unauthorized paths
- [ ] API calls return 403 for unauthorized actions
- [ ] Station-specific scan pages only accessible to assigned operators
- [ ] Dashboard and notifications accessible to all authenticated users
- [ ] Role appears in user management for assignment

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2026-11-28 | Initial RBAC configuration with station-specific roles |