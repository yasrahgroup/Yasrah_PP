export type ModulePermission =
  | 'dashboard:view'
  | 'organization:manage'
  | 'crm:manage'
  | 'sales:read'
  | 'sales:write'
  | 'procurement:manage'
  | 'inventory:read'
  | 'inventory:write'
  | 'glass-engineering:manage'
  | 'production:execute'
  | 'production:cutting'
  | 'production:grinding'
  | 'production:tempering'
  | 'production:assembly'
  | 'projects:manage'
  | 'quality:inspect'
  | 'finance:read'
  | 'reporting:view'
  | 'glass3d:view'
  | 'glass3d:create'
  | 'glass3d:edit'
  | 'glass3d:upload'
  | 'glass3d:approve'
  | 'glass3d:publish'
  | 'glass3d:export'
  | 'glass3d:manage-templates'
  | 'glass3d:settings'
  | 'site-survey:manage'
  // Platform-level permissions (match backend Permission enum)
  | 'platform:companies:manage'
  | 'platform:users:manage'
  | 'platform:roles:manage'
  | 'platform:features:manage'
  | 'platform:audit:view'
  | 'platform:system:view'
  | 'platform:super-admin';

export type GranularPermission =
  // Platform permissions
  | 'platform.admin.access'
  | 'platform.tenants.manage'
  | 'platform.subscriptions.manage'
  | 'platform.billing.manage'
  | 'platform.features.manage'
  | 'platform.support.access'
  | 'platform.audit.view'
  | 'platform.monitoring.view'
  // Module & page permissions
  | 'inventory.access'
  | 'inventory.stock.view'
  | 'inventory.stock.create'
  | 'inventory.stock.update'
  | 'inventory.stock.delete'
  | 'inventory.stock.adjustment.approve'
  | 'inventory.stock.writeoff.approve'
  | 'inventory.stock.export'
  // Sales & CRM
  | 'crm.access'
  | 'sales.access'
  | 'sales.quotation.discount.approve'
  | 'sales.order.approve'
  // Procurement
  | 'procurement.access'
  | 'procurement.requisition.create'
  | 'procurement.requisition.approve'
  | 'procurement.purchase_order.create'
  | 'procurement.purchase_order.approve'
  // Production
  | 'production.access'
  | 'production.job.assign'
  | 'production.job.cancel'
  | 'production.completion.verify'
  // Quality
  | 'quality.access'
  | 'quality.inspection.create'
  | 'quality.inspection.release'
  | 'quality.nonconformance.close'
  // Dispatch & Projects
  | 'dispatch.access'
  | 'dispatch.delivery.confirm'
  | 'projects.access'
  | 'projects.installation.complete'
  // Finance & Accounting
  | 'finance.access'
  | 'finance.invoice.approve'
  | 'finance.payment.create'
  | 'finance.payment.approve'
  | 'finance.journal.create'
  | 'finance.journal.post'
  | 'accounting.period.close'
  | 'reports.financial.export'
  // Administration & Portals
  | 'users.roles.manage'
  | 'hr.employees.manage'
  | 'portal.customer.access'
  | 'portal.supplier.access';

export type SegregationOperation =
  | 'PURCHASE_REQUISITION_APPROVE'
  | 'PURCHASE_ORDER_APPROVE'
  | 'STOCK_ADJUSTMENT_APPROVE'
  | 'STOCK_WRITEOFF_APPROVE'
  | 'SALES_DISCOUNT_APPROVE'
  | 'QUOTATION_APPROVAL'
  | 'SALES_ORDER_APPROVE'
  | 'INVOICE_APPROVAL'
  | 'PAYMENT_APPROVE'
  | 'JOURNAL_POST'
  | 'QUALITY_RELEASE'
  | 'PRODUCTION_COMPLETION_VERIFY'
  | 'DELIVERY_CONFIRM';

export interface SegregationRule {
  operation: SegregationOperation;
  requiredPermission: GranularPermission;
  enforceDifferentActor: boolean;
  description: string;
}

export const SEGREGATION_OF_DUTIES_RULES: Record<SegregationOperation, SegregationRule> = {
  PURCHASE_REQUISITION_APPROVE: {
    operation: 'PURCHASE_REQUISITION_APPROVE',
    requiredPermission: 'procurement.requisition.approve',
    enforceDifferentActor: true,
    description: 'Initiator cannot approve their own purchase requisition',
  },
  PURCHASE_ORDER_APPROVE: {
    operation: 'PURCHASE_ORDER_APPROVE',
    requiredPermission: 'procurement.purchase_order.approve',
    enforceDifferentActor: true,
    description: 'Purchase order requires independent approval within limit',
  },
  STOCK_ADJUSTMENT_APPROVE: {
    operation: 'STOCK_ADJUSTMENT_APPROVE',
    requiredPermission: 'inventory.stock.adjustment.approve',
    enforceDifferentActor: true,
    description: 'Stock adjustment requires independent manager approval',
  },
  STOCK_WRITEOFF_APPROVE: {
    operation: 'STOCK_WRITEOFF_APPROVE',
    requiredPermission: 'inventory.stock.writeoff.approve',
    enforceDifferentActor: true,
    description: 'Stock write-off requires independent operations approval',
  },
  SALES_DISCOUNT_APPROVE: {
    operation: 'SALES_DISCOUNT_APPROVE',
    requiredPermission: 'sales.quotation.discount.approve',
    enforceDifferentActor: true,
    description: 'Sales discount above threshold requires manager approval',
  },
  QUOTATION_APPROVAL: {
    operation: 'QUOTATION_APPROVAL',
    requiredPermission: 'sales.order.approve',
    enforceDifferentActor: true,
    description: 'Quotation approval requires an independent sales manager',
  },
  SALES_ORDER_APPROVE: {
    operation: 'SALES_ORDER_APPROVE',
    requiredPermission: 'sales.order.approve',
    enforceDifferentActor: true,
    description: 'Sales order requires independent sales manager approval',
  },
  INVOICE_APPROVAL: {
    operation: 'INVOICE_APPROVAL',
    requiredPermission: 'finance.invoice.approve',
    enforceDifferentActor: true,
    description: 'Supplier invoice approval requires an independent Finance Manager',
  },
  PAYMENT_APPROVE: {
    operation: 'PAYMENT_APPROVE',
    requiredPermission: 'finance.payment.approve',
    enforceDifferentActor: true,
    description: 'Payment requires maker-checker approval by Finance Manager',
  },
  JOURNAL_POST: {
    operation: 'JOURNAL_POST',
    requiredPermission: 'finance.journal.post',
    enforceDifferentActor: true,
    description: 'Journal entry posting requires independent approval',
  },
  QUALITY_RELEASE: {
    operation: 'QUALITY_RELEASE',
    requiredPermission: 'quality.inspection.release',
    enforceDifferentActor: true,
    description: 'Inspector cannot release their own restricted inspection',
  },
  PRODUCTION_COMPLETION_VERIFY: {
    operation: 'PRODUCTION_COMPLETION_VERIFY',
    requiredPermission: 'production.completion.verify',
    enforceDifferentActor: true,
    description: 'Machine operator completion requires supervisor verification',
  },
  DELIVERY_CONFIRM: {
    operation: 'DELIVERY_CONFIRM',
    requiredPermission: 'dispatch.delivery.confirm',
    enforceDifferentActor: true,
    description: 'Dispatch POD confirmation requires dispatch manager verification',
  },
};

export const PLATFORM_ROLES = [
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'PLATFORM_SUPPORT',
  'PLATFORM_SUPPORT_ADMIN',
  'PLATFORM_FINANCE_ADMIN',
  'PLATFORM_OPERATIONS_ADMIN',
  'PLATFORM_AUDITOR',
] as const;

export function isPlatformRoleName(role?: string | null): boolean {
  if (!role) return false;
  return (PLATFORM_ROLES as readonly string[]).includes(role.toUpperCase());
}

const ALL_COMPANY_PERMISSIONS: ModulePermission[] = [
  'dashboard:view', 'organization:manage', 'crm:manage', 'sales:read', 'sales:write',
  'procurement:manage', 'inventory:read', 'inventory:write', 'glass-engineering:manage',
  'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly',
  'projects:manage', 'quality:inspect', 'finance:read', 'reporting:view',
  'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:upload', 'glass3d:approve',
  'glass3d:publish', 'glass3d:export', 'glass3d:manage-templates', 'glass3d:settings',
  'site-survey:manage',
];

const PLATFORM_SUPER_ADMIN_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:companies:manage',
  'platform:users:manage',
  'platform:roles:manage',
  'platform:features:manage',
  'platform:audit:view',
  'platform:system:view',
  'platform:super-admin',
];

const PLATFORM_ADMIN_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:companies:manage',
  'platform:users:manage',
  'platform:roles:manage',
  'platform:features:manage',
  'platform:audit:view',
  'platform:system:view',
];

const PLATFORM_SUPPORT_ADMIN_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:audit:view',
  'platform:system:view',
];

const PLATFORM_SUPPORT_PERMISSIONS: ModulePermission[] = [
  'dashboard:view',
  'platform:system:view',
];

const ALL_COMPANY_GRANULAR_PERMISSIONS: GranularPermission[] = [
  'inventory.access', 'inventory.stock.view', 'inventory.stock.create', 'inventory.stock.update',
  'inventory.stock.delete', 'inventory.stock.adjustment.approve', 'inventory.stock.writeoff.approve', 'inventory.stock.export',
  'crm.access', 'sales.access', 'sales.quotation.discount.approve', 'sales.order.approve',
  'procurement.access', 'procurement.requisition.create', 'procurement.requisition.approve',
  'procurement.purchase_order.create', 'procurement.purchase_order.approve',
  'production.access', 'production.job.assign', 'production.job.cancel', 'production.completion.verify',
  'quality.access', 'quality.inspection.create', 'quality.inspection.release', 'quality.nonconformance.close',
  'dispatch.access', 'dispatch.delivery.confirm',
  'projects.access', 'projects.installation.complete',
  'finance.access', 'finance.invoice.approve', 'finance.payment.create', 'finance.payment.approve',
  'finance.journal.create', 'finance.journal.post', 'accounting.period.close', 'reports.financial.export',
  'users.roles.manage', 'hr.employees.manage',
];

export const ROLE_PERMISSION_MAP: Record<string, ModulePermission[]> = {
  PLATFORM_SUPER_ADMIN: PLATFORM_SUPER_ADMIN_PERMISSIONS,
  PLATFORM_ADMIN: PLATFORM_ADMIN_PERMISSIONS,
  PLATFORM_SUPPORT: PLATFORM_SUPPORT_PERMISSIONS,
  PLATFORM_SUPPORT_ADMIN: PLATFORM_SUPPORT_ADMIN_PERMISSIONS,
  PLATFORM_FINANCE_ADMIN: ['dashboard:view'],
  PLATFORM_OPERATIONS_ADMIN: ['dashboard:view', 'platform:system:view'],
  PLATFORM_AUDITOR: ['dashboard:view'],
  COMPANY_OWNER: ALL_COMPANY_PERMISSIONS,
  COMPANY_SUPER_ADMIN: ALL_COMPANY_PERMISSIONS,
  COMPANY_ADMIN: ALL_COMPANY_PERMISSIONS.filter((p) => p !== 'finance:read'),
  ADMIN: ALL_COMPANY_PERMISSIONS,
  MANAGER: ALL_COMPANY_PERMISSIONS,
  GENERAL_MANAGER: ALL_COMPANY_PERMISSIONS.filter((p) => p !== 'organization:manage' && p !== 'finance:read'),
  OPERATIONS_MANAGER: [
    'dashboard:view', 'inventory:read', 'inventory:write',
    'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly',
    'quality:inspect', 'projects:manage', 'reporting:view',
  ],
  DEPARTMENT_MANAGER: ALL_COMPANY_PERMISSIONS,
  BRANCH_MANAGER: ALL_COMPANY_PERMISSIONS.filter((p) => p !== 'organization:manage'),

  // 3. Commercial, Estimation & Engineering
  EXECUTIVE: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write', 'reporting:view', 'glass3d:view', 'glass3d:export'],
  SALES_DIRECTOR: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write', 'glass-engineering:manage', 'reporting:view', 'glass3d:view', 'glass3d:export'],
  SALES_MANAGER: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write', 'glass-engineering:manage', 'reporting:view', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export', 'site-survey:manage'],
  SALES_EXECUTIVE: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export', 'site-survey:manage'],
  CRM_EXECUTIVE: ['dashboard:view', 'crm:manage', 'sales:read'],
  CUSTOMER_ACCOUNT_MANAGER: ['dashboard:view', 'crm:manage', 'sales:read', 'sales:write'],
  ESTIMATOR: ['dashboard:view', 'glass-engineering:manage', 'sales:read', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export', 'site-survey:manage'],
  ESTIMATION_ENGINEER: ['dashboard:view', 'glass-engineering:manage', 'sales:read', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export', 'site-survey:manage'],
  DESIGN_ENGINEER: ['dashboard:view', 'glass-engineering:manage', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export'],
  CAD_CAM_ENGINEER: ['dashboard:view', 'glass-engineering:manage', 'glass3d:view', 'glass3d:create', 'glass3d:edit', 'glass3d:export'],
  PROJECT_ENGINEER: ['dashboard:view', 'projects:manage', 'glass-engineering:manage', 'site-survey:manage', 'glass3d:view'],
  FACADE_ENGINEER: ['dashboard:view', 'projects:manage', 'glass-engineering:manage', 'site-survey:manage', 'glass3d:view', 'glass3d:create', 'glass3d:edit'],

  // 4. Procurement & Warehouse
  PROCUREMENT_MANAGER: ['dashboard:view', 'procurement:manage', 'inventory:read', 'reporting:view'],
  PROCUREMENT_EXECUTIVE: ['dashboard:view', 'procurement:manage'],
  STORE_MANAGER: ['dashboard:view', 'inventory:read', 'inventory:write'],
  WAREHOUSE_MANAGER: ['dashboard:view', 'inventory:read', 'inventory:write'],
  WAREHOUSE_OPERATOR: ['dashboard:view', 'inventory:read', 'inventory:write'],
  INVENTORY_CONTROLLER: ['dashboard:view', 'inventory:read', 'inventory:write', 'reporting:view'],

  // 5. Production & Shop-Floor
  PRODUCTION_DIRECTOR: ['dashboard:view', 'glass-engineering:manage', 'projects:manage', 'production:execute', 'inventory:read', 'quality:inspect', 'reporting:view'],
  PRODUCTION_PLANNER: ['dashboard:view', 'glass-engineering:manage', 'production:execute', 'inventory:read', 'reporting:view'],
  PRODUCTION_MANAGER: [
    'dashboard:view',
    'glass-engineering:manage',
    'projects:manage',
    'production:execute',
    'production:cutting',
    'production:grinding',
    'production:tempering',
    'production:assembly',
    'inventory:read',
    'quality:inspect',
    'reporting:view',
    'glass3d:view',
    'glass3d:create',
    'glass3d:edit',
    'glass3d:upload',
    'glass3d:approve',
    'glass3d:publish',
    'glass3d:export',
    'glass3d:manage-templates',
    'glass3d:settings',
  ],
  SUPERVISOR: ['dashboard:view', 'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly', 'inventory:read', 'quality:inspect'],
  PRODUCTION_SUPERVISOR: [
    'dashboard:view',
    'production:execute',
    'production:cutting',
    'production:grinding',
    'production:tempering',
    'production:assembly',
    'inventory:read',
    'glass3d:view',
    'glass3d:export',
  ],
  PRODUCTION_OPERATOR: ['dashboard:view', 'inventory:read', 'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly'],
  OPERATOR: ['dashboard:view', 'inventory:read', 'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly'],
  MACHINE_OPERATOR: ['dashboard:view', 'production:execute', 'production:cutting', 'production:grinding', 'production:tempering', 'production:assembly'],

  // Station-Specific Operator Roles (Strict Granular Access)
  CUTTING_OPERATOR: ['dashboard:view', 'production:cutting'],
  GRINDING_OPERATOR: ['dashboard:view', 'production:grinding'],
  TEMPERING_OPERATOR: ['dashboard:view', 'production:tempering'],
  LAMINATION_OPERATOR: ['dashboard:view', 'production:assembly'],
  IGU_ASSEMBLY_OPERATOR: ['dashboard:view', 'production:assembly'],
  ASSEMBLY_OPERATOR: ['dashboard:view', 'production:assembly'],
  CNC_OPERATOR: ['dashboard:view', 'production:execute'],

  // 6. Quality & Inspection
  QC_INSPECTOR: ['dashboard:view', 'quality:inspect', 'glass3d:view', 'glass3d:export'],
  QC: ['dashboard:view', 'quality:inspect', 'glass3d:view', 'glass3d:export'],
  QUALITY_MANAGER: ['dashboard:view', 'quality:inspect', 'reporting:view', 'glass3d:view', 'glass3d:export'],
  QUALITY_ENGINEER: ['dashboard:view', 'quality:inspect', 'reporting:view'],

  // 7. Packing, Dispatch, Logistics & Projects
  PACKING_OPERATOR: ['dashboard:view', 'sales:read', 'inventory:read', 'inventory:write'],
  PACKING: ['dashboard:view', 'sales:read', 'inventory:read', 'inventory:write'],
  DISPATCH_OPERATOR: ['dashboard:view', 'inventory:read', 'inventory:write'],
  DISPATCH_MANAGER: ['dashboard:view', 'sales:read', 'sales:write', 'inventory:read', 'inventory:write', 'reporting:view'],
  LOGISTICS_MANAGER: ['dashboard:view', 'sales:read', 'inventory:read', 'inventory:write', 'reporting:view'],
  DRIVER: ['dashboard:view', 'inventory:read'],
  PROJECT_MANAGER: ['dashboard:view', 'projects:manage', 'site-survey:manage', 'reporting:view'],
  SITE_ENGINEER: ['dashboard:view', 'projects:manage', 'site-survey:manage'],
  SITE_SUPERVISOR: ['dashboard:view', 'projects:manage', 'site-survey:manage'],
  INSTALLATION_MANAGER: ['dashboard:view', 'projects:manage', 'site-survey:manage', 'reporting:view'],
  INSTALLATION_TECHNICIAN: ['dashboard:view', 'projects:manage', 'site-survey:manage'],

  // 8. Finance, HR, Audit & Portals
  CFO: ['dashboard:view', 'sales:read', 'finance:read', 'reporting:view'],
  ACCOUNTANT: ['dashboard:view', 'sales:read', 'finance:read', 'reporting:view'],
  FINANCE_MANAGER: ['dashboard:view', 'sales:read', 'finance:read', 'reporting:view'],
  FINANCE_VIEWER: ['dashboard:view', 'finance:read', 'reporting:view'],
  AR_EXECUTIVE: ['dashboard:view', 'sales:read', 'finance:read'],
  AP_EXECUTIVE: ['dashboard:view', 'finance:read'],
  HR_MANAGER: ['dashboard:view', 'organization:manage', 'reporting:view'],
  HR_EXECUTIVE: ['dashboard:view', 'organization:manage'],
  PAYROLL_EXECUTIVE: ['dashboard:view', 'finance:read'],
  AUDITOR: ['dashboard:view', 'sales:read', 'inventory:read', 'finance:read', 'reporting:view'],
  VIEWER: ['dashboard:view', 'reporting:view'],
  DEALER: ['dashboard:view', 'sales:read', 'finance:read'],
  CUSTOMER: ['dashboard:view', 'sales:read', 'finance:read'],
  ARCHITECT: ['dashboard:view', 'projects:manage', 'glass3d:view'],
  CONTRACTOR: ['dashboard:view', 'projects:manage'],
  SUPPLIER: ['dashboard:view', 'procurement:manage'],
};

export const ROLE_GRANULAR_PERMISSIONS: Record<string, GranularPermission[]> = {
  PLATFORM_SUPER_ADMIN: [
    'platform.admin.access', 'platform.tenants.manage', 'platform.subscriptions.manage',
    'platform.billing.manage', 'platform.features.manage', 'platform.support.access',
    'platform.audit.view', 'platform.monitoring.view',
  ],
  PLATFORM_ADMIN: [
    'platform.admin.access', 'platform.tenants.manage', 'platform.features.manage',
    'platform.audit.view', 'platform.monitoring.view',
  ],
  PLATFORM_SUPPORT: ['platform.support.access', 'platform.monitoring.view'],
  PLATFORM_SUPPORT_ADMIN: ['platform.support.access', 'platform.monitoring.view'],
  PLATFORM_FINANCE_ADMIN: ['platform.subscriptions.manage', 'platform.billing.manage', 'reports.financial.export'],
  PLATFORM_AUDITOR: ['platform.audit.view'],

  COMPANY_OWNER: ALL_COMPANY_GRANULAR_PERMISSIONS,
  COMPANY_SUPER_ADMIN: ALL_COMPANY_GRANULAR_PERMISSIONS,
  ADMIN: ALL_COMPANY_GRANULAR_PERMISSIONS,
  COMPANY_ADMIN: ALL_COMPANY_GRANULAR_PERMISSIONS.filter((p) => !p.startsWith('finance.') && p !== 'accounting.period.close'),
  MANAGER: ALL_COMPANY_GRANULAR_PERMISSIONS,
  GENERAL_MANAGER: [
    'crm.access', 'sales.access', 'sales.quotation.discount.approve', 'sales.order.approve',
    'procurement.access', 'procurement.purchase_order.approve',
    'inventory.access', 'inventory.stock.view', 'inventory.stock.export',
    'production.access', 'production.job.assign', 'quality.access', 'dispatch.access', 'projects.access',
  ],
  OPERATIONS_MANAGER: [
    'inventory.access', 'inventory.stock.view', 'inventory.stock.adjustment.approve', 'inventory.stock.writeoff.approve',
    'production.access', 'production.job.assign', 'production.job.cancel',
    'quality.access', 'dispatch.access', 'projects.access',
  ],
  SALES_MANAGER: ['crm.access', 'sales.access', 'sales.quotation.discount.approve', 'sales.order.approve'],
  SALES_EXECUTIVE: ['crm.access', 'sales.access'],
  ESTIMATOR: ['sales.access'],
  ESTIMATION_ENGINEER: ['sales.access'],
  PROCUREMENT_MANAGER: [
    'procurement.access', 'procurement.requisition.create', 'procurement.requisition.approve',
    'procurement.purchase_order.create', 'procurement.purchase_order.approve',
    'inventory.access', 'inventory.stock.view',
  ],
  PROCUREMENT_EXECUTIVE: ['procurement.access', 'procurement.requisition.create', 'procurement.purchase_order.create'],
  STORE_MANAGER: ['inventory.access', 'inventory.stock.view', 'inventory.stock.create', 'inventory.stock.update', 'inventory.stock.adjustment.approve', 'inventory.stock.export'],
  WAREHOUSE_MANAGER: ['inventory.access', 'inventory.stock.view', 'inventory.stock.create', 'inventory.stock.update', 'inventory.stock.adjustment.approve', 'inventory.stock.export'],
  WAREHOUSE_OPERATOR: ['inventory.access', 'inventory.stock.view', 'inventory.stock.create', 'inventory.stock.update'],
  PRODUCTION_MANAGER: ['production.access', 'production.job.assign', 'production.job.cancel', 'production.completion.verify', 'inventory.stock.view', 'quality.access'],
  PRODUCTION_SUPERVISOR: ['production.access', 'production.job.assign', 'production.completion.verify', 'inventory.stock.view'],
  SUPERVISOR: ['production.access', 'production.job.assign', 'production.completion.verify', 'inventory.stock.view'],
  PRODUCTION_OPERATOR: ['production.access', 'inventory.stock.view'],
  OPERATOR: ['production.access', 'inventory.stock.view'],
  MACHINE_OPERATOR: ['production.access'],
  CUTTING_OPERATOR: ['production.access'],
  GRINDING_OPERATOR: ['production.access'],
  TEMPERING_OPERATOR: ['production.access'],
  IGU_ASSEMBLY_OPERATOR: ['production.access'],
  ASSEMBLY_OPERATOR: ['production.access'],
  QUALITY_MANAGER: ['quality.access', 'quality.inspection.create', 'quality.inspection.release', 'quality.nonconformance.close'],
  QC_INSPECTOR: ['quality.access', 'quality.inspection.create'],
  QC: ['quality.access', 'quality.inspection.create'],
  DISPATCH_MANAGER: ['dispatch.access', 'dispatch.delivery.confirm', 'inventory.stock.view'],
  DISPATCH_OPERATOR: ['dispatch.access', 'inventory.stock.view'],
  PACKING_OPERATOR: ['dispatch.access', 'inventory.stock.view'],
  PACKING: ['dispatch.access', 'inventory.stock.view'],
  PROJECT_MANAGER: ['projects.access', 'projects.installation.complete'],
  SITE_ENGINEER: ['projects.access'],
  FINANCE_MANAGER: [
    'finance.access', 'finance.invoice.approve', 'finance.payment.create', 'finance.payment.approve',
    'finance.journal.create', 'finance.journal.post', 'accounting.period.close', 'reports.financial.export',
    'procurement.purchase_order.approve',
  ],
  ACCOUNTANT: ['finance.access', 'finance.payment.create', 'finance.journal.create'],
  FINANCE_VIEWER: ['finance.access'],
  HR_MANAGER: ['hr.employees.manage'],
  AUDITOR: ['finance.access', 'inventory.stock.view'],
  VIEWER: [],
  CUSTOMER: ['portal.customer.access'],
  DEALER: ['portal.customer.access'],
  ARCHITECT: ['projects.access'],
  CONTRACTOR: ['projects.access'],
  SUPPLIER: ['portal.supplier.access'],
  DRIVER: ['dispatch.access'],
  LOGISTICS_MANAGER: ['dispatch.access', 'dispatch.delivery.confirm', 'inventory.stock.view'],
  SITE_SUPERVISOR: ['projects.access'],
  INSTALLATION_MANAGER: ['projects.access', 'projects.installation.complete'],
  INSTALLATION_TECHNICIAN: ['projects.access'],
  PRODUCTION_PLANNER: ['production.access', 'production.job.assign', 'inventory.stock.view'],
  CFO: [
    'finance.access', 'finance.invoice.approve', 'finance.payment.create', 'finance.payment.approve',
    'finance.journal.create', 'finance.journal.post', 'accounting.period.close', 'reports.financial.export',
    'procurement.purchase_order.approve',
  ],
  PLATFORM_OPERATIONS_ADMIN: ['platform.admin.access'],
};

/**
 * Maps frontend module permissions to backend permission codes (any-of match).
 * Codes are checked against the effective permission set returned by
 * /api/v1/authz/permissions (both dot-codes and enum names are accepted).
 * Module permissions absent from this map have no backend equivalent
 * (e.g. station-scoped production permissions) and fall back to the role map.
 */
export const MODULE_PERMISSION_BACKEND_CODES: Partial<Record<ModulePermission, string[]>> = {
  'organization:manage': ['ORGANIZATION.MANAGE', 'ORGANIZATION_MANAGE'],
  'crm:manage': ['CRM.MANAGE'],
  'sales:read': ['SALES.READ'],
  'sales:write': ['SALES.WRITE'],
  'procurement:manage': ['PROCUREMENT.READ', 'PROCUREMENT.WRITE'],
  'inventory:read': ['INVENTORY.READ'],
  'inventory:write': ['INVENTORY.WRITE'],
  'glass-engineering:manage': ['GLASS_ENGINEERING.MANAGE'],
  'production:execute': ['PRODUCTION.EXECUTE'],
  'projects:manage': ['PROJECTS.MANAGE', 'PROJECTS.VIEW', 'PROJECTS.WRITE'],
  'quality:inspect': ['QUALITY.INSPECT', 'QUALITY_INSPECT'],
  'finance:read': ['FINANCE.READ'],
  'reporting:view': ['REPORTING.VIEW'],
  'glass3d:view': ['GLASS3D.VIEW'],
  'glass3d:create': ['GLASS3D.MANAGE'],
  'glass3d:edit': ['GLASS3D.MANAGE'],
  'glass3d:upload': ['GLASS3D.MANAGE'],
  'glass3d:approve': ['GLASS3D.MANAGE'],
  'glass3d:publish': ['GLASS3D.MANAGE'],
  'glass3d:export': ['GLASS3D.VIEW', 'GLASS3D.MANAGE'],
  'glass3d:manage-templates': ['GLASS3D.MANAGE'],
  'glass3d:settings': ['GLASS3D.MANAGE'],
  'platform:companies:manage': ['PLATFORM.COMPANY.MANAGE'],
  'platform:users:manage': ['PLATFORM.USER.MANAGE'],
  'platform:roles:manage': ['PLATFORM.ROLE.MANAGE'],
  'platform:features:manage': ['PLATFORM.FEATURE_CONFIGURATION.MANAGE'],
  'platform:audit:view': ['PLATFORM.AUDIT_LOG.VIEW', 'AUDIT.VIEW'],
  'platform:system:view': ['PLATFORM.MONITORING.VIEW'],
};

export function backendCodesForModulePermission(permission: ModulePermission): string[] | undefined {
  return MODULE_PERMISSION_BACKEND_CODES[permission];
}

// Roles are resolved exclusively from the authenticated user's backend-assigned role.
// Username-based role inference has been removed: authorization decisions must never
// depend on the username string.
export function resolveUserEffectiveRole(role?: string | null, _username?: string | null): string | null {
  return role ? role.toUpperCase() : null;
}

export function getUserPermissions(role?: string | null, username?: string | null): ModulePermission[] {
  const effectiveRole = resolveUserEffectiveRole(role, username);
  if (!effectiveRole) return [];
  return ROLE_PERMISSION_MAP[effectiveRole] ?? [];
}

export function getUserGranularPermissions(role?: string | null, username?: string | null): GranularPermission[] {
  const effectiveRole = resolveUserEffectiveRole(role, username);
  if (!effectiveRole) return [];
  return ROLE_GRANULAR_PERMISSIONS[effectiveRole] ?? [];
}

export function hasGranularPermission(
  role: string | undefined | null,
  permission: GranularPermission | string,
  username?: string | null,
  explicitPermissions?: ReadonlySet<string> | readonly string[]
): boolean {
  const normalized = permission.toUpperCase();
  if (explicitPermissions) {
    if ('has' in explicitPermissions) {
      let matched = false;
      explicitPermissions.forEach((p) => {
        if (p.toUpperCase() === normalized) {
          matched = true;
        }
      });
      if (matched) return true;
    } else if (explicitPermissions.some((p) => p.toUpperCase() === normalized)) {
      return true;
    }
  }
  const rolePerms = getUserGranularPermissions(role, username);
  return rolePerms.some((p) => p.toUpperCase() === normalized);
}

export function hasModulePermission(
  role: string | undefined | null,
  permission: ModulePermission,
  username?: string | null
): boolean {
  const perms = getUserPermissions(role, username);
  if (perms.includes(permission)) return true;

  // Station permissions are satisfied if the user has overarching production:execute
  const stationPermissions: ModulePermission[] = [
    'production:cutting',
    'production:grinding',
    'production:tempering',
    'production:assembly',
  ];
  if (stationPermissions.includes(permission) && perms.includes('production:execute')) {
    return true;
  }

  return false;
}

export interface MakerCheckerInput {
  actorUserId?: string | null;
  actorRole?: string | null;
  actorUsername?: string | null;
  operation: SegregationOperation;
  initiatorUserId?: string | null;
  explicitPermissions?: ReadonlySet<string> | readonly string[];
}

export interface MakerCheckerResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Enforces Segregation of Duties (Maker-Checker) consistently across UI and API layers.
 */
export function evaluateMakerChecker(input: MakerCheckerInput): MakerCheckerResult {
  const rule = SEGREGATION_OF_DUTIES_RULES[input.operation];
  if (!rule) {
    return { allowed: false, reason: 'Unknown approval operation' };
  }

  if (!hasGranularPermission(input.actorRole, rule.requiredPermission, input.actorUsername, input.explicitPermissions)) {
    return {
      allowed: false,
      reason: `Missing required approval permission: ${rule.requiredPermission}`,
    };
  }

  if (
    rule.enforceDifferentActor &&
    input.actorUserId &&
    input.initiatorUserId &&
    input.actorUserId === input.initiatorUserId
  ) {
    return {
      allowed: false,
      reason: `Segregation of duties violation: ${rule.description}`,
    };
  }

  return { allowed: true };
}

export interface EffectiveAccessContext {
  authenticated: boolean;
  tenantActive: boolean;
  userActive: boolean;
  subscriptionActive: boolean;
  featureEnabled: boolean;
  hasPermission: boolean;
  recordScopeAllowed: boolean;
}

/**
 * Unified effective permission formula:
 * Authenticated + Active Tenant + Active User + Subscription Entitlement + Feature Enabled + RBAC Permission + Record Scope
 */
export function evaluateEffectiveAccess(ctx: EffectiveAccessContext): { allowed: boolean; failedCondition?: string } {
  if (!ctx.authenticated) return { allowed: false, failedCondition: 'UNAUTHENTICATED' };
  if (!ctx.tenantActive) return { allowed: false, failedCondition: 'TENANT_INACTIVE' };
  if (!ctx.userActive) return { allowed: false, failedCondition: 'USER_INACTIVE' };
  if (!ctx.subscriptionActive) return { allowed: false, failedCondition: 'SUBSCRIPTION_INACTIVE' };
  if (!ctx.featureEnabled) return { allowed: false, failedCondition: 'FEATURE_DISABLED' };
  if (!ctx.hasPermission) return { allowed: false, failedCondition: 'RBAC_DENIED' };
  if (!ctx.recordScopeAllowed) return { allowed: false, failedCondition: 'RECORD_SCOPE_DENIED' };
  return { allowed: true };
}
