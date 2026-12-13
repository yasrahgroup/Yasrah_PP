import type { IncomingMessage, ServerResponse } from 'http';
import type { Plugin } from 'vite';
import {
  evaluateMakerChecker,
  getUserPermissions,
  hasGranularPermission,
  hasModulePermission,
  isPlatformRoleName,
  resolveUserEffectiveRole,
  type GranularPermission,
  type ModulePermission,
  type SegregationOperation,
} from './src/platform/authorization/permissions';

export interface MockUser {
  id: string;
  username: string;
  full_name: string;
  role: string;
  active: boolean;
  created_at: string;
  tenant_id: string;
  company_id: string;
  department: string;
  branch_id?: string;
  customer_id?: string;
  supplier_id?: string;
  email: string;
  permissions: string[];
}

interface MockOrder {
  id: string;
  tenant_id: string;
  order_no: string;
  customer_id: string;
  project_id: string | null;
  product_id: string;
  glass_spec: string;
  width_mm: number;
  height_mm: number;
  quantity: number;
  area_m2: number;
  delivery_date: string;
  drawing_ref: string | null;
  instructions: string | null;
  status: string;
  created_by: string;
  created_by_user_id: string;
  created_at: string;
  version: number;
  customer_name: string;
  project_name: string | null;
  product_name: string;
  product_code: string;
  lites_per_unit: number;
  job_card_no: string | null;
  job_card_id: string | null;
}

interface MockRoutingStep {
  id: string;
  sequence: number;
  stage: string;
  work_center_id: string;
  work_center_code: string;
  work_center_name: string;
  planned_qty: number;
  qty_unit: string;
  status: string;
  completed_qty: number;
  start_at: string | null;
  end_at: string | null;
  operator_name: string | null;
  version: number;
}

interface MockJobCard {
  id: string;
  tenant_id: string;
  job_card_no: string;
  production_order_id: string;
  qr_token: string;
  status: string;
  created_at: string;
  closed_at: string | null;
  qr_expires_at: string | null;
  version: number;
  customer_name: string;
  project_name: string | null;
  product_name: string;
  product_code: string;
  lites_per_unit: number;
  routing_steps: MockRoutingStep[];
}

interface MockPurchaseOrder {
  id: string;
  tenant_id: string;
  po_number: string;
  supplier_id: string;
  supplier_name: string;
  status: string;
  order_date: string;
  expected_delivery_date: string;
  currency: string;
  total_amount: number;
  created_by_user_id: string;
  approved_by_user_id?: string | null;
  items: Array<{ material_id: string; material_name: string; quantity: number; unit_price: number; total_price: number }>;
  created_at: string;
}

interface MockStockAdjustment {
  id: string;
  tenant_id: string;
  material_id: string;
  quantity_delta: number;
  reason: string;
  status: string;
  created_by_user_id: string;
  approved_by_user_id?: string | null;
  created_at: string;
}

interface MockPayment {
  id: string;
  tenant_id: string;
  invoice_id: string;
  amount: number;
  currency: string;
  status: string;
  created_by_user_id: string;
  approved_by_user_id?: string | null;
  created_at: string;
}

interface MockJournal {
  id: string;
  tenant_id: string;
  reference: string;
  amount: number;
  status: string;
  created_by_user_id: string;
  posted_by_user_id?: string | null;
  created_at: string;
}

interface TenantSubscription {
  tenant_id: string;
  tier: string;
  status: 'ACTIVE' | 'TRIAL' | 'PAST_DUE' | 'EXPIRED' | 'SUSPENDED' | 'CANCELLED';
  max_users: number;
}

interface CrossCompanyGrant {
  admin_user_id: string;
  target_tenant_id: string;
  expires_at: string;
  ticket_ref: string;
}

interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor_user_id: string | null;
  actor_role: string | null;
  tenant_id: string | null;
  method: string;
  path: string;
  outcome: 'ALLOWED' | 'DENIED';
  code: string;
  reason: string;
}

type JsonObject = Record<string, unknown>;

export interface ApiRequestInput {
  method: string;
  url: string;
  headers?: Record<string, string | undefined>;
  body?: JsonObject;
}

export interface ApiResponseResult {
  status: number;
  body: unknown;
  headers: Record<string, string>;
}

const TENANT_ID = 'tenant-yasrah-001';
const TENANT_2_ID = 'tenant-horizon-002';
const NOW = new Date().toISOString();
const IN_7_DAYS = new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
const IN_14_DAYS = new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10);
const YESTERDAY = new Date(Date.now() - 86400_000).toISOString().slice(0, 10);

function toUpperPerms(role: string, username?: string): string[] {
  return getUserPermissions(role, username).map((p) => p.toUpperCase());
}

function buildPersona(
  id: string,
  username: string,
  full_name: string,
  role: string,
  department: string,
  opts?: { tenant_id?: string; branch_id?: string; customer_id?: string; supplier_id?: string }
): MockUser {
  const tenantId = opts?.tenant_id ?? TENANT_ID;
  return {
    id,
    username,
    full_name,
    role,
    active: true,
    created_at: NOW,
    tenant_id: tenantId,
    company_id: tenantId,
    department,
    branch_id: opts?.branch_id ?? 'BR-DXB-01',
    customer_id: opts?.customer_id,
    supplier_id: opts?.supplier_id,
    email: `${username}@yasrah.example`,
    permissions: toUpperPerms(role, username),
  };
}

const DEFAULT_PERSONAS: MockUser[] = [
  // Platform roles
  buildPersona('u-superadmin', 'superadmin', 'Platform Super Admin', 'PLATFORM_SUPER_ADMIN', 'Platform'),
  buildPersona('u-admin', 'admin', 'System Administrator', 'PLATFORM_ADMIN', 'Platform'),
  buildPersona('u-support', 'support', 'Platform Support Specialist', 'PLATFORM_SUPPORT_ADMIN', 'Platform'),
  buildPersona('u-pfinance', 'pfinance', 'Platform Finance Admin', 'PLATFORM_FINANCE_ADMIN', 'Platform'),
  buildPersona('u-pauditor', 'pauditor', 'Platform Auditor', 'PLATFORM_AUDITOR', 'Platform'),

  // Tenant 1 roles
  buildPersona('u-owner', 'owner', 'Tariq Al-Mansoor', 'COMPANY_OWNER', 'Executive'),
  buildPersona('u-companyadmin', 'companyadmin', 'Sarah Jenkins', 'COMPANY_ADMIN', 'Executive'),
  buildPersona('u-gm', 'gm', 'General Manager', 'GENERAL_MANAGER', 'Executive'),
  buildPersona('u-opsmgr', 'opsmgr', 'Operations Manager', 'OPERATIONS_MANAGER', 'Operations'),
  buildPersona('u-ahmed', 'ahmed', 'Ahmed Khan', 'PRODUCTION_MANAGER', 'Manufacturing'),
  buildPersona('u-supervisor', 'supervisor', 'Production Supervisor', 'PRODUCTION_SUPERVISOR', 'Manufacturing'),
  buildPersona('u-sales', 'sales', 'Khalid Mansoor', 'SALES_MANAGER', 'Commercial'),
  buildPersona('u-salesexec', 'salesexec', 'Layla Sales Executive', 'SALES_EXECUTIVE', 'Commercial'),
  buildPersona('u-estimator', 'estimator', 'Zainab Ali', 'ESTIMATOR', 'Commercial'),
  buildPersona('u-rashid', 'rashid', 'Rashid (OP-001)', 'CUTTING_OPERATOR', 'Work Center 1'),
  buildPersona('u-joseph', 'joseph', 'Joseph (OP-002)', 'GRINDING_OPERATOR', 'Work Center 2'),
  buildPersona('u-arun', 'arun', 'Arun (OP-003)', 'TEMPERING_OPERATOR', 'Work Center 3'),
  buildPersona('u-imran', 'imran', 'Imran (OP-004)', 'ASSEMBLY_OPERATOR', 'Work Center 4'),
  buildPersona('u-mohammed', 'mohammed', 'Mohammed (OP-005)', 'QC_INSPECTOR', 'Quality Assurance'),
  buildPersona('u-qcmgr', 'qcmgr', 'Dr. Hassan Qasimi', 'QUALITY_MANAGER', 'Quality Assurance'),
  buildPersona('u-suresh', 'suresh', 'Suresh (OP-006)', 'PACKING_OPERATOR', 'Packing & Dispatch'),
  buildPersona('u-dispatch', 'dispatch', 'Nasser Al-Nuaimi', 'DISPATCH_MANAGER', 'Packing & Dispatch'),
  buildPersona('u-warehouse', 'warehouse', 'Bilal Siddiqui', 'WAREHOUSE_MANAGER', 'Supply Chain'),
  buildPersona('u-warehouseop', 'warehouseop', 'Omar Warehouse Op', 'WAREHOUSE_OPERATOR', 'Supply Chain'),
  buildPersona('u-procurement', 'procurement', 'Faisal Al-Zaabi', 'PROCUREMENT_MANAGER', 'Supply Chain'),
  buildPersona('u-procexec', 'procexec', 'Rami Procurement Exec', 'PROCUREMENT_EXECUTIVE', 'Supply Chain'),
  buildPersona('u-finance', 'finance', 'Fatima Al-Marzooqi', 'FINANCE_MANAGER', 'Finance & Accounts'),
  buildPersona('u-accountant', 'accountant', 'Noor Accountant', 'ACCOUNTANT', 'Finance & Accounts'),
  buildPersona('u-finviewer', 'finviewer', 'Samir Finance Viewer', 'FINANCE_VIEWER', 'Finance & Accounts'),
  buildPersona('u-projmgr', 'projmgr', 'Karim Project Manager', 'PROJECT_MANAGER', 'Projects'),
  buildPersona('u-siteeng', 'siteeng', 'Yousef Site Engineer', 'SITE_ENGINEER', 'Projects'),
  buildPersona('u-hrmgr', 'hrmgr', 'Mona HR Manager', 'HR_MANAGER', 'Human Resources'),
  buildPersona('u-auditor', 'auditor', 'Kareem Audit', 'AUDITOR', 'Compliance'),

  // External portal roles (Tenant 1)
  buildPersona('u-customer1', 'customer1', 'Al Noor Portal User', 'CUSTOMER', 'External', { customer_id: 'cust-1' }),
  buildPersona('u-supplier1', 'supplier1', 'Emirates Float Supplier Portal', 'SUPPLIER', 'External', { supplier_id: 'sup-1' }),

  // Tenant 2 user (for cross-tenant isolation testing)
  buildPersona('u-tenant2owner', 'tenant2owner', 'Horizon Tenant Owner', 'COMPANY_OWNER', 'Executive', { tenant_id: TENANT_2_ID }),
];

const FEATURE_KEYS = [
  'PRODUCTION',
  'INVENTORY',
  'QUALITY',
  'SALES',
  'CRM',
  'FINANCE',
  'ESTIMATION',
  'PROCUREMENT',
  'PACKING',
  'PACKING.RACK_MANAGEMENT',
  'GLASS_ENGINEERING',
  'REPORTS',
  'MAINTENANCE',
  'SITE_SURVEY',
  'GLASS_3D_STUDIO',
  'PROJECTS',
  'ORGANIZATION',
];

function createDefaultFeatureMap(): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const key of FEATURE_KEYS) {
    map[key] = true;
  }
  return map;
}

function createInitialState() {
  const users: MockUser[] = DEFAULT_PERSONAS.map((u) => ({ ...u, permissions: [...u.permissions] }));

  const tenantFeatures: Record<string, Record<string, boolean>> = {
    [TENANT_ID]: createDefaultFeatureMap(),
    [TENANT_2_ID]: createDefaultFeatureMap(),
  };

  const subscriptions: Record<string, TenantSubscription> = {
    [TENANT_ID]: { tenant_id: TENANT_ID, tier: 'ENTERPRISE', status: 'ACTIVE', max_users: 100 },
    [TENANT_2_ID]: { tenant_id: TENANT_2_ID, tier: 'PROFESSIONAL', status: 'ACTIVE', max_users: 25 },
  };

  const crossCompanyGrants: CrossCompanyGrant[] = [];
  const revokedPermissionsByUser: Record<string, string[]> = {};
  const auditLogs: AuditLogEntry[] = [];

  const customers = [
    { id: 'cust-1', tenant_id: TENANT_ID, name: 'Al Noor Facades LLC', code: 'CUST-001', email: 'projects@alnoorfacades.example', phone: '+971-4-555-0101', city: 'Dubai', credit_limit: 500000, status: 'ACTIVE', created_at: NOW, version: 1 },
    { id: 'cust-2', tenant_id: TENANT_ID, name: 'Emirates Horizon Towers', code: 'CUST-002', email: 'procurement@ehorizon.example', phone: '+971-2-555-0188', city: 'Abu Dhabi', credit_limit: 750000, status: 'ACTIVE', created_at: NOW, version: 1 },
    { id: 'cust-3', tenant_id: TENANT_ID, name: 'Gulf Architectural Glazing', code: 'CUST-003', email: 'orders@gulfglazing.example', phone: '+971-6-555-0142', city: 'Sharjah', credit_limit: 350000, status: 'ACTIVE', created_at: NOW, version: 1 },
    { id: 'cust-t2-1', tenant_id: TENANT_2_ID, name: 'Tenant 2 Confidential Client', code: 'CUST-T2-001', email: 'secret@tenant2.example', phone: '+971-4-555-9999', city: 'Dubai', credit_limit: 900000, status: 'ACTIVE', created_at: NOW, version: 1 },
  ];

  const projects = [
    { id: 'proj-1', tenant_id: TENANT_ID, customer_id: 'cust-1', name: 'Marina Skyview Curtain Wall', code: 'PRJ-2026-01', status: 'IN_PROGRESS', location: 'Dubai Marina', created_at: NOW, version: 1 },
    { id: 'proj-2', tenant_id: TENANT_ID, customer_id: 'cust-2', name: 'Saadiyat Pavilion Skylight', code: 'PRJ-2026-02', status: 'IN_PROGRESS', location: 'Abu Dhabi', created_at: NOW, version: 1 },
    { id: 'proj-3', tenant_id: TENANT_ID, customer_id: 'cust-3', name: 'Creekside Atrium Balustrades', code: 'PRJ-2026-03', status: 'PLANNED', location: 'Dubai Creek', created_at: NOW, version: 1 },
  ];

  const products = [
    { id: 'prod-1', tenant_id: TENANT_ID, code: 'IGU-24-LOWE', name: '24mm Double Glazed Low-E IGU (6+12A+6)', product_type: 'IGU', lites_per_unit: 2, routing_stages: [{ stage: 'CUTTING' }, { stage: 'GRINDING' }, { stage: 'TEMPERING' }, { stage: 'ASSEMBLY' }, { stage: 'QC' }, { stage: 'PACKING' }], created_at: NOW, version: 1 },
    { id: 'prod-2', tenant_id: TENANT_ID, code: 'TMP-12-CLR', name: '12mm Clear Tempered Safety Glass', product_type: 'TEMPERED', lites_per_unit: 1, routing_stages: [{ stage: 'CUTTING' }, { stage: 'GRINDING' }, { stage: 'TEMPERING' }, { stage: 'QC' }, { stage: 'PACKING' }], created_at: NOW, version: 1 },
    { id: 'prod-3', tenant_id: TENANT_ID, code: 'LAM-13.52-PVB', name: '13.52mm Laminated Acoustic Glass (6+1.52PVB+6)', product_type: 'LAMINATED', lites_per_unit: 2, routing_stages: [{ stage: 'CUTTING' }, { stage: 'GRINDING' }, { stage: 'ASSEMBLY' }, { stage: 'QC' }, { stage: 'PACKING' }], created_at: NOW, version: 1 },
  ];

  const workCenters = [
    { id: 'wc-1', tenant_id: TENANT_ID, code: 'WC-CUT-01', name: 'CNC Glass Cutting Table 01', stage: 'CUTTING', active: true, created_at: NOW, version: 1 },
    { id: 'wc-2', tenant_id: TENANT_ID, code: 'WC-EDG-01', name: 'Double Edger & Grinding Line 01', stage: 'GRINDING', active: true, created_at: NOW, version: 1 },
    { id: 'wc-3', tenant_id: TENANT_ID, code: 'WC-TMP-01', name: 'Horizontal Tempering Furnace 01', stage: 'TEMPERING', active: true, created_at: NOW, version: 1 },
    { id: 'wc-4', tenant_id: TENANT_ID, code: 'WC-IGU-01', name: 'Automated IGU Assembly Line 01', stage: 'ASSEMBLY', active: true, created_at: NOW, version: 1 },
    { id: 'wc-5', tenant_id: TENANT_ID, code: 'WC-QC-01', name: 'Optical & Flatness QC Station', stage: 'QC', active: true, created_at: NOW, version: 1 },
    { id: 'wc-6', tenant_id: TENANT_ID, code: 'WC-PCK-01', name: 'A-Frame Rack Packing Bay', stage: 'PACKING', active: true, created_at: NOW, version: 1 },
  ];

  const orders: MockOrder[] = [
    {
      id: 'ord-1',
      tenant_id: TENANT_ID,
      order_no: 'PO-2026-1001',
      customer_id: 'cust-1',
      project_id: 'proj-1',
      product_id: 'prod-1',
      glass_spec: '6mm Low-E #2 + 12mm Argon + 6mm Clear Tempered',
      width_mm: 1800,
      height_mm: 2400,
      quantity: 40,
      area_m2: 172.8,
      delivery_date: IN_7_DAYS,
      drawing_ref: 'DWG-MSV-CW-104',
      instructions: 'Polished flat edge, black warm-edge spacer',
      status: 'IN_PRODUCTION',
      created_by: 'ahmed',
      created_by_user_id: 'u-ahmed',
      created_at: NOW,
      version: 1,
      customer_name: 'Al Noor Facades LLC',
      project_name: 'Marina Skyview Curtain Wall',
      product_name: '24mm Double Glazed Low-E IGU (6+12A+6)',
      product_code: 'IGU-24-LOWE',
      lites_per_unit: 2,
      job_card_no: 'JC-2026-0101',
      job_card_id: 'jc-1',
    },
    {
      id: 'ord-2',
      tenant_id: TENANT_ID,
      order_no: 'PO-2026-1002',
      customer_id: 'cust-2',
      project_id: 'proj-2',
      product_id: 'prod-2',
      glass_spec: '12mm Clear Tempered Heat-Soaked',
      width_mm: 1200,
      height_mm: 2200,
      quantity: 25,
      area_m2: 66.0,
      delivery_date: IN_14_DAYS,
      drawing_ref: 'DWG-SPV-SK-022',
      instructions: 'CNC countersunk spider holes per CAD',
      status: 'IN_PRODUCTION',
      created_by: 'ahmed',
      created_by_user_id: 'u-ahmed',
      created_at: NOW,
      version: 1,
      customer_name: 'Emirates Horizon Towers',
      project_name: 'Saadiyat Pavilion Skylight',
      product_name: '12mm Clear Tempered Safety Glass',
      product_code: 'TMP-12-CLR',
      lites_per_unit: 1,
      job_card_no: 'JC-2026-0102',
      job_card_id: 'jc-2',
    },
    {
      id: 'ord-3',
      tenant_id: TENANT_ID,
      order_no: 'PO-2026-1003',
      customer_id: 'cust-3',
      project_id: 'proj-3',
      product_id: 'prod-3',
      glass_spec: '13.52mm Clear Laminated SentryGlas',
      width_mm: 1500,
      height_mm: 1100,
      quantity: 30,
      area_m2: 49.5,
      delivery_date: YESTERDAY,
      drawing_ref: 'DWG-CKS-BL-008',
      instructions: 'Exposed top edge mirror polish',
      status: 'COMPLETED',
      created_by: 'sales',
      created_by_user_id: 'u-sales',
      created_at: NOW,
      version: 1,
      customer_name: 'Gulf Architectural Glazing',
      project_name: 'Creekside Atrium Balustrades',
      product_name: '13.52mm Laminated Acoustic Glass (6+1.52PVB+6)',
      product_code: 'LAM-13.52-PVB',
      lites_per_unit: 2,
      job_card_no: 'JC-2026-0103',
      job_card_id: 'jc-3',
    },
    {
      id: 'ord-t2-1',
      tenant_id: TENANT_2_ID,
      order_no: 'PO-T2-9001',
      customer_id: 'cust-t2-1',
      project_id: null,
      product_id: 'prod-1',
      glass_spec: '10mm Clear Tempered',
      width_mm: 1000,
      height_mm: 2000,
      quantity: 10,
      area_m2: 20,
      delivery_date: IN_14_DAYS,
      drawing_ref: null,
      instructions: null,
      status: 'IN_PRODUCTION',
      created_by: 'tenant2owner',
      created_by_user_id: 'u-tenant2owner',
      created_at: NOW,
      version: 1,
      customer_name: 'Tenant 2 Confidential Client',
      project_name: null,
      product_name: 'Tenant 2 Glass',
      product_code: 'T2-GLS',
      lites_per_unit: 1,
      job_card_no: null,
      job_card_id: null,
    },
  ];

  const jobCards: MockJobCard[] = [
    {
      id: 'jc-1',
      tenant_id: TENANT_ID,
      job_card_no: 'JC-2026-0101',
      production_order_id: 'ord-1',
      qr_token: 'QR-JC-2026-0101',
      status: 'IN_PRODUCTION',
      created_at: NOW,
      closed_at: null,
      qr_expires_at: null,
      version: 1,
      customer_name: 'Al Noor Facades LLC',
      project_name: 'Marina Skyview Curtain Wall',
      product_name: '24mm Double Glazed Low-E IGU (6+12A+6)',
      product_code: 'IGU-24-LOWE',
      lites_per_unit: 2,
      routing_steps: [
        { id: 'rs-1-1', sequence: 1, stage: 'CUTTING', work_center_id: 'wc-1', work_center_code: 'WC-CUT-01', work_center_name: 'CNC Glass Cutting Table 01', planned_qty: 80, qty_unit: 'LITES', status: 'COMPLETED', completed_qty: 80, start_at: NOW, end_at: NOW, operator_name: 'Rashid (OP-001)', version: 1 },
        { id: 'rs-1-2', sequence: 2, stage: 'GRINDING', work_center_id: 'wc-2', work_center_code: 'WC-EDG-01', work_center_name: 'Double Edger & Grinding Line 01', planned_qty: 80, qty_unit: 'LITES', status: 'COMPLETED', completed_qty: 80, start_at: NOW, end_at: NOW, operator_name: 'Joseph (OP-002)', version: 1 },
        { id: 'rs-1-3', sequence: 3, stage: 'TEMPERING', work_center_id: 'wc-3', work_center_code: 'WC-TMP-01', work_center_name: 'Horizontal Tempering Furnace 01', planned_qty: 80, qty_unit: 'LITES', status: 'IN_PROGRESS', completed_qty: 52, start_at: NOW, end_at: null, operator_name: 'Arun (OP-003)', version: 1 },
        { id: 'rs-1-4', sequence: 4, stage: 'ASSEMBLY', work_center_id: 'wc-4', work_center_code: 'WC-IGU-01', work_center_name: 'Automated IGU Assembly Line 01', planned_qty: 40, qty_unit: 'UNITS', status: 'NOT_STARTED', completed_qty: 0, start_at: null, end_at: null, operator_name: null, version: 1 },
        { id: 'rs-1-5', sequence: 5, stage: 'QC', work_center_id: 'wc-5', work_center_code: 'WC-QC-01', work_center_name: 'Optical & Flatness QC Station', planned_qty: 40, qty_unit: 'UNITS', status: 'NOT_STARTED', completed_qty: 0, start_at: null, end_at: null, operator_name: null, version: 1 },
        { id: 'rs-1-6', sequence: 6, stage: 'PACKING', work_center_id: 'wc-6', work_center_code: 'WC-PCK-01', work_center_name: 'A-Frame Rack Packing Bay', planned_qty: 40, qty_unit: 'UNITS', status: 'NOT_STARTED', completed_qty: 0, start_at: null, end_at: null, operator_name: null, version: 1 },
      ],
    },
    {
      id: 'jc-2',
      tenant_id: TENANT_ID,
      job_card_no: 'JC-2026-0102',
      production_order_id: 'ord-2',
      qr_token: 'QR-JC-2026-0102',
      status: 'IN_PRODUCTION',
      created_at: NOW,
      closed_at: null,
      qr_expires_at: null,
      version: 1,
      customer_name: 'Emirates Horizon Towers',
      project_name: 'Saadiyat Pavilion Skylight',
      product_name: '12mm Clear Tempered Safety Glass',
      product_code: 'TMP-12-CLR',
      lites_per_unit: 1,
      routing_steps: [
        { id: 'rs-2-1', sequence: 1, stage: 'CUTTING', work_center_id: 'wc-1', work_center_code: 'WC-CUT-01', work_center_name: 'CNC Glass Cutting Table 01', planned_qty: 25, qty_unit: 'LITES', status: 'COMPLETED', completed_qty: 25, start_at: NOW, end_at: NOW, operator_name: 'Rashid (OP-001)', version: 1 },
        { id: 'rs-2-2', sequence: 2, stage: 'GRINDING', work_center_id: 'wc-2', work_center_code: 'WC-EDG-01', work_center_name: 'Double Edger & Grinding Line 01', planned_qty: 25, qty_unit: 'LITES', status: 'IN_PROGRESS', completed_qty: 14, start_at: NOW, end_at: null, operator_name: 'Joseph (OP-002)', version: 1 },
        { id: 'rs-2-3', sequence: 3, stage: 'TEMPERING', work_center_id: 'wc-3', work_center_code: 'WC-TMP-01', work_center_name: 'Horizontal Tempering Furnace 01', planned_qty: 25, qty_unit: 'LITES', status: 'NOT_STARTED', completed_qty: 0, start_at: null, end_at: null, operator_name: null, version: 1 },
        { id: 'rs-2-4', sequence: 4, stage: 'QC', work_center_id: 'wc-5', work_center_code: 'WC-QC-01', work_center_name: 'Optical & Flatness QC Station', planned_qty: 25, qty_unit: 'UNITS', status: 'NOT_STARTED', completed_qty: 0, start_at: null, end_at: null, operator_name: null, version: 1 },
        { id: 'rs-2-5', sequence: 5, stage: 'PACKING', work_center_id: 'wc-6', work_center_code: 'WC-PCK-01', work_center_name: 'A-Frame Rack Packing Bay', planned_qty: 25, qty_unit: 'UNITS', status: 'NOT_STARTED', completed_qty: 0, start_at: null, end_at: null, operator_name: null, version: 1 },
      ],
    },
    {
      id: 'jc-3',
      tenant_id: TENANT_ID,
      job_card_no: 'JC-2026-0103',
      production_order_id: 'ord-3',
      qr_token: 'QR-JC-2026-0103',
      status: 'COMPLETED',
      created_at: NOW,
      closed_at: NOW,
      qr_expires_at: null,
      version: 1,
      customer_name: 'Gulf Architectural Glazing',
      project_name: 'Creekside Atrium Balustrades',
      product_name: '13.52mm Laminated Acoustic Glass (6+1.52PVB+6)',
      product_code: 'LAM-13.52-PVB',
      lites_per_unit: 2,
      routing_steps: [
        { id: 'rs-3-1', sequence: 1, stage: 'CUTTING', work_center_id: 'wc-1', work_center_code: 'WC-CUT-01', work_center_name: 'CNC Glass Cutting Table 01', planned_qty: 60, qty_unit: 'LITES', status: 'COMPLETED', completed_qty: 60, start_at: NOW, end_at: NOW, operator_name: 'Rashid (OP-001)', version: 1 },
        { id: 'rs-3-2', sequence: 2, stage: 'GRINDING', work_center_id: 'wc-2', work_center_code: 'WC-EDG-01', work_center_name: 'Double Edger & Grinding Line 01', planned_qty: 60, qty_unit: 'LITES', status: 'COMPLETED', completed_qty: 60, start_at: NOW, end_at: NOW, operator_name: 'Joseph (OP-002)', version: 1 },
        { id: 'rs-3-3', sequence: 3, stage: 'ASSEMBLY', work_center_id: 'wc-4', work_center_code: 'WC-IGU-01', work_center_name: 'Automated IGU Assembly Line 01', planned_qty: 30, qty_unit: 'UNITS', status: 'COMPLETED', completed_qty: 30, start_at: NOW, end_at: NOW, operator_name: 'Imran (OP-004)', version: 1 },
        { id: 'rs-3-4', sequence: 4, stage: 'QC', work_center_id: 'wc-5', work_center_code: 'WC-QC-01', work_center_name: 'Optical & Flatness QC Station', planned_qty: 30, qty_unit: 'UNITS', status: 'COMPLETED', completed_qty: 30, start_at: NOW, end_at: NOW, operator_name: 'Mohammed (OP-005)', version: 1 },
        { id: 'rs-3-5', sequence: 5, stage: 'PACKING', work_center_id: 'wc-6', work_center_code: 'WC-PCK-01', work_center_name: 'A-Frame Rack Packing Bay', planned_qty: 30, qty_unit: 'UNITS', status: 'COMPLETED', completed_qty: 30, start_at: NOW, end_at: NOW, operator_name: 'Suresh (OP-006)', version: 1 },
      ],
    },
  ];

  const rawMaterials = [
    { id: 'rm-1', tenant_id: TENANT_ID, code: 'GLS-CLR-06', name: '6mm Clear Float Jumbo Sheet (3210x2250)', material_type: 'GLASS_SHEET', unit_of_measure: 'SQM', thickness_mm: 6, width_mm: 3210, height_mm: 2250, color: 'Clear', min_stock_level: 400, reorder_level: 500, unit_cost: 42, currency: 'AED', active: true },
    { id: 'rm-2', tenant_id: TENANT_ID, code: 'GLS-LOWE-06', name: '6mm Solar Low-E Coated Jumbo Sheet', material_type: 'GLASS_SHEET', unit_of_measure: 'SQM', thickness_mm: 6, width_mm: 3210, height_mm: 2250, color: 'Neutral Tint', min_stock_level: 300, reorder_level: 400, unit_cost: 78, currency: 'AED', active: true },
    { id: 'rm-3', tenant_id: TENANT_ID, code: 'GLS-CLR-12', name: '12mm Clear Float Architectural Sheet', material_type: 'GLASS_SHEET', unit_of_measure: 'SQM', thickness_mm: 12, width_mm: 3210, height_mm: 2400, color: 'Clear', min_stock_level: 250, reorder_level: 320, unit_cost: 95, currency: 'AED', active: true },
    { id: 'rm-4', tenant_id: TENANT_ID, code: 'SPC-WARM-12', name: '12mm Warm-Edge Black Spacer Bar', material_type: 'SPACER', unit_of_measure: 'METER', min_stock_level: 800, reorder_level: 1000, unit_cost: 6.5, currency: 'AED', active: true },
    { id: 'rm-5', tenant_id: TENANT_ID, code: 'SLN-SIL-200', name: 'Two-Part Structural Silicone Sealant', material_type: 'SEALANT', unit_of_measure: 'LITER', min_stock_level: 150, reorder_level: 200, unit_cost: 34, currency: 'AED', active: true },
  ];

  const stockAvailability = [
    { material_id: 'rm-1', material_code: 'GLS-CLR-06', material_name: '6mm Clear Float Jumbo Sheet (3210x2250)', total_on_hand: 1420, total_reserved: 220, total_available: 1200, unit_of_measure: 'SQM', low_stock: false, reorder_needed: false, stock_entries: [{ id: 'se-1', material_id: 'rm-1', location: 'BAY-A1', batch_no: 'B26-01', quantity_on_hand: 1420, quantity_reserved: 220, quantity_available: 1200, material_code: 'GLS-CLR-06', material_name: '6mm Clear Float Jumbo Sheet (3210x2250)' }] },
    { material_id: 'rm-2', material_code: 'GLS-LOWE-06', material_name: '6mm Solar Low-E Coated Jumbo Sheet', total_on_hand: 280, total_reserved: 90, total_available: 190, unit_of_measure: 'SQM', low_stock: true, reorder_needed: true, stock_entries: [{ id: 'se-2', material_id: 'rm-2', location: 'BAY-A2', batch_no: 'B26-04', quantity_on_hand: 280, quantity_reserved: 90, quantity_available: 190, material_code: 'GLS-LOWE-06', material_name: '6mm Solar Low-E Coated Jumbo Sheet' }] },
    { material_id: 'rm-3', material_code: 'GLS-CLR-12', material_name: '12mm Clear Float Architectural Sheet', total_on_hand: 640, total_reserved: 80, total_available: 560, unit_of_measure: 'SQM', low_stock: false, reorder_needed: false, stock_entries: [{ id: 'se-3', material_id: 'rm-3', location: 'BAY-B1', batch_no: 'B26-07', quantity_on_hand: 640, quantity_reserved: 80, quantity_available: 560, material_code: 'GLS-CLR-12', material_name: '12mm Clear Float Architectural Sheet' }] },
    { material_id: 'rm-4', material_code: 'SPC-WARM-12', material_name: '12mm Warm-Edge Black Spacer Bar', total_on_hand: 2400, total_reserved: 350, total_available: 2050, unit_of_measure: 'METER', low_stock: false, reorder_needed: false, stock_entries: [{ id: 'se-4', material_id: 'rm-4', location: 'RACK-C3', batch_no: 'B26-11', quantity_on_hand: 2400, quantity_reserved: 350, quantity_available: 2050, material_code: 'SPC-WARM-12', material_name: '12mm Warm-Edge Black Spacer Bar' }] },
    { material_id: 'rm-5', material_code: 'SLN-SIL-200', material_name: 'Two-Part Structural Silicone Sealant', total_on_hand: 110, total_reserved: 30, total_available: 80, unit_of_measure: 'LITER', low_stock: true, reorder_needed: true, stock_entries: [{ id: 'se-5', material_id: 'rm-5', location: 'CHEM-D1', batch_no: 'B26-15', quantity_on_hand: 110, quantity_reserved: 30, quantity_available: 80, material_code: 'SLN-SIL-200', material_name: 'Two-Part Structural Silicone Sealant' }] },
  ];

  const stockAdjustments: MockStockAdjustment[] = [
    { id: 'adj-1', tenant_id: TENANT_ID, material_id: 'rm-2', quantity_delta: -15, reason: 'Edge chip breakage during handling', status: 'PENDING_APPROVAL', created_by_user_id: 'u-warehouseop', approved_by_user_id: null, created_at: NOW },
  ];

  const suppliers = [
    { id: 'sup-1', tenant_id: TENANT_ID, code: 'SUP-001', name: 'Emirates Float Glass LLC', contact_name: 'Rashid Al-Maktoum', email: 'sales@efg.example', phone: '+971-2-555-2100', payment_terms: 'NET_30', status: 'ACTIVE', created_at: NOW },
    { id: 'sup-2', tenant_id: TENANT_ID, code: 'SUP-002', name: 'Guardian Gulf Coatings', contact_name: 'Nadia Karim', email: 'orders@guardiangulf.example', phone: '+971-7-555-8800', payment_terms: 'NET_45', status: 'ACTIVE', created_at: NOW },
  ];

  const purchaseOrders: MockPurchaseOrder[] = [
    { id: 'po-1', tenant_id: TENANT_ID, po_number: 'PO-SUP-2026-014', supplier_id: 'sup-1', supplier_name: 'Emirates Float Glass LLC', status: 'APPROVED', order_date: YESTERDAY, expected_delivery_date: IN_7_DAYS, currency: 'AED', total_amount: 84500, created_by_user_id: 'u-procexec', approved_by_user_id: 'u-procurement', items: [{ material_id: 'rm-2', material_name: '6mm Solar Low-E Coated Jumbo Sheet', quantity: 500, unit_price: 78, total_price: 39000 }], created_at: NOW },
    { id: 'po-2', tenant_id: TENANT_ID, po_number: 'PO-SUP-2026-015', supplier_id: 'sup-2', supplier_name: 'Guardian Gulf Coatings', status: 'PENDING_APPROVAL', order_date: NOW.slice(0, 10), expected_delivery_date: IN_14_DAYS, currency: 'AED', total_amount: 42000, created_by_user_id: 'u-procurement', approved_by_user_id: null, items: [{ material_id: 'rm-5', material_name: 'Two-Part Structural Silicone Sealant', quantity: 300, unit_price: 34, total_price: 10200 }], created_at: NOW },
  ];

  const payments: MockPayment[] = [
    { id: 'pay-1', tenant_id: TENANT_ID, invoice_id: 'inv-1', amount: 25000, currency: 'AED', status: 'PENDING_APPROVAL', created_by_user_id: 'u-accountant', approved_by_user_id: null, created_at: NOW },
    { id: 'pay-2', tenant_id: TENANT_ID, invoice_id: 'inv-1', amount: 50000, currency: 'AED', status: 'PENDING_APPROVAL', created_by_user_id: 'u-finance', approved_by_user_id: null, created_at: NOW },
  ];

  const journals: MockJournal[] = [
    { id: 'jrn-1', tenant_id: TENANT_ID, reference: 'JRN-2026-009', amount: 18500, status: 'DRAFT', created_by_user_id: 'u-accountant', posted_by_user_id: null, created_at: NOW },
  ];

  const notifications = [
    { id: 'notif-1', tenant_id: TENANT_ID, title: 'Low Stock Alert: 6mm Solar Low-E', body: 'Available quantity (190 SQM) is below reorder level (400 SQM).', category: 'INVENTORY', entity_type: 'RAW_MATERIAL', entity_id: 'rm-2', deep_link: '/inventory', is_read: false, read_at: null, created_at: NOW },
    { id: 'notif-2', tenant_id: TENANT_ID, title: 'Job Card JC-2026-0101 in Tempering', body: '52 of 80 lites completed at WC-TMP-01.', category: 'PRODUCTION', entity_type: 'JOB_CARD', entity_id: 'jc-1', deep_link: '/job-cards/jc-1', is_read: false, read_at: null, created_at: NOW },
  ];

  const companies = [
    { id: TENANT_ID, slug: 'yasrah-glass', name: 'Yasrah Glass Manufacturing LLC', status: 'ACTIVE', subscription_tier: 'ENTERPRISE', is_demo: true, config_version: 1, contact_email: 'ops@yasrah.example', custom_domain: null as string | null, deployment_url: null as string | null, active_users: users.filter((u) => u.tenant_id === TENANT_ID).length, created_at: NOW, updated_at: NOW },
    { id: TENANT_2_ID, slug: 'horizon-glass', name: 'Horizon Architectural Glass LLC', status: 'ACTIVE', subscription_tier: 'PROFESSIONAL', is_demo: false, config_version: 1, contact_email: 'ops@horizon.example', custom_domain: null as string | null, deployment_url: null as string | null, active_users: users.filter((u) => u.tenant_id === TENANT_2_ID).length, created_at: NOW, updated_at: NOW },
  ];

  const glass3dCategories = [
    { id: 'g3d-cat-1', name: 'Curtain Wall IGUs', slug: 'curtain-wall-igus', description: 'High-performance architectural insulating glass units', displayOrder: 1, active: true },
    { id: 'g3d-cat-2', name: 'Frameless Balustrades', slug: 'frameless-balustrades', description: 'Laminated tempered safety railings and balustrades', displayOrder: 2, active: true },
    { id: 'g3d-cat-3', name: 'Shower & Interior Partitions', slug: 'interior-partitions', description: 'Acoustic and frameless architectural partitions', displayOrder: 3, active: true },
  ];

  const glass3dModels = [
    { id: 'g3d-mod-1', name: 'Solar Low-E Double Glazed Facade Unit', code: 'G3D-IGU-24', categoryId: 'g3d-cat-1', categoryName: 'Curtain Wall IGUs', glassType: 'IGU', thicknessMm: 24, widthMm: 1800, heightMm: 2400, status: 'PUBLISHED', version: 1, createdAt: NOW },
    { id: 'g3d-mod-2', name: 'Frameless Laminated Balcony Balustrade', code: 'G3D-BAL-17', categoryId: 'g3d-cat-2', categoryName: 'Frameless Balustrades', glassType: 'LAMINATED', thicknessMm: 17.52, widthMm: 1500, heightMm: 1100, status: 'PUBLISHED', version: 1, createdAt: NOW },
    { id: 'g3d-mod-3', name: 'Acoustic Office Partition Panel', code: 'G3D-PRT-12', categoryId: 'g3d-cat-3', categoryName: 'Shower & Interior Partitions', glassType: 'TEMPERED', thicknessMm: 12, widthMm: 1200, heightMm: 2700, status: 'PUBLISHED', version: 1, createdAt: NOW },
  ];

  const scanEvents = [
    { id: 1, tenant_id: TENANT_ID, event_uuid: 'evt-1', job_card_id: 'jc-1', routing_step_id: 'rs-1-1', work_center_id: 'wc-1', operator_id: 'u-rashid', action: 'CLOSE', scanned_at: NOW, accepted: true, reason: null, operator_name: 'Rashid (OP-001)', work_center_code: 'WC-CUT-01', stage: 'CUTTING', job_card_no: 'JC-2026-0101' },
    { id: 2, tenant_id: TENANT_ID, event_uuid: 'evt-2', job_card_id: 'jc-1', routing_step_id: 'rs-1-3', work_center_id: 'wc-3', operator_id: 'u-arun', action: 'START', scanned_at: NOW, accepted: true, reason: null, operator_name: 'Arun (OP-003)', work_center_code: 'WC-TMP-01', stage: 'TEMPERING', job_card_no: 'JC-2026-0101' },
  ];

  const shiftHandovers = [
    { id: 'sh-1', tenant_id: TENANT_ID, shift_date: NOW.slice(0, 10), shift_name: 'Morning -> Evening', from_shift: 'SHIFT_A', to_shift: 'SHIFT_B', work_center_id: 'wc-3', outgoing_notes: 'Furnace temperature stable at 680C, 52 lites completed on JC-2026-0101.', incoming_notes: 'Finish remaining 28 lites and move rack to IGU line.', open_issues: 'None', safety_notes: 'All PPE and quench blowers verified.', handed_over_by: 'Arun (OP-003)', created_at: NOW },
  ];

  const downtimeLogs: JsonObject[] = [];
  const cuttingPatterns: JsonObject[] = [
    { id: 'cp-1', tenant_id: TENANT_ID, name: 'Marina Tower Standard 6mm Cut', description: 'Optimized jumbo sheet nesting', sheet_width_mm: 3210, sheet_height_mm: 2250, sheet_thickness_mm: 6, glass_spec: '6mm Low-E #2', parts: [{ id: 'p-1', part_name: 'Curtain Wall Lite A', width_mm: 1800, height_mm: 2400, quantity_per_pattern: 1 }], created_at: NOW },
  ];
  const qcInspections: Array<{ id: string; tenant_id: string; job_card_id: string; status: string; created_by_user_id: string }> = [
    { id: 'qci-1', tenant_id: TENANT_ID, job_card_id: 'jc-1', status: 'ON_HOLD', created_by_user_id: 'u-mohammed' },
  ];
  const reworkItems: JsonObject[] = [];
  const packingBatches: JsonObject[] = [];
  const surveys: JsonObject[] = [];
  const estimations: JsonObject[] = [];
  const quotations: JsonObject[] = [];
  const salesOrders: JsonObject[] = [];
  const leads: JsonObject[] = [
    { id: 'lead-1', tenant_id: TENANT_ID, company_name: 'Pearl Creek Developments', contact_name: 'Omar Hassan', email: 'omar@pearlcreek.example', phone: '+971-4-555-7711', source: 'REFERRAL', estimated_value: 320000, status: 'QUALIFIED', created_at: NOW },
  ];
  const enquiries: JsonObject[] = [];
  const dispatchNotes: JsonObject[] = [];
  const invoices: Array<JsonObject & { id: string; tenant_id: string; customer_id: string }> = [
    { id: 'inv-1', tenant_id: TENANT_ID, invoice_no: 'INV-2026-0041', customer_id: 'cust-1', customer_name: 'Al Noor Facades LLC', issue_date: YESTERDAY, due_date: IN_14_DAYS, subtotal: 145000, vat_amount: 7250, total_amount: 152250, paid_amount: 75000, balance_due: 77250, status: 'PARTIALLY_PAID', currency: 'AED' },
    { id: 'inv-2', tenant_id: TENANT_ID, invoice_no: 'INV-2026-0042', customer_id: 'cust-2', customer_name: 'Emirates Horizon Towers', issue_date: YESTERDAY, due_date: IN_14_DAYS, subtotal: 90000, vat_amount: 4500, total_amount: 94500, paid_amount: 0, balance_due: 94500, status: 'ISSUED', currency: 'AED' },
    { id: 'inv-t2-1', tenant_id: TENANT_2_ID, invoice_no: 'INV-T2-0001', customer_id: 'cust-t2-1', customer_name: 'Tenant 2 Confidential Client', issue_date: YESTERDAY, due_date: IN_14_DAYS, subtotal: 50000, vat_amount: 2500, total_amount: 52500, paid_amount: 0, balance_due: 52500, status: 'ISSUED', currency: 'AED' },
  ];

  const glassRemnants: Array<JsonObject & { id: string; tenant_id: string; remnantCode: string; status: string; widthMm: number; heightMm: number; thicknessMm: number; areaM2: number; glassType: string; unitCostPerM2: number; estimatedValue: number }> = [
    {
      id: 'rem-1',
      tenant_id: TENANT_ID,
      remnantCode: 'REM-6MM-A101',
      qrPayload: 'YASRAH:REMNANT:REM-6MM-A101:1150x1850x6',
      parentMaterialId: 'rm-1',
      glassType: '6mm Clear Float',
      thicknessMm: 6,
      widthMm: 1150,
      heightMm: 1850,
      areaM2: 2.1275,
      status: 'REGISTERED',
      sourceSheetIndex: 1,
      rackCode: 'REM-R1',
      location: 'REMNANT-ZONE',
      unitCostPerM2: 85,
      estimatedValue: 180.84,
      notes: 'Clean offcut from Door set cutting run',
      createdBy: 'rashid',
      createdAt: YESTERDAY,
      updatedAt: YESTERDAY,
    },
    {
      id: 'rem-2',
      tenant_id: TENANT_ID,
      remnantCode: 'REM-12MM-B204',
      qrPayload: 'YASRAH:REMNANT:REM-12MM-B204:900x1400x12',
      parentMaterialId: 'rm-3',
      glassType: '12mm Tempered Clear',
      thicknessMm: 12,
      widthMm: 900,
      heightMm: 1400,
      areaM2: 1.26,
      status: 'REUSED',
      sourceSheetIndex: 2,
      rackCode: 'REM-R2',
      location: 'REMNANT-ZONE',
      reusedAreaM2: 1.18,
      reusedAt: NOW,
      unitCostPerM2: 140,
      estimatedValue: 176.4,
      notes: 'Reused for side-lite order SO-2026-01',
      createdBy: 'rashid',
      createdAt: YESTERDAY,
      updatedAt: NOW,
    },
  ];
  const glassRemnantEvents: JsonObject[] = [
    { id: 'remev-1', tenant_id: TENANT_ID, remnantId: 'rem-1', eventType: 'REGISTERED', fromStatus: 'IDENTIFIED', toStatus: 'REGISTERED', actorUsername: 'warehouse_op', referenceNo: 'REM-R1', notes: 'Placed on remnant rack REM-R1', createdAt: YESTERDAY },
  ];
  const stockMovements: Array<{ id: string; tenant_id: string; material_id: string; movement_type: string; quantity: number; reference_no: string; created_at: string }> = [
    { id: 'mv-1', tenant_id: TENANT_ID, material_id: 'rm-1', movement_type: 'RECEIPT', quantity: 1420, reference_no: 'GRN-INIT-01', created_at: YESTERDAY },
    { id: 'mv-2', tenant_id: TENANT_ID, material_id: 'rm-2', movement_type: 'RECEIPT', quantity: 280, reference_no: 'GRN-INIT-02', created_at: YESTERDAY },
    { id: 'mv-3', tenant_id: TENANT_ID, material_id: 'rm-3', movement_type: 'RECEIPT', quantity: 640, reference_no: 'GRN-INIT-03', created_at: YESTERDAY },
    { id: 'mv-4', tenant_id: TENANT_ID, material_id: 'rm-4', movement_type: 'RECEIPT', quantity: 2400, reference_no: 'GRN-INIT-04', created_at: YESTERDAY },
    { id: 'mv-5', tenant_id: TENANT_ID, material_id: 'rm-5', movement_type: 'RECEIPT', quantity: 110, reference_no: 'GRN-INIT-05', created_at: YESTERDAY },
  ];
  const stockAdjustmentRequests: Array<JsonObject & { id: string; tenant_id: string; requestNo: string; materialId: string; currentQty: number; targetQty: number; deltaQty: number; status: string; requestedBy: string; requestedByUserId: string }> = [
    {
      id: 'adjreq-1',
      tenant_id: TENANT_ID,
      requestNo: 'ADJ-2026-001',
      materialId: 'rm-2',
      location: 'MAIN',
      currentQty: 280,
      targetQty: 265,
      deltaQty: -15,
      reason: 'Cycle count breakage variance in Bay A2',
      status: 'PENDING_APPROVAL',
      requestedBy: 'warehouse_op',
      requestedByUserId: 'u-warehouseop',
      approvedBy: null,
      createdAt: NOW,
    },
  ];
  const crmContacts: JsonObject[] = [];
  const crmFollowUps: JsonObject[] = [];
  const crmCommunications: JsonObject[] = [];
  const salesEnquiries: JsonObject[] = [];
  const salesOrderAmendments: JsonObject[] = [];
  const procurementRequisitions: JsonObject[] = [];
  const procurementQuotations: JsonObject[] = [];
  const procurementGrns: JsonObject[] = [];
  const procurementInspections: JsonObject[] = [];
  const procurementInvoices: JsonObject[] = [];
  const glassConfigurations: Array<JsonObject & { id: string; tenant_id: string; code: string; name: string; version: number; status: string; validation_status: string }> = [
    {
      id: 'gcfg-1',
      tenant_id: TENANT_ID,
      code: 'DGU-28-LOWE',
      name: '28mm Double Glazed Low-E Argon',
      description: 'Curtain wall vision panel with warm-edge spacer and soft-coat Low-E on surface #2.',
      glazing_type: 'DOUBLE',
      shape: 'RECTANGLE',
      width_mm: 1200,
      height_mm: 2400,
      total_thickness_mm: 28,
      u_value_wm2k: 1.12,
      acoustic_db: 34,
      light_transmission_pct: 71,
      shgc: 0.42,
      tempering_required: true,
      heat_soak_required: false,
      edge_process_type: 'FLAT_POLISHED',
      drilling_count: 0,
      cutout_count: 0,
      validation_status: 'VALID',
      validation_issues: [],
      bom: [
        { line_no: 1, component_type: 'GLASS', material_code: 'GLS-6-LOWE', description: '6 mm Clear Low-E Float', quantity: 2.88, unit: 'm2', notes: 'Outer lite' },
        { line_no: 2, component_type: 'SPACER', material_code: 'SPC-16-WE', description: '16 mm Warm-Edge Spacer Bar', quantity: 7.2, unit: 'lm', notes: 'Perimeter' },
        { line_no: 3, component_type: 'GLASS', material_code: 'GLS-6-CLR', description: '6 mm Clear Float', quantity: 2.88, unit: 'm2', notes: 'Inner lite' },
      ],
      routing: [
        { sequence: 10, stage: 'CUTTING', operation_code: 'OP-CUT', operation_name: 'CNC Glass Cutting', work_center_code: 'WC-CUT-01', qty_type: 'AREA_M2', setup_minutes: 5, run_minutes_per_unit: 1.5, estimated_minutes: 13.6, rate_per_unit: 12.0 },
        { sequence: 20, stage: 'GRINDING', operation_code: 'OP-EDG', operation_name: 'Flat Polish Edge Grinding', work_center_code: 'WC-EDG-01', qty_type: 'PERIMETER_M', setup_minutes: 4, run_minutes_per_unit: 1.2, estimated_minutes: 21.3, rate_per_unit: 8.5 },
        { sequence: 30, stage: 'TEMPERING', operation_code: 'OP-TMP', operation_name: 'Furnace Tempering', work_center_code: 'WC-TMP-01', qty_type: 'AREA_M2', setup_minutes: 10, run_minutes_per_unit: 2.5, estimated_minutes: 24.4, rate_per_unit: 24.0 },
        { sequence: 40, stage: 'IGU_ASSEMBLY', operation_code: 'OP-IGU', operation_name: 'Argon-Filled IGU Assembly', work_center_code: 'WC-IGU-01', qty_type: 'UNIT', setup_minutes: 6, run_minutes_per_unit: 8.0, estimated_minutes: 14.0, rate_per_unit: 32.0 },
      ],
      status: 'APPROVED',
      approved_by: 'Zainab Ali',
      approved_at: NOW,
      version: 1,
      created_at: NOW,
      updated_at: NOW,
      layers: [
        { id: 'gl-1', layer_sequence: 1, layer_type: 'GLASS_PANE', glass_type: 'CLEAR_FLOAT', thickness_mm: 6, tint: 'CLEAR', coating: 'LOW_E' },
        { id: 'gl-2', layer_sequence: 2, layer_type: 'SPACER_CAVITY', thickness_mm: 16, spacer_material: 'WARM_EDGE', gas_fill: 'ARGON_90' },
        { id: 'gl-3', layer_sequence: 3, layer_type: 'GLASS_PANE', glass_type: 'CLEAR_FLOAT', thickness_mm: 6, tint: 'CLEAR' },
      ],
    },
    {
      id: 'gcfg-2',
      tenant_id: TENANT_ID,
      code: 'LAM-1352-SGP',
      name: '13.52mm SentryGlas Structural Balustrade',
      description: '6+6mm tempered laminated safety balustrade with 1.52mm SGP structural interlayer.',
      glazing_type: 'LAMINATED',
      shape: 'RECTANGLE',
      width_mm: 1500,
      height_mm: 1100,
      total_thickness_mm: 13.52,
      u_value_wm2k: 5.2,
      acoustic_db: 38,
      light_transmission_pct: 86,
      shgc: 0.72,
      tempering_required: true,
      heat_soak_required: true,
      edge_process_type: 'FLAT_POLISHED',
      drilling_count: 4,
      cutout_count: 0,
      validation_status: 'PENDING',
      validation_issues: [],
      bom: [],
      routing: [],
      status: 'DRAFT',
      approved_by: null,
      approved_at: null,
      version: 1,
      created_at: NOW,
      updated_at: NOW,
      layers: [
        { id: 'gl-4', layer_sequence: 1, layer_type: 'GLASS_PANE', glass_type: 'LOW_IRON', thickness_mm: 6, tint: 'ULTRA_CLEAR' },
        { id: 'gl-5', layer_sequence: 2, layer_type: 'SGP_INTERLAYER', thickness_mm: 1.52, interlayer_type: 'SGP_152' },
        { id: 'gl-6', layer_sequence: 3, layer_type: 'GLASS_PANE', glass_type: 'LOW_IRON', thickness_mm: 6, tint: 'ULTRA_CLEAR' },
      ],
    },
  ];
  const cuttingOptimizationRuns: Array<JsonObject & { id: string; tenant_id: string; name: string; glass_spec: string }> = [
    {
      id: 'cor-1',
      tenant_id: TENANT_ID,
      name: 'Al Noor Tower Batch #04 — 8mm Low-E',
      description: 'Jumbo 6000x3210 stock nesting run',
      engine_code: 'MAXRECTS_GUILLOTINE',
      algorithm_version: '2.1.0',
      sheet_width_mm: 6000,
      sheet_height_mm: 3210,
      sheet_thickness_mm: 8,
      glass_spec: '8 mm Clear Low-E Tempered',
      pattern_count: 2,
      total_sheets_used: 2,
      total_waste_qty: 3.42,
      waste_percent: 8.9,
      optimization_score: 91.1,
      remnants_used_count: 0,
      remnants_created_count: 2,
      status: 'COMPLETED',
      generated_at: NOW,
      completed_at: NOW,
      notes: 'Seeded optimization run',
      sheets: [],
      unplaced_parts: [],
      created_remnant_ids: [],
      version: 1,
      created_at: NOW,
      updated_at: NOW,
    },
  ];

  return {
    users,
    tenantFeatures,
    subscriptions,
    crossCompanyGrants,
    revokedPermissionsByUser,
    auditLogs,
    customers,
    projects,
    products,
    workCenters,
    orders,
    jobCards,
    rawMaterials,
    stockAvailability,
    stockAdjustments,
    glassRemnants,
    glassRemnantEvents,
    stockMovements,
    stockAdjustmentRequests,
    crmContacts,
    crmFollowUps,
    crmCommunications,
    salesEnquiries,
    salesOrderAmendments,
    procurementRequisitions,
    procurementQuotations,
    procurementGrns,
    procurementInspections,
    procurementInvoices,
    glassConfigurations,
    cuttingOptimizationRuns,
    suppliers,
    purchaseOrders,
    payments,
    journals,
    notifications,
    companies,
    glass3dCategories,
    glass3dModels,
    scanEvents,
    shiftHandovers,
    downtimeLogs,
    cuttingPatterns,
    qcInspections,
    reworkItems,
    packingBatches,
    surveys,
    estimations,
    quotations,
    salesOrders,
    leads,
    enquiries,
    dispatchNotes,
    invoices,
  };
}

function getHeader(headers: Record<string, string | undefined> | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const target = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v;
  }
  return undefined;
}

function resolveFeatureForPath(pathname: string): string | null {
  if (pathname.startsWith('/api/glass3d')) return 'GLASS_3D_STUDIO';
  if (pathname.startsWith('/api/v1/finance')) return 'FINANCE';
  if (pathname.startsWith('/api/v1/procurement')) return 'PROCUREMENT';
  if (pathname.startsWith('/api/v1/crm') || pathname.startsWith('/api/v1/customers')) return 'CRM';
  if (pathname.startsWith('/api/v1/sales') || pathname.startsWith('/api/v1/quotations')) return 'SALES';
  if (pathname.startsWith('/api/v1/surveys')) return 'SITE_SURVEY';
  if (pathname.startsWith('/api/v1/estimations') || pathname.startsWith('/api/v1/glass-configurations')) return 'ESTIMATION';
  if (pathname.startsWith('/api/v1/projects')) return 'PROJECTS';
  if (pathname.startsWith('/api/v1/qc')) return 'QUALITY';
  if (pathname.startsWith('/api/v1/packing')) return 'PACKING';
  if (pathname.startsWith('/api/v1/raw-materials') || pathname.startsWith('/api/v1/inventory') || pathname.startsWith('/api/v1/dispatch')) return 'INVENTORY';
  if (
    pathname.startsWith('/api/v1/orders') ||
    pathname.startsWith('/api/v1/job-cards') ||
    pathname.startsWith('/api/v1/scans') ||
    pathname.startsWith('/api/v1/work-centers') ||
    pathname.startsWith('/api/v1/shift-handovers') ||
    pathname.startsWith('/api/v1/planning') ||
    pathname.startsWith('/api/v1/cutting-optimizations')
  ) {
    return 'PRODUCTION';
  }
  if (pathname.startsWith('/api/v1/reports')) return 'REPORTS';
  if (pathname.startsWith('/api/v1/company')) return 'ORGANIZATION';
  return null;
}

function isStationAllowedForUser(role: string, username: string, stationCode?: string): boolean {
  if (hasModulePermission(role, 'production:execute', username)) return true;
  if (!stationCode) {
    return (
      hasModulePermission(role, 'production:cutting', username) ||
      hasModulePermission(role, 'production:grinding', username) ||
      hasModulePermission(role, 'production:tempering', username) ||
      hasModulePermission(role, 'production:assembly', username)
    );
  }
  const upper = stationCode.toUpperCase();
  if (upper.includes('CUT')) return hasModulePermission(role, 'production:cutting', username);
  if (upper.includes('EDG') || upper.includes('GRD')) return hasModulePermission(role, 'production:grinding', username);
  if (upper.includes('TMP')) return hasModulePermission(role, 'production:tempering', username);
  if (upper.includes('IGU') || upper.includes('ASM')) return hasModulePermission(role, 'production:assembly', username);
  return false;
}

export function createMockApiHandler() {
  const state = createInitialState();

  function recordAudit(
    user: MockUser | null,
    tenantId: string | null,
    method: string,
    path: string,
    outcome: 'ALLOWED' | 'DENIED',
    code: string,
    reason: string
  ): void {
    state.auditLogs.unshift({
      id: `aud-${Date.now()}-${state.auditLogs.length + 1}`,
      timestamp: new Date().toISOString(),
      actor_user_id: user?.id ?? null,
      actor_role: user?.role ?? null,
      tenant_id: tenantId,
      method,
      path,
      outcome,
      code,
      reason,
    });
  }

  function makeJson(body: unknown, status = 200): ApiResponseResult {
    return {
      status,
      body,
      headers: {
        'Content-Type': 'application/json',
        'x-feature-config-version': '1',
      },
    };
  }

  function deny(
    user: MockUser | null,
    tenantId: string | null,
    method: string,
    pathname: string,
    status: number,
    code: string,
    message: string
  ): ApiResponseResult {
    recordAudit(user, tenantId, method, pathname, 'DENIED', code, message);
    return makeJson({ error: code, code, message }, status);
  }

  function resolveAuthenticatedUser(headers?: Record<string, string | undefined>): MockUser | null {
    const auth = getHeader(headers, 'authorization') ?? '';
    const match = auth.match(/^Bearer\s+mock-token-([a-zA-Z0-9_-]+)$/);
    if (!match) return null;
    const found = state.users.find((u) => u.username === match[1] && u.active);
    return found ?? null;
  }

  function userHasModulePerm(user: MockUser, perm: ModulePermission): boolean {
    const revoked = state.revokedPermissionsByUser[user.id] ?? [];
    if (revoked.includes(perm.toUpperCase()) || revoked.includes(perm.toLowerCase())) {
      return false;
    }
    return hasModulePermission(user.role, perm, user.username);
  }

  function userHasGranularPerm(user: MockUser, perm: GranularPermission): boolean {
    const revoked = state.revokedPermissionsByUser[user.id] ?? [];
    if (revoked.includes(perm.toUpperCase()) || revoked.includes(perm.toLowerCase())) {
      return false;
    }
    return hasGranularPermission(user.role, perm, user.username);
  }

  function hasActiveCrossCompanyGrant(adminUserId: string, targetTenantId: string): boolean {
    const nowMs = Date.now();
    return state.crossCompanyGrants.some(
      (g) =>
        g.admin_user_id === adminUserId &&
        g.target_tenant_id === targetTenantId &&
        Date.parse(g.expires_at) > nowMs
    );
  }

  function checkMakerChecker(
    user: MockUser,
    tenantId: string,
    method: string,
    pathname: string,
    operation: SegregationOperation,
    initiatorUserId: string
  ): ApiResponseResult | null {
    const decision = evaluateMakerChecker({
      operation,
      actorUserId: user.id,
      actorRole: user.role,
      initiatorUserId,
    });
    if (!decision.allowed) {
      const code = decision.reason?.toLowerCase().includes('segregation of duties') ? 'SOD_VIOLATION' : 'FORBIDDEN';
      return deny(user, tenantId, method, pathname, 403, code, decision.reason ?? 'Approval denied');
    }
    return null;
  }

  async function handleRequest(input: ApiRequestInput): Promise<ApiResponseResult> {
    const url = new URL(input.url, 'http://localhost:3000');
    const pathname = url.pathname;
    const method = input.method.toUpperCase();
    const body = input.body ?? {};

    // PUBLIC HEALTH & AUTH ENDPOINTS
    if (pathname === '/api/v1/health' && method === 'GET') {
      return makeJson({ status: 'UP', service: 'yasrah-api' });
    }

    if (pathname === '/api/v1/auth/login' && method === 'POST') {
      const username = String(body.username ?? '').trim().toLowerCase();
      if (!username) {
        return makeJson({ error: 'BAD_REQUEST', message: 'Username is required' }, 400);
      }
      const matched = state.users.find((u) => u.username === username && u.active);
      if (!matched) {
        return makeJson({ error: 'INVALID_CREDENTIALS', message: 'Invalid username or inactive user' }, 401);
      }
      return makeJson({
        access_token: `mock-token-${matched.username}`,
        refresh_token: `mock-refresh-${matched.username}`,
        token_type: 'bearer',
        expires_in: 86400,
        user: matched,
      });
    }

    if (pathname === '/api/v1/auth/logout' && method === 'POST') {
      return makeJson({ message: 'Logged out' });
    }

    // AUTHENTICATION REQUIRED FOR ALL REMAINING /api/* ENDPOINTS
    const currentUser = resolveAuthenticatedUser(input.headers);
    if (!currentUser) {
      return deny(null, null, method, pathname, 401, 'UNAUTHORIZED', 'Valid Bearer authentication token is required');
    }

    const effectiveRole = resolveUserEffectiveRole(currentUser.role, currentUser.username) ?? currentUser.role.toUpperCase();
    const isPlatform = isPlatformRoleName(effectiveRole);

    if (pathname === '/api/v1/auth/me' && method === 'GET') {
      return makeJson(currentUser);
    }

    if (pathname === '/api/v1/auth/refresh' && method === 'POST') {
      return makeJson({
        access_token: `mock-token-${currentUser.username}`,
        refresh_token: `mock-refresh-${currentUser.username}`,
        token_type: 'bearer',
        expires_in: 86400,
        user: currentUser,
      });
    }

    // TENANT CONTEXT & BOUNDARY ENFORCEMENT
    const requestedTenantHeader = getHeader(input.headers, 'x-tenant-id');
    let activeTenantId = currentUser.tenant_id;

    if (!isPlatform && requestedTenantHeader && requestedTenantHeader !== currentUser.tenant_id) {
      return deny(
        currentUser,
        currentUser.tenant_id,
        method,
        pathname,
        403,
        'CROSS_TENANT_DENIED',
        `Tenant ${currentUser.tenant_id} user cannot access tenant ${requestedTenantHeader}`
      );
    }

    if (isPlatform && requestedTenantHeader) {
      activeTenantId = requestedTenantHeader;
    }

    // PLATFORM ENDPOINTS (/api/v1/platform/*)
    if (pathname.startsWith('/api/v1/platform/')) {
      if (!isPlatform) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'PLATFORM_ROLE_REQUIRED', 'Platform role required');
      }

      if (pathname === '/api/v1/platform/dashboard' && method === 'GET') {
        return makeJson({
          total_companies: state.companies.length,
          active_companies: state.companies.filter((c) => c.status === 'ACTIVE').length,
          suspended_companies: state.companies.filter((c) => c.status === 'SUSPENDED').length,
          deactivated_companies: 0,
          demo_companies: 1,
          total_users: state.users.length,
          registered_features: FEATURE_KEYS.length,
          recent_audit_count: state.auditLogs.length + state.scanEvents.length,
        });
      }

      if (pathname === '/api/v1/platform/companies' && method === 'GET') {
        if (!userHasGranularPerm(currentUser, 'platform.tenants.manage') && !userHasGranularPerm(currentUser, 'platform.billing.manage') && !userHasGranularPerm(currentUser, 'platform.support.access')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Not permitted to list tenants');
        }
        return makeJson(state.companies);
      }

      if (pathname === '/api/v1/platform/companies' && method === 'POST') {
        if (!userHasGranularPerm(currentUser, 'platform.tenants.manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Only Platform Super Admin / Admin can onboard companies');
        }
        const id = `tenant-${Date.now()}`;
        const company = {
          id,
          slug: String(body.slug ?? `tenant-${state.companies.length + 1}`),
          name: String(body.name ?? 'New Glass Tenant'),
          status: 'ACTIVE',
          subscription_tier: String(body.subscription_tier ?? 'STANDARD'),
          is_demo: false,
          config_version: 1,
          contact_email: String(body.contact_email ?? 'admin@example.com'),
          custom_domain: null,
          deployment_url: null,
          active_users: 0,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        state.companies.push(company);
        state.tenantFeatures[id] = createDefaultFeatureMap();
        state.subscriptions[id] = { tenant_id: id, tier: company.subscription_tier, status: 'ACTIVE', max_users: 25 };
        return makeJson(company, 201);
      }

      if (pathname === '/api/v1/platform/features' && method === 'PUT') {
        if (!userHasGranularPerm(currentUser, 'platform.features.manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Feature management requires Platform Super Admin / Admin');
        }
        const targetTenant = String(body.tenant_id ?? TENANT_ID);
        const featureKey = String(body.feature_key ?? '');
        const enabled = Boolean(body.enabled);
        if (!state.tenantFeatures[targetTenant]) {
          state.tenantFeatures[targetTenant] = createDefaultFeatureMap();
        }
        state.tenantFeatures[targetTenant][featureKey] = enabled;
        recordAudit(currentUser, targetTenant, method, pathname, 'ALLOWED', 'FEATURE_UPDATED', `${featureKey}=${enabled}`);
        return makeJson({ tenant_id: targetTenant, feature_key: featureKey, enabled });
      }

      if (pathname === '/api/v1/platform/subscriptions' && method === 'PUT') {
        if (!userHasGranularPerm(currentUser, 'platform.subscriptions.manage') && !userHasGranularPerm(currentUser, 'platform.tenants.manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Billing/Subscription update denied');
        }
        const targetTenant = String(body.tenant_id ?? TENANT_ID);
        const currentSub = state.subscriptions[targetTenant] ?? { tenant_id: targetTenant, tier: 'STANDARD', status: 'ACTIVE', max_users: 25 };
        const nextStatus = (body.status as TenantSubscription['status'] | undefined) ?? currentSub.status;
        const nextMaxUsers = typeof body.max_users === 'number' ? body.max_users : currentSub.max_users;
        state.subscriptions[targetTenant] = { ...currentSub, status: nextStatus, max_users: nextMaxUsers };
        return makeJson(state.subscriptions[targetTenant]);
      }

      if (pathname === '/api/v1/platform/billing' && method === 'GET') {
        if (!userHasGranularPerm(currentUser, 'platform.billing.manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Platform billing access denied');
        }
        return makeJson({ subscriptions: Object.values(state.subscriptions) });
      }

      if (pathname === '/api/v1/platform/cross-company-grants' && method === 'POST') {
        if (!userHasGranularPerm(currentUser, 'platform.support.access') && !userHasGranularPerm(currentUser, 'platform.tenants.manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Cross-company grant creation denied');
        }
        const grant: CrossCompanyGrant = {
          admin_user_id: String(body.admin_user_id ?? currentUser.id),
          target_tenant_id: String(body.target_tenant_id ?? TENANT_ID),
          ticket_ref: String(body.ticket_ref ?? 'SUP-TICKET-001'),
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
        };
        state.crossCompanyGrants.push(grant);
        recordAudit(currentUser, grant.target_tenant_id, method, pathname, 'ALLOWED', 'CROSS_COMPANY_GRANT', grant.ticket_ref);
        return makeJson(grant, 201);
      }

      if (pathname === '/api/v1/platform/users' && method === 'GET') {
        if (!userHasGranularPerm(currentUser, 'platform.tenants.manage') && !userHasGranularPerm(currentUser, 'platform.support.access')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Platform user directory access denied');
        }
        const items = state.users.map((p) => ({
          id: p.id,
          username: p.username,
          full_name: p.full_name,
          email: p.email,
          tenant_id: p.tenant_id,
          company_name: state.companies.find((c) => c.id === p.tenant_id)?.name ?? 'Yasrah Glass Manufacturing LLC',
          department: p.department,
          branch: p.branch_id ?? 'Main Plant',
          primary_role: p.role,
          assigned_roles: [p.role],
          account_status: p.active ? 'ACTIVE' : 'INACTIVE',
          active: p.active,
          mfa_enabled: false,
          last_login_at: NOW,
          created_at: p.created_at,
        }));
        return makeJson({ items, total: items.length, page: 0, size: 50 });
      }

      if (pathname === '/api/v1/platform/features/registry' && method === 'GET') {
        return makeJson(
          FEATURE_KEYS.map((key, idx) => ({
            feature_key: key,
            name: key.replace(/[._]/g, ' '),
            description: `${key} module capability`,
            is_module: !key.includes('.'),
            parent_module: key.includes('.') ? key.split('.')[0] : null,
            globally_enabled: true,
            dependencies: [],
            display_order: idx + 1,
          }))
        );
      }

      const globalFeatureMatch = pathname.match(/^\/api\/v1\/platform\/features\/([^/]+)$/);
      if (globalFeatureMatch && method === 'PUT') {
        if (!userHasGranularPerm(currentUser, 'platform.features.manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Feature management requires Platform Super Admin / Admin');
        }
        const featureKey = decodeURIComponent(globalFeatureMatch[1]);
        const enabled = Boolean(body.enabled);
        Object.keys(state.tenantFeatures).forEach((tid) => {
          state.tenantFeatures[tid][featureKey] = enabled;
        });
        recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'GLOBAL_FEATURE_UPDATED', `${featureKey}=${enabled}`);
        return makeJson({ [featureKey]: enabled });
      }

      const companyStatusMatch = pathname.match(/^\/api\/v1\/platform\/companies\/([^/]+)\/status$/);
      if (companyStatusMatch && method === 'PATCH') {
        const company = state.companies.find((c) => c.id === companyStatusMatch[1]);
        if (!company) return makeJson({ detail: 'Company not found' }, 404);
        if (typeof body.status === 'string' && body.status.trim()) company.status = body.status.trim().toUpperCase();
        if (typeof body.custom_domain === 'string') company.custom_domain = body.custom_domain.trim() || null;
        if (typeof body.deployment_url === 'string') company.deployment_url = body.deployment_url.trim() || null;
        company.config_version = (company.config_version ?? 1) + 1;
        company.updated_at = new Date().toISOString();
        return makeJson(company);
      }

      const companyHealthMatch = pathname.match(/^\/api\/v1\/platform\/companies\/([^/]+)\/health$/);
      if (companyHealthMatch && method === 'GET') {
        const company = state.companies.find((c) => c.id === companyHealthMatch[1]);
        if (!company) return makeJson({ detail: 'Company not found' }, 404);
        const features = state.tenantFeatures[company.id] ?? createDefaultFeatureMap();
        return makeJson({
          company_id: company.id,
          company_name: company.name,
          status: company.status,
          config_version: company.config_version ?? 1,
          active_users: state.users.filter((u) => u.tenant_id === company.id && u.active).length,
          enabled_feature_count: Object.values(features).filter(Boolean).length,
          healthy: company.status === 'ACTIVE' || company.status === 'TRIAL',
          checked_at: new Date().toISOString(),
        });
      }

      if (pathname === '/api/v1/platform/cross-company-access' && method === 'GET') {
        return makeJson(
          state.crossCompanyGrants.map((g, i) => ({
            id: `grant-${i + 1}`,
            admin_user_id: g.admin_user_id,
            admin_username: currentUser.username,
            target_tenant_id: g.target_tenant_id,
            reason: g.ticket_ref,
            granted_at: NOW,
            expires_at: g.expires_at,
          }))
        );
      }

      if (pathname === '/api/v1/platform/cross-company-access' && method === 'POST') {
        const grant: CrossCompanyGrant = {
          admin_user_id: currentUser.id,
          target_tenant_id: String(body.target_tenant_id ?? TENANT_ID),
          ticket_ref: String(body.reason ?? 'Support access'),
          expires_at: new Date(Date.now() + Number(body.duration_minutes ?? 30) * 60_000).toISOString(),
        };
        state.crossCompanyGrants.push(grant);
        return makeJson({
          id: `grant-${state.crossCompanyGrants.length}`,
          admin_user_id: grant.admin_user_id,
          admin_username: currentUser.username,
          target_tenant_id: grant.target_tenant_id,
          reason: grant.ticket_ref,
          granted_at: new Date().toISOString(),
          expires_at: grant.expires_at,
        }, 201);
      }

      const revokeGrantMatch = pathname.match(/^\/api\/v1\/platform\/cross-company-access\/([^/]+)$/);
      if (revokeGrantMatch && method === 'DELETE') {
        const idx = Number(revokeGrantMatch[1].replace('grant-', '')) - 1;
        if (idx >= 0 && idx < state.crossCompanyGrants.length) {
          state.crossCompanyGrants.splice(idx, 1);
        }
        return makeJson({ revoked: true });
      }

      if (pathname === '/api/v1/platform/audit-logs' && method === 'GET') {
        if (!userHasGranularPerm(currentUser, 'platform.audit.view')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Platform audit log access denied');
        }
        return makeJson(state.auditLogs);
      }

      if (pathname === '/api/v1/platform/audit-logs/export' && method === 'GET') {
        if (!userHasGranularPerm(currentUser, 'platform.audit.view')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Platform audit log access denied');
        }
        const header = 'timestamp,actor,event_type,outcome,tenant_id,reason';
        const rows = state.auditLogs.map((l) =>
          `"${l.timestamp}","${l.actor_user_id ?? ''}","${l.code}","${l.outcome}","${l.tenant_id ?? ''}","${String(l.reason ?? '').replace(/"/g, '""')}"`
        );
        return {
          status: 200,
          headers: { 'Content-Type': 'text/csv; charset=utf-8' },
          body: [header, ...rows].join('\n'),
        };
      }

      if ((pathname === '/api/v1/platform/system-health' || pathname === '/api/v1/platform/health') && method === 'GET') {
        if (!userHasGranularPerm(currentUser, 'platform.monitoring.view')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'System monitoring access denied');
        }
        return makeJson({
          status: 'UP',
          checked_at: new Date().toISOString(),
          database: { status: 'UP', latency_ms: 2, active_connections: 1, max_connections: 20 },
          redis: { status: 'NOT_CONFIGURED', connected: false },
          jvm: { heap_used_mb: 128, heap_max_mb: 512, heap_usage_pct: 25, active_threads: 18, available_processors: 4 },
        });
      }

      return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Unknown or unauthorized platform endpoint');
    }

    // AUTHZ & FEATURES METADATA ENDPOINTS (allowed for authenticated users)
    if (pathname === '/api/v1/features/effective' && method === 'GET') {
      const featureMap = state.tenantFeatures[activeTenantId] ?? createDefaultFeatureMap();
      const details = FEATURE_KEYS.map((key) => ({
        feature_key: key,
        name: key.replace(/[._]/g, ' '),
        description: `${key} capability`,
        parent_module: key.split('.')[0],
        parent_feature_key: null,
        category: 'CORE',
        is_module: !key.includes('.'),
        globally_enabled: true,
        tenant_enabled: featureMap[key] !== false,
        effective_enabled: featureMap[key] !== false,
        availability_status: featureMap[key] !== false ? 'ACTIVE' : 'DISABLED',
        dependencies: [],
        ui_navigation: [],
        config: {},
        effective_from: null,
        effective_until: null,
      }));
      return makeJson({
        tenant_id: activeTenantId,
        config_version: 1,
        is_demo: activeTenantId === TENANT_ID,
        features: featureMap,
        details,
        company_capabilities: { multi_plant: true, glass3d: featureMap.GLASS_3D_STUDIO !== false },
      });
    }

    if (pathname === '/api/v1/features/enabled' && method === 'GET') {
      return makeJson(state.tenantFeatures[activeTenantId] ?? createDefaultFeatureMap());
    }

    if (pathname === '/api/v1/authz/permissions' && method === 'GET') {
      const requestedUserId = url.searchParams.get('userId');
      if (requestedUserId && requestedUserId !== currentUser.id && !userHasGranularPerm(currentUser, 'users.roles.manage') && !isPlatform) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Cannot query another user permissions');
      }
      const target = (requestedUserId ? state.users.find((u) => u.id === requestedUserId && u.tenant_id === activeTenantId) : null) ?? currentUser;
      const revoked = new Set(state.revokedPermissionsByUser[target.id] ?? []);
      const activePerms = target.permissions.filter((p) => !revoked.has(p.toUpperCase()));
      return makeJson({
        userId: target.id,
        role: target.role,
        isPlatformRole: isPlatformRoleName(target.role),
        permissions: activePerms,
        moduleMatrix: {},
      });
    }

    if (pathname === '/api/v1/authz/catalog' && method === 'GET') {
      return makeJson({
        modules: FEATURE_KEYS.filter((k) => !k.includes('.')).map((k) => ({ key: k, name: k, featureKey: k })),
        actions: ['VIEW', 'CREATE', 'UPDATE', 'DELETE', 'APPROVE', 'EXPORT'],
        dataScopes: ['OWN', 'ASSIGNED', 'DEPARTMENT', 'BRANCH', 'COMPANY'],
      });
    }

    if (pathname === '/api/v1/subscriptions/current' && method === 'GET') {
      const sub = state.subscriptions[activeTenantId] ?? { tenant_id: activeTenantId, tier: 'STANDARD', status: 'ACTIVE', max_users: 25 };
      return makeJson({
        ...sub,
        active_users: state.users.filter((u) => u.tenant_id === activeTenantId && u.active).length,
      });
    }

    // PLATFORM USERS ACCESSING TENANT BUSINESS ENDPOINTS MUST HAVE EXPLICIT CROSS-COMPANY GRANT
    if (isPlatform) {
      if (!hasActiveCrossCompanyGrant(currentUser.id, activeTenantId)) {
        return deny(
          currentUser,
          activeTenantId,
          method,
          pathname,
          403,
          'CROSS_COMPANY_ACCESS_REQUIRED',
          'Platform roles require an active approved cross-company grant to access tenant business data'
        );
      }
      // Platform Auditor is strictly read-only even with a grant
      if (effectiveRole === 'PLATFORM_AUDITOR' && method !== 'GET') {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Platform Auditor has read-only access');
      }
    }

    // SUBSCRIPTION STATUS CHECK FOR TENANT BUSINESS ENDPOINTS
    const tenantSub = state.subscriptions[activeTenantId];
    if (tenantSub && tenantSub.status !== 'ACTIVE' && tenantSub.status !== 'TRIAL') {
      return deny(
        currentUser,
        activeTenantId,
        method,
        pathname,
        403,
        'SUBSCRIPTION_INACTIVE',
        `Tenant subscription is ${tenantSub.status}; renew subscription to access ERP modules`
      );
    }

    // FEATURE ENTITLEMENT CHECK FOR TENANT BUSINESS ENDPOINTS
    const requiredFeature = resolveFeatureForPath(pathname);
    if (requiredFeature) {
      const featureMap = state.tenantFeatures[activeTenantId] ?? createDefaultFeatureMap();
      if (featureMap[requiredFeature] === false) {
        return deny(
          currentUser,
          activeTenantId,
          method,
          pathname,
          403,
          'FEATURE_DISABLED',
          `Feature module ${requiredFeature} is disabled for tenant ${activeTenantId}`
        );
      }
    }

    // NOTIFICATIONS (tenant-scoped for any authenticated tenant user)
    if (pathname === '/api/v1/notifications' && method === 'GET') {
      const list = state.notifications.filter((n) => n.tenant_id === activeTenantId);
      return makeJson({ items: list, total: list.length, unread_count: list.filter((n) => !n.is_read).length });
    }

    const notifReadMatch = pathname.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);
    if (notifReadMatch && method === 'POST') {
      const n = state.notifications.find((item) => item.id === notifReadMatch[1] && item.tenant_id === activeTenantId);
      if (n) n.is_read = true;
      return makeJson(n ?? {});
    }

    // DASHBOARD & REPORTS
    if (pathname === '/api/v1/dashboard' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'dashboard:view')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Dashboard access denied');
      }
      const tenantOrders = state.orders.filter((o) => o.tenant_id === activeTenantId);
      const scopedOrders = effectiveRole === 'CUSTOMER' && currentUser.customer_id
        ? tenantOrders.filter((o) => o.customer_id === currentUser.customer_id)
        : tenantOrders;
      return makeJson({
        total_orders: scopedOrders.length,
        in_production: scopedOrders.filter((o) => o.status === 'IN_PRODUCTION').length,
        completed: scopedOrders.filter((o) => o.status === 'COMPLETED').length,
        overdue: 0,
        open_job_cards: state.jobCards.filter((j) => j.tenant_id === activeTenantId && j.status !== 'COMPLETED').length,
        pending_approvals: 2,
        unread_notifications: state.notifications.filter((n) => n.tenant_id === activeTenantId && !n.is_read).length,
        recent_records: scopedOrders,
        active_workflows: [],
      });
    }

    if (pathname === '/api/v1/reports/production-summary' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'reporting:view') && !userHasModulePerm(currentUser, 'dashboard:view')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Production summary denied');
      }
      const tenantOrders = state.orders.filter((o) => o.tenant_id === activeTenantId);
      const orderSummaries = tenantOrders.map((o) => {
        const jc = state.jobCards.find((j) => j.id === o.job_card_id);
        const totalSteps = jc?.routing_steps.length ?? 1;
        const doneSteps = jc?.routing_steps.filter((s) => s.status === 'COMPLETED').length ?? 0;
        const progress_pct = o.status === 'COMPLETED' ? 100 : Math.round((doneSteps / totalSteps) * 100);
        return {
          id: o.id,
          order_no: o.order_no,
          customer_name: o.customer_name,
          project_name: o.project_name,
          product_name: o.product_name,
          quantity: o.quantity,
          area_m2: o.area_m2,
          delivery_date: o.delivery_date,
          status: o.status,
          job_card_no: o.job_card_no,
          job_card_id: o.job_card_id,
          progress_pct,
        };
      });
      return makeJson({
        total_orders: tenantOrders.length,
        in_production: tenantOrders.filter((o) => o.status === 'IN_PRODUCTION').length,
        completed: tenantOrders.filter((o) => o.status === 'COMPLETED').length,
        overdue: 0,
        orders: orderSummaries,
      });
    }

    if (pathname === '/api/v1/reports/executive-analytics' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'reporting:view')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Executive analytics access denied');
      }
      const tenantOrders = state.orders.filter((o) => o.tenant_id === activeTenantId);
      return makeJson({
        kpis: { revenue_mtd: 485000, production_yield_pct: 97.4, on_time_delivery_pct: 94.2, active_orders: tenantOrders.length },
        monthly_revenue: [
          { month: 'Jan', revenue: 390000, cost: 265000 },
          { month: 'Feb', revenue: 425000, cost: 280000 },
          { month: 'Mar', revenue: 485000, cost: 310000 },
        ],
        stage_throughput: [
          { stage: 'CUTTING', completed: 165 },
          { stage: 'GRINDING', completed: 154 },
          { stage: 'TEMPERING', completed: 112 },
          { stage: 'ASSEMBLY', completed: 70 },
          { stage: 'QC', completed: 65 },
        ],
      });
    }

    // COMPANY USER & ROLE ADMINISTRATION
    if (pathname === '/api/v1/company/users') {
      if (!userHasModulePerm(currentUser, 'organization:manage') && !userHasGranularPerm(currentUser, 'users.roles.manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'User administration access denied');
      }
      if (method === 'GET') {
        return makeJson(state.users.filter((u) => u.tenant_id === activeTenantId));
      }
      if (method === 'POST') {
        if (!userHasGranularPerm(currentUser, 'users.roles.manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Not permitted to create users');
        }
        const activeCount = state.users.filter((u) => u.tenant_id === activeTenantId && u.active).length;
        const maxUsers = state.subscriptions[activeTenantId]?.max_users ?? 100;
        if (activeCount >= maxUsers) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'USER_QUOTA_EXCEEDED', `Subscription user limit (${maxUsers}) reached`);
        }
        const role = String(body.role ?? 'VIEWER').toUpperCase();
        if (isPlatformRoleName(role)) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'PRIVILEGE_ESCALATION_BLOCKED', 'Tenant admins cannot assign platform roles');
        }
        const username = String(body.username ?? `user${Date.now()}`).toLowerCase();
        const created = buildPersona(`u-${Date.now()}`, username, String(body.full_name ?? username), role, String(body.department ?? 'Operations'), { tenant_id: activeTenantId });
        state.users.push(created);
        return makeJson(created, 201);
      }
    }

    const revokePermMatch = pathname.match(/^\/api\/v1\/company\/users\/([^/]+)\/revoke-permission$/);
    if (revokePermMatch && method === 'POST') {
      if (!userHasGranularPerm(currentUser, 'users.roles.manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Only tenant administrators can revoke user permissions');
      }
      const targetUserId = revokePermMatch[1];
      const permissionToRevoke = String(body.permission ?? '').toUpperCase();
      if (!state.revokedPermissionsByUser[targetUserId]) {
        state.revokedPermissionsByUser[targetUserId] = [];
      }
      if (permissionToRevoke && !state.revokedPermissionsByUser[targetUserId].includes(permissionToRevoke)) {
        state.revokedPermissionsByUser[targetUserId].push(permissionToRevoke);
      }
      recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'PERMISSION_REVOKED', `${targetUserId}:${permissionToRevoke}`);
      return makeJson({ user_id: targetUserId, revoked: state.revokedPermissionsByUser[targetUserId] });
    }

    // CRM & CUSTOMERS
    if (pathname === '/api/v1/customers' || pathname === '/api/v1/crm/customers') {
      if (!userHasModulePerm(currentUser, 'crm:manage') && !userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'CRM/Customer access denied');
      }
      if (method === 'GET') {
        const list = state.customers.filter((c) => c.tenant_id === activeTenantId);
        if (effectiveRole === 'CUSTOMER' && currentUser.customer_id) {
          return makeJson(list.filter((c) => c.id === currentUser.customer_id));
        }
        return makeJson(list);
      }
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'crm:manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Customer creation denied');
        }
        const created = {
          id: `cust-${Date.now()}`,
          tenant_id: activeTenantId,
          name: String(body.name ?? 'New Customer'),
          code: String(body.code ?? `CUST-${state.customers.length + 1}`),
          email: String(body.email ?? ''),
          phone: String(body.phone ?? ''),
          city: String(body.city ?? 'Dubai'),
          credit_limit: Number(body.credit_limit ?? 100000),
          status: 'ACTIVE',
          created_at: NOW,
          version: 1,
        };
        state.customers.unshift(created);
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/crm/leads') {
      if (!userHasModulePerm(currentUser, 'crm:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'CRM leads access denied');
      }
      if (method === 'GET') {
        return makeJson(state.leads.filter((l) => l.tenant_id === activeTenantId));
      }
      if (method === 'POST') {
        const created = {
          id: `lead-${Date.now()}`,
          tenant_id: activeTenantId,
          leadNo: `LD-${String(state.leads.length + 1).padStart(4, '0')}`,
          companyName: String(body.companyName ?? body.company_name ?? 'Prospect Co'),
          company_name: String(body.companyName ?? body.company_name ?? 'Prospect Co'),
          contactName: String(body.contactName ?? body.contact_name ?? 'Contact'),
          contact_name: String(body.contactName ?? body.contact_name ?? 'Contact'),
          email: String(body.email ?? ''),
          phone: String(body.phone ?? ''),
          source: String(body.source ?? 'DIRECT'),
          classification: String(body.classification ?? 'COMMERCIAL'),
          estimatedValue: Number(body.estimatedValue ?? body.estimated_value ?? 0),
          estimated_value: Number(body.estimatedValue ?? body.estimated_value ?? 0),
          status: 'NEW',
          convertedCustomerId: null,
          created_at: new Date().toISOString(),
        };
        state.leads.unshift(created);
        return makeJson(created, 201);
      }
    }

    const crmCustSingleMatch = pathname.match(/^\/api\/v1\/(?:crm\/)?customers\/([^/]+)$/);
    if (crmCustSingleMatch) {
      if (!userHasModulePerm(currentUser, 'crm:manage') && !userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'CRM/Customer access denied');
      }
      const customer = state.customers.find((c) => c.id === crmCustSingleMatch[1] && c.tenant_id === activeTenantId);
      if (!customer) return makeJson({ error: 'NOT_FOUND', message: 'Customer not found' }, 404);
      if (method === 'GET') {
        return makeJson(customer);
      }
      if (method === 'DELETE') {
        if (!userHasModulePerm(currentUser, 'crm:manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Customer deletion denied');
        }
        const idx = state.customers.findIndex((c) => c.id === customer.id);
        if (idx >= 0) state.customers.splice(idx, 1);
        return { status: 204, body: {}, headers: { 'Content-Type': 'application/json' } };
      }
    }

    const convertLeadMatch = pathname.match(/^\/api\/v1\/crm\/leads\/([^/]+)\/convert$/);
    if (convertLeadMatch && method === 'POST') {
      if (!userHasModulePerm(currentUser, 'crm:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Lead conversion denied');
      }
      const lead = state.leads.find((l) => l.id === convertLeadMatch[1] && l.tenant_id === activeTenantId);
      if (!lead) return makeJson({ error: 'NOT_FOUND', message: 'Lead not found' }, 404);
      if (String(lead.status).toUpperCase() === 'LOST') {
        return makeJson({ error: 'CONFLICT', message: 'Cannot convert a LOST lead' }, 409);
      }
      if (lead.convertedCustomerId) {
        const existing = state.customers.find((c) => c.id === lead.convertedCustomerId);
        return makeJson(existing || lead);
      }
      const customer = {
        id: `cust-${Date.now()}`,
        tenant_id: activeTenantId,
        name: String(lead.companyName ?? lead.company_name ?? 'Converted Customer'),
        code: `CUST-${String(state.customers.length + 1).padStart(3, '0')}`,
        email: String(lead.email ?? ''),
        phone: String(lead.phone ?? ''),
        city: 'Dubai',
        classification: String(lead.classification ?? 'COMMERCIAL'),
        credit_limit: 250000,
        paymentTermsDays: 30,
        status: 'ACTIVE',
        created_at: new Date().toISOString(),
        version: 1,
      };
      state.customers.unshift(customer);
      lead.convertedCustomerId = customer.id;
      lead.status = 'WON';
      recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'LEAD_CONVERTED', customer.id);
      return makeJson(customer, 201);
    }

    const crmCustHistMatch = pathname.match(/^\/api\/v1\/crm\/customers\/([^/]+)\/history$/);
    if (crmCustHistMatch && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'crm:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Customer history denied');
      }
      const customer = state.customers.find((c) => c.id === crmCustHistMatch[1] && c.tenant_id === activeTenantId);
      if (!customer) return makeJson({ error: 'NOT_FOUND', message: 'Customer not found' }, 404);
      return makeJson({
        customer,
        contacts: state.crmContacts.filter((ct) => ct.customerId === customer.id && ct.tenant_id === activeTenantId),
        enquiries: state.enquiries.filter((e) => e.customerId === customer.id && e.tenant_id === activeTenantId),
        communications: state.crmCommunications.filter((cm) => cm.customerId === customer.id && cm.tenant_id === activeTenantId),
      });
    }

    const crmCustContactMatch = pathname.match(/^\/api\/v1\/crm\/customers\/([^/]+)\/contacts$/);
    if (crmCustContactMatch && method === 'POST') {
      if (!userHasModulePerm(currentUser, 'crm:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Contact creation denied');
      }
      const created = {
        id: `ct-${Date.now()}`,
        tenant_id: activeTenantId,
        customerId: crmCustContactMatch[1],
        fullName: String(body.fullName ?? 'Contact'),
        designation: String(body.designation ?? ''),
        email: String(body.email ?? ''),
        phone: String(body.phone ?? ''),
        primary: Boolean(body.primary),
      };
      state.crmContacts.unshift(created);
      return makeJson(created, 201);
    }

    if (pathname === '/api/v1/crm/enquiries') {
      if (!userHasModulePerm(currentUser, 'crm:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'CRM enquiries denied');
      }
      if (method === 'GET') return makeJson(state.enquiries.filter((e) => e.tenant_id === activeTenantId));
      if (method === 'POST') {
        const created = {
          id: `enq-${Date.now()}`,
          tenant_id: activeTenantId,
          enquiryNo: `ENQ-${String(state.enquiries.length + 1).padStart(4, '0')}`,
          customerId: body.customerId ?? null,
          subject: String(body.subject ?? 'Glass enquiry'),
          description: String(body.description ?? ''),
          priority: String(body.priority ?? 'NORMAL'),
          status: 'OPEN',
          createdAt: new Date().toISOString(),
        };
        state.enquiries.unshift(created);
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/crm/follow-ups') {
      if (!userHasModulePerm(currentUser, 'crm:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'CRM follow-ups denied');
      }
      if (method === 'GET') return makeJson(state.crmFollowUps.filter((f) => f.tenant_id === activeTenantId));
      if (method === 'POST') {
        const created = {
          id: `fu-${Date.now()}`,
          tenant_id: activeTenantId,
          customerId: body.customerId ?? null,
          followUpType: String(body.followUpType ?? 'CALL'),
          scheduledAt: String(body.scheduledAt ?? new Date().toISOString()),
          notes: String(body.notes ?? ''),
          status: 'PENDING',
        };
        state.crmFollowUps.unshift(created);
        return makeJson(created, 201);
      }
    }

    const followUpCompleteMatch = pathname.match(/^\/api\/v1\/crm\/follow-ups\/([^/]+)\/complete$/);
    if (followUpCompleteMatch && method === 'PATCH') {
      const fu = state.crmFollowUps.find((f) => f.id === followUpCompleteMatch[1] && f.tenant_id === activeTenantId);
      if (!fu) return makeJson({ error: 'NOT_FOUND', message: 'Follow-up not found' }, 404);
      fu.status = 'COMPLETED';
      fu.outcome = String(body.outcome ?? 'Completed');
      return makeJson(fu);
    }

    if (pathname === '/api/v1/crm/communications') {
      if (!userHasModulePerm(currentUser, 'crm:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'CRM communications denied');
      }
      if (method === 'GET') return makeJson(state.crmCommunications.filter((c) => c.tenant_id === activeTenantId));
      if (method === 'POST') {
        const created = {
          id: `comm-${Date.now()}`,
          tenant_id: activeTenantId,
          customerId: body.customerId ?? null,
          channel: String(body.channel ?? 'EMAIL'),
          direction: String(body.direction ?? 'OUTBOUND'),
          subject: String(body.subject ?? ''),
          summary: String(body.summary ?? ''),
          loggedAt: new Date().toISOString(),
        };
        state.crmCommunications.unshift(created);
        return makeJson(created, 201);
      }
    }

    // SALES & ESTIMATIONS (END-TO-END COMMERCIAL WORKFLOW + MAKER-CHECKER APPROVAL + PRODUCTION RELEASE)
    if (pathname === '/api/v1/sales/pipeline' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Sales pipeline access denied');
      }
      const tenantQuotes = state.quotations.filter((q) => q.tenant_id === activeTenantId);
      const tenantOrders = state.salesOrders.filter((so) => so.tenant_id === activeTenantId);
      const tenantEnqs = state.salesEnquiries.filter((e) => e.tenant_id === activeTenantId);
      const pipelineValue = tenantQuotes
        .filter((q) => ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'SENT'].includes(String(q.status)))
        .reduce((sum, q) => sum + Number(q.totalAmount || 0), 0);
      const wonValue = tenantOrders.reduce((sum, so) => sum + Number(so.totalAmount || 0), 0);
      return makeJson({
        enquiryCount: tenantEnqs.length,
        total_enquiries: tenantEnqs.length,
        total_quotations: tenantQuotes.length,
        salesOrderCount: tenantOrders.length,
        total_sales_orders: tenantOrders.length,
        pipelineValue,
        pipeline_value: pipelineValue,
        wonValue,
        conversion_rate: tenantQuotes.length > 0 ? Number(((tenantOrders.length / tenantQuotes.length) * 100).toFixed(1)) : 0,
      });
    }

    if (pathname === '/api/v1/sales/enquiries') {
      if (!userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Sales enquiries denied');
      }
      if (method === 'GET') return makeJson(state.salesEnquiries.filter((e) => e.tenant_id === activeTenantId));
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'sales:write')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Sales enquiry creation denied');
        }
        const created = {
          id: `senq-${Date.now()}`,
          tenant_id: activeTenantId,
          enquiryNo: `SE-${String(state.salesEnquiries.length + 1).padStart(4, '0')}`,
          customerId: String(body.customerId ?? ''),
          productRequirements: String(body.productRequirements ?? ''),
          notes: String(body.notes ?? ''),
          status: 'OPEN',
          createdAt: new Date().toISOString(),
        };
        state.salesEnquiries.unshift(created);
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/sales/quotations') {
      if (!userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Sales quotations denied');
      }
      if (method === 'GET') return makeJson(state.quotations.filter((q) => q.tenant_id === activeTenantId));
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'sales:write')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Quotation creation denied');
        }
        const rawItems = Array.isArray(body.items) ? (body.items as JsonObject[]) : [];
        const subtotal = rawItems.reduce((sum, it) => sum + Number(it.unitPrice ?? 0) * Math.max(1, Number(it.quantity ?? 1)), 0);
        const discountAmount = Math.max(0, Number(body.discountAmount ?? 0));
        const taxPercent = Number(body.taxPercent ?? 5);
        const net = Math.max(0, subtotal - discountAmount);
        const taxAmount = Number(((net * taxPercent) / 100).toFixed(2));
        const totalAmount = Number((net + taxAmount).toFixed(2));
        const created = {
          id: `qt-${Date.now()}`,
          tenant_id: activeTenantId,
          quotationNo: `QT-${String(state.quotations.length + 1).padStart(4, '0')}`,
          revisionNo: 1,
          customerId: String(body.customerId ?? ''),
          currencyCode: String(body.currencyCode ?? 'AED'),
          subtotal,
          discountAmount,
          taxPercent,
          taxAmount,
          totalAmount,
          items: rawItems,
          status: 'DRAFT',
          createdBy: currentUser.username,
          created_by_user_id: currentUser.id,
          approvedBy: null,
          customerPoNumber: null,
          createdAt: new Date().toISOString(),
        };
        state.quotations.unshift(created);
        return makeJson(created, 201);
      }
    }

    const qtActionMatch = pathname.match(/^\/api\/v1\/sales\/quotations\/([^/]+)\/(revise|submit|approve|send|accept|convert-to-order)$/);
    if (qtActionMatch && method === 'POST') {
      const [, qtId, action] = qtActionMatch;
      const qt = state.quotations.find((q) => q.id === qtId && q.tenant_id === activeTenantId);
      if (!qt) return makeJson({ error: 'NOT_FOUND', message: 'Quotation not found' }, 404);

      if (action === 'revise') {
        if (!userHasModulePerm(currentUser, 'sales:write')) return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Quotation revision denied');
        qt.revisionNo = Number(qt.revisionNo || 1) + 1;
        qt.status = 'DRAFT';
        qt.approvedBy = null;
        return makeJson(qt);
      }
      if (action === 'submit') {
        if (!userHasModulePerm(currentUser, 'sales:write')) return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Quotation submit denied');
        if (qt.status !== 'DRAFT') return makeJson({ error: 'CONFLICT', message: 'Only DRAFT quotations can be submitted' }, 409);
        qt.status = 'PENDING_APPROVAL';
        return makeJson(qt);
      }
      if (action === 'approve') {
        if (!userHasGranularPerm(currentUser, 'sales.order.approve')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Quotation approval requires Sales Manager / General Manager / Owner');
        }
        if (qt.status !== 'PENDING_APPROVAL') return makeJson({ error: 'CONFLICT', message: 'Quotation must be PENDING_APPROVAL' }, 409);
        const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'QUOTATION_APPROVAL', String(qt.created_by_user_id ?? ''));
        if (sodError) return sodError;
        qt.status = 'APPROVED';
        qt.approvedBy = currentUser.username;
        recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'QUOTATION_APPROVED', qtId);
        return makeJson(qt);
      }
      if (action === 'send') {
        if (!userHasModulePerm(currentUser, 'sales:write')) return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Quotation send denied');
        if (qt.status !== 'APPROVED') return makeJson({ error: 'CONFLICT', message: 'Quotation must be APPROVED before sending' }, 409);
        qt.status = 'SENT';
        return makeJson(qt);
      }
      if (action === 'accept') {
        if (!userHasModulePerm(currentUser, 'sales:write')) return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Quotation accept denied');
        if (qt.status !== 'SENT' && qt.status !== 'APPROVED') return makeJson({ error: 'CONFLICT', message: 'Quotation must be SENT before acceptance' }, 409);
        qt.status = 'ACCEPTED';
        qt.customerPoNumber = String(body.customerPoNumber ?? `PO-${Date.now().toString().slice(-5)}`);
        return makeJson(qt);
      }
      if (action === 'convert-to-order') {
        if (!userHasModulePerm(currentUser, 'sales:write')) return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Sales order conversion denied');
        if (qt.status !== 'ACCEPTED') return makeJson({ error: 'CONFLICT', message: 'Quotation must be ACCEPTED before converting to Sales Order' }, 409);
        const so = {
          id: `so-${Date.now()}`,
          tenant_id: activeTenantId,
          salesOrderNo: `SO-${String(state.salesOrders.length + 1).padStart(4, '0')}`,
          customerId: qt.customerId,
          quotationId: qt.id,
          customerPoNumber: qt.customerPoNumber,
          currencyCode: qt.currencyCode,
          subtotal: qt.subtotal,
          discountAmount: qt.discountAmount,
          taxPercent: qt.taxPercent,
          taxAmount: qt.taxAmount,
          totalAmount: qt.totalAmount,
          amendmentCount: 0,
          productionOrderId: null,
          items: qt.items || [],
          status: 'CONFIRMED',
          createdAt: new Date().toISOString(),
        };
        state.salesOrders.unshift(so);
        qt.status = 'CONVERTED';
        recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'SALES_ORDER_CREATED', so.id);
        return makeJson(so, 201);
      }
    }

    if (pathname === '/api/v1/sales/sales-orders' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Sales orders access denied');
      }
      return makeJson(state.salesOrders.filter((so) => so.tenant_id === activeTenantId));
    }

    const soAmendMatch = pathname.match(/^\/api\/v1\/sales\/sales-orders\/([^/]+)\/amend$/);
    if (soAmendMatch && method === 'POST') {
      if (!userHasModulePerm(currentUser, 'sales:write')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Sales order amendment denied');
      }
      const so = state.salesOrders.find((item) => item.id === soAmendMatch[1] && item.tenant_id === activeTenantId);
      if (!so) return makeJson({ error: 'NOT_FOUND', message: 'Sales order not found' }, 404);
      const nextAmend = Number(so.amendmentCount || 0) + 1;
      state.salesOrderAmendments.unshift({
        id: `amend-${Date.now()}`,
        tenant_id: activeTenantId,
        salesOrderId: so.id,
        amendmentNo: nextAmend,
        reason: String(body.reason ?? 'Commercial revision'),
        previousTotal: so.totalAmount,
        newTotal: Number(body.newTotal ?? so.totalAmount),
        amendedBy: currentUser.username,
        createdAt: new Date().toISOString(),
      });
      so.amendmentCount = nextAmend;
      so.totalAmount = Number(body.newTotal ?? so.totalAmount);
      so.status = 'AMENDED';
      return makeJson(so);
    }

    const soReleaseMatch = pathname.match(/^\/api\/v1\/sales\/sales-orders\/([^/]+)\/release-to-production$/);
    if (soReleaseMatch && method === 'POST') {
      if (!userHasModulePerm(currentUser, 'sales:write')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Release to production denied');
      }
      const so = state.salesOrders.find((item) => item.id === soReleaseMatch[1] && item.tenant_id === activeTenantId);
      if (!so) return makeJson({ error: 'NOT_FOUND', message: 'Sales order not found' }, 404);
      if (so.productionOrderId) {
        return makeJson({ error: 'CONFLICT', message: 'Sales order already released to production' }, 409);
      }
      const customer = state.customers.find((c) => c.id === so.customerId);
      const primaryItem = Array.isArray(so.items) && so.items.length > 0 ? (so.items[0] as JsonObject) : null;
      const widthMm = Number(primaryItem?.widthMm ?? 1200);
      const heightMm = Number(primaryItem?.heightMm ?? 2400);
      const qty = Number(primaryItem?.quantity ?? 4);
      const areaM2 = Number(((widthMm * heightMm * qty) / 1_000_000).toFixed(3));
      const prodOrder: MockOrder = {
        id: `ord-${Date.now()}`,
        tenant_id: activeTenantId,
        order_no: `PO-MFG-${String(state.orders.length + 1).padStart(4, '0')}`,
        customer_id: String(so.customerId || 'cust-1'),
        customer_name: customer?.name || 'Commercial Client',
        project_id: 'proj-1',
        project_name: 'Commercial Glazing',
        product_id: 'prod-1',
        product_name: primaryItem ? String(primaryItem.glassType || 'Tempered Clear Glass') : 'Tempered Clear Glass',
        product_code: 'GLS-TMP-10',
        glass_spec: primaryItem ? `${primaryItem.thicknessMm || 10}mm ${primaryItem.glassType || 'Tempered Clear'}` : '10mm Tempered Clear Glass',
        width_mm: widthMm,
        height_mm: heightMm,
        quantity: qty,
        area_m2: areaM2,
        delivery_date: IN_14_DAYS,
        drawing_ref: String(so.salesOrderNo),
        instructions: `Released from ${so.salesOrderNo}`,
        status: 'CONFIRMED',
        created_by: currentUser.username,
        created_by_user_id: currentUser.id,
        created_at: new Date().toISOString(),
        version: 1,
        lites_per_unit: 1,
        job_card_no: null,
        job_card_id: null,
      };
      state.orders.unshift(prodOrder);
      so.productionOrderId = prodOrder.id;
      so.status = 'IN_PRODUCTION';
      recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'SALES_ORDER_RELEASED_TO_PRODUCTION', prodOrder.id);
      return makeJson({ salesOrder: so, productionOrder: prodOrder }, 201);
    }

    if (pathname === '/api/v1/estimations/rate-cards' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'glass-engineering:manage') && !userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Estimation rate cards access denied');
      }
      return makeJson({
        glass_rates: [{ spec: '6mm Clear', rate_per_sqm: 85 }, { spec: '6mm Low-E', rate_per_sqm: 145 }, { spec: '12mm Tempered', rate_per_sqm: 195 }],
        processing_rates: { cutting: 12, grinding: 18, tempering: 35, igu_assembly: 45 },
      });
    }

    // PROJECTS
    if (pathname === '/api/v1/projects') {
      if (!userHasModulePerm(currentUser, 'projects:manage') && !userHasModulePerm(currentUser, 'sales:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Projects access denied');
      }
      if (method === 'GET') {
        return makeJson(state.projects.filter((p) => p.tenant_id === activeTenantId));
      }
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'projects:manage')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Project creation denied');
        }
        const created = {
          id: `proj-${Date.now()}`,
          tenant_id: activeTenantId,
          customer_id: String(body.customer_id ?? state.customers[0].id),
          name: String(body.name ?? 'New Project'),
          code: String(body.code ?? `PRJ-${state.projects.length + 1}`),
          status: 'PLANNED',
          location: String(body.location ?? 'Dubai'),
          created_at: NOW,
          version: 1,
        };
        state.projects.unshift(created);
        return makeJson(created, 201);
      }
    }

    // PRODUCTS & WORK CENTERS
    if (pathname === '/api/v1/products') {
      if (method === 'GET') {
        return makeJson(state.products.filter((p) => p.tenant_id === activeTenantId));
      }
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'organization:manage') && !userHasModulePerm(currentUser, 'production:execute')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Product creation denied');
        }
        const created = {
          id: `prod-${Date.now()}`,
          tenant_id: activeTenantId,
          code: String(body.code ?? `PRD-${state.products.length + 1}`),
          name: String(body.name ?? 'New Product'),
          product_type: String(body.product_type ?? 'TEMPERED'),
          lites_per_unit: Number(body.lites_per_unit ?? 1),
          routing_stages: [{ stage: 'CUTTING' }, { stage: 'GRINDING' }, { stage: 'TEMPERING' }, { stage: 'QC' }, { stage: 'PACKING' }],
          created_at: NOW,
          version: 1,
        };
        state.products.unshift(created);
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/work-centers' && method === 'GET') {
      return makeJson(state.workCenters.filter((w) => w.tenant_id === activeTenantId));
    }

    // ORDERS & JOB CARDS
    if (pathname === '/api/v1/orders' || pathname === '/api/v1/records') {
      const canReadOrders =
        isPlatform ||
        userHasModulePerm(currentUser, 'production:execute') ||
        userHasModulePerm(currentUser, 'sales:read') ||
        userHasModulePerm(currentUser, 'reporting:view') ||
        isStationAllowedForUser(currentUser.role, currentUser.username);
      if (method === 'GET') {
        if (!canReadOrders) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Orders access denied');
        }
        let tenantOrders = state.orders.filter((o) => o.tenant_id === activeTenantId);
        if (effectiveRole === 'CUSTOMER' && currentUser.customer_id) {
          tenantOrders = tenantOrders.filter((o) => o.customer_id === currentUser.customer_id);
        }
        return makeJson({ items: tenantOrders, total: tenantOrders.length, page: 1, page_size: 50, total_pages: 1 });
      }
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'production:execute') && !userHasModulePerm(currentUser, 'sales:write')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Order creation denied');
        }
        const cust = state.customers.find((c) => c.id === body.customer_id && c.tenant_id === activeTenantId) ?? state.customers.find((c) => c.tenant_id === activeTenantId)!;
        const prod = state.products.find((p) => p.id === body.product_id) ?? state.products[0];
        const proj = state.projects.find((p) => p.id === body.project_id && p.tenant_id === activeTenantId) ?? null;
        const w = Number(body.width_mm ?? 1200);
        const h = Number(body.height_mm ?? 2000);
        const q = Number(body.quantity ?? 10);
        const created: MockOrder = {
          id: `ord-${Date.now()}`,
          tenant_id: activeTenantId,
          order_no: `PO-2026-${1000 + state.orders.length + 1}`,
          customer_id: cust.id,
          project_id: proj?.id ?? null,
          product_id: prod.id,
          glass_spec: String(body.glass_spec ?? '6mm Clear Tempered'),
          width_mm: w,
          height_mm: h,
          quantity: q,
          area_m2: Number((((w * h) / 1_000_000) * q).toFixed(2)),
          delivery_date: String(body.delivery_date ?? IN_14_DAYS),
          drawing_ref: body.drawing_ref ? String(body.drawing_ref) : null,
          instructions: body.instructions ? String(body.instructions) : null,
          status: 'READY_FOR_JOB_CARD',
          created_by: currentUser.username,
          created_by_user_id: currentUser.id,
          created_at: new Date().toISOString(),
          version: 1,
          customer_name: cust.name,
          project_name: proj?.name ?? null,
          product_name: prod.name,
          product_code: prod.code,
          lites_per_unit: prod.lites_per_unit,
          job_card_no: null,
          job_card_id: null,
        };
        state.orders.unshift(created);
        return makeJson(created, 201);
      }
    }

    const orderByIdMatch = pathname.match(/^\/api\/v1\/orders\/([^/]+)$/);
    if (orderByIdMatch && method === 'GET') {
      const order = state.orders.find((o) => o.id === orderByIdMatch[1]);
      if (!order) {
        return makeJson({ error: 'NOT_FOUND', message: 'Order not found' }, 404);
      }
      if (order.tenant_id !== activeTenantId) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'CROSS_TENANT_DENIED', 'Order belongs to another tenant');
      }
      if (effectiveRole === 'CUSTOMER' && currentUser.customer_id && order.customer_id !== currentUser.customer_id) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'RECORD_SCOPE_DENIED', 'Customer can only view own orders');
      }
      return makeJson(order);
    }

    const orderJobCardMatch = pathname.match(/^\/api\/v1\/orders\/([^/]+)\/job-card$/);
    if (orderJobCardMatch && method === 'POST') {
      if (!userHasModulePerm(currentUser, 'production:execute')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Job card generation denied');
      }
      const order = state.orders.find((o) => o.id === orderJobCardMatch[1] && o.tenant_id === activeTenantId);
      if (order) {
        const jcId = `jc-${Date.now()}`;
        const jcNo = `JC-2026-0${100 + state.jobCards.length + 1}`;
        const newJc: MockJobCard = {
          id: jcId,
          tenant_id: activeTenantId,
          job_card_no: jcNo,
          production_order_id: order.id,
          qr_token: `QR-${jcNo}`,
          status: 'OPEN',
          created_at: new Date().toISOString(),
          closed_at: null,
          qr_expires_at: null,
          version: 1,
          customer_name: order.customer_name,
          project_name: order.project_name,
          product_name: order.product_name,
          product_code: order.product_code,
          lites_per_unit: order.lites_per_unit,
          routing_steps: state.workCenters.map((wc, i) => ({
            id: `rs-${jcId}-${i + 1}`,
            sequence: i + 1,
            stage: wc.stage,
            work_center_id: wc.id,
            work_center_code: wc.code,
            work_center_name: wc.name,
            planned_qty: order.quantity * (i < 3 ? order.lites_per_unit : 1),
            qty_unit: i < 3 ? 'LITES' : 'UNITS',
            status: 'NOT_STARTED',
            completed_qty: 0,
            start_at: null,
            end_at: null,
            operator_name: null,
            version: 1,
          })),
        };
        order.job_card_id = jcId;
        order.job_card_no = jcNo;
        order.status = 'IN_PRODUCTION';
        state.jobCards.unshift(newJc);
        return makeJson(newJc, 201);
      }
    }

    if (pathname === '/api/v1/job-cards' && method === 'GET') {
      if (!isStationAllowedForUser(currentUser.role, currentUser.username) && !userHasModulePerm(currentUser, 'quality:inspect') && !userHasModulePerm(currentUser, 'inventory:write')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Job cards access denied');
      }
      return makeJson(state.jobCards.filter((j) => j.tenant_id === activeTenantId));
    }

    const jcDetailMatch = pathname.match(/^\/api\/v1\/job-cards\/([^/]+)$/);
    if (jcDetailMatch && method === 'GET') {
      const jc = state.jobCards.find((j) => j.id === jcDetailMatch[1] && j.tenant_id === activeTenantId);
      if (!jc) return makeJson({ error: 'NOT_FOUND', message: 'Job card not found' }, 404);
      const po = state.orders.find((o) => o.id === jc.production_order_id) ?? state.orders[0];
      return makeJson({ ...jc, production_order: po });
    }

    const jcQrMatch = pathname.match(/^\/api\/v1\/job-cards\/([^/]+)\/qr$/);
    if (jcQrMatch && method === 'GET') {
      const jc = state.jobCards.find((j) => j.id === jcQrMatch[1] && j.tenant_id === activeTenantId) ?? state.jobCards[0];
      return makeJson({ qr_url: `/scan?token=${jc.qr_token}`, qr_token: jc.qr_token, job_card_no: jc.job_card_no, qr_expires_at: null });
    }

    const jcAuditMatch = pathname.match(/^\/api\/v1\/(?:job-cards|reports\/job-card)\/([^/]+)\/(?:audit-events|audit)$/);
    if (jcAuditMatch && method === 'GET') {
      return makeJson(state.scanEvents.filter((e) => e.job_card_id === jcAuditMatch[1] && e.tenant_id === activeTenantId));
    }

    // SCANS (station-level RBAC enforced!)
    const scanLookupMatch = pathname.match(/^\/api\/v1\/scans\/lookup\/([^/]+)$/);
    if (scanLookupMatch && method === 'GET') {
      if (!isStationAllowedForUser(currentUser.role, currentUser.username) && !userHasModulePerm(currentUser, 'inventory:write')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'QR scan lookup denied for role');
      }
      const token = decodeURIComponent(scanLookupMatch[1]);
      const jc = state.jobCards.find((j) => j.tenant_id === activeTenantId && (j.qr_token === token || j.job_card_no === token)) ?? state.jobCards[0];
      const po = state.orders.find((o) => o.id === jc.production_order_id) ?? state.orders[0];
      const activeStep = jc.routing_steps.find((s) => s.status !== 'COMPLETED') ?? jc.routing_steps[0];
      return makeJson({
        job_card_id: jc.id,
        job_card_no: jc.job_card_no,
        qr_token: jc.qr_token,
        status: jc.status,
        stage: activeStep.stage,
        suggested_action: activeStep.status === 'IN_PROGRESS' ? 'CLOSE' : 'START',
        order_no: po.order_no,
        customer_name: po.customer_name,
        product_name: po.product_name,
        dimensions: `${po.width_mm} x ${po.height_mm} mm`,
        order_quantity: po.quantity,
        total_area: po.area_m2,
        current_step: {
          id: activeStep.id,
          sequence: activeStep.sequence,
          stage: activeStep.stage,
          work_center_code: activeStep.work_center_code,
          work_center_name: activeStep.work_center_name,
          planned_qty: activeStep.planned_qty,
          qty_unit: activeStep.qty_unit,
          status: activeStep.status,
          has_active_start: activeStep.status === 'IN_PROGRESS',
          start_time: activeStep.start_at,
        },
      });
    }

    if (pathname === '/api/v1/scans' && method === 'POST') {
      const stationCode = body.station_code ? String(body.station_code) : undefined;
      if (!isStationAllowedForUser(currentUser.role, currentUser.username, stationCode)) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', `Role ${effectiveRole} cannot execute scans at station ${stationCode ?? 'ANY'}`);
      }
      const token = String(body.qr_token ?? '');
      const action = String(body.action ?? 'START');
      const jc = state.jobCards.find((j) => j.tenant_id === activeTenantId && (j.qr_token === token || j.job_card_no === token)) ?? state.jobCards[0];
      const step = jc.routing_steps.find((s) => s.work_center_code === stationCode) ?? jc.routing_steps.find((s) => s.status !== 'COMPLETED') ?? jc.routing_steps[0];
      const nowIso = new Date().toISOString();
      if (action === 'START') {
        step.status = 'IN_PROGRESS';
        step.start_at = nowIso;
        step.operator_name = currentUser.full_name;
      } else {
        step.status = 'COMPLETED';
        step.end_at = nowIso;
        step.completed_qty = Number(body.completed_qty ?? step.planned_qty);
        step.operator_name = currentUser.full_name;
      }
      state.scanEvents.unshift({
        id: state.scanEvents.length + 1,
        tenant_id: activeTenantId,
        event_uuid: `evt-${Date.now()}`,
        job_card_id: jc.id,
        routing_step_id: step.id,
        work_center_id: step.work_center_id,
        operator_id: currentUser.id,
        action,
        scanned_at: nowIso,
        accepted: true,
        reason: null,
        operator_name: currentUser.full_name,
        work_center_code: step.work_center_code,
        stage: step.stage,
        job_card_no: jc.job_card_no,
      });
      return makeJson({ accepted: true, job_card_no: jc.job_card_no, stage: step.stage, status: step.status, server_time: nowIso, routing_step_id: step.id });
    }

    if (pathname === '/api/v1/scans/audit' && method === 'GET') {
      return makeJson(state.scanEvents.filter((e) => e.tenant_id === activeTenantId));
    }

    // INVENTORY & RAW MATERIALS + STOCK ADJUSTMENT MAKER-CHECKER
    if (pathname === '/api/v1/raw-materials' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'inventory:read') && !userHasModulePerm(currentUser, 'production:execute')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Raw materials access denied');
      }
      return makeJson(state.rawMaterials.filter((m) => m.tenant_id === activeTenantId));
    }

    if (pathname === '/api/v1/raw-materials/availability' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'inventory:read') && !userHasModulePerm(currentUser, 'production:execute')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Stock availability access denied');
      }
      return makeJson(state.stockAvailability);
    }

    if (pathname === '/api/v1/raw-materials/cutting-patterns') {
      if (!userHasModulePerm(currentUser, 'production:execute') && !userHasModulePerm(currentUser, 'production:cutting')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Cutting patterns access denied');
      }
      if (method === 'GET') return makeJson(state.cuttingPatterns);
      if (method === 'POST') {
        const created = { id: `cp-${Date.now()}`, tenant_id: activeTenantId, ...body, created_at: new Date().toISOString() };
        state.cuttingPatterns.unshift(created);
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/inventory/adjustments') {
      if (!userHasModulePerm(currentUser, 'inventory:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Inventory adjustments access denied');
      }
      if (method === 'GET') {
        return makeJson(state.stockAdjustments.filter((a) => a.tenant_id === activeTenantId));
      }
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'inventory:write')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Inventory adjustment creation denied');
        }
        const adj: MockStockAdjustment = {
          id: `adj-${Date.now()}`,
          tenant_id: activeTenantId,
          material_id: String(body.material_id ?? 'rm-1'),
          quantity_delta: Number(body.quantity_delta ?? -5),
          reason: String(body.reason ?? 'Cycle count variance'),
          status: 'PENDING_APPROVAL',
          created_by_user_id: currentUser.id,
          approved_by_user_id: null,
          created_at: new Date().toISOString(),
        };
        state.stockAdjustments.unshift(adj);
        return makeJson(adj, 201);
      }
    }

    const adjApproveMatch = pathname.match(/^\/api\/v1\/inventory\/adjustments\/([^/]+)\/approve$/);
    if (adjApproveMatch && method === 'POST') {
      if (!userHasGranularPerm(currentUser, 'inventory.stock.adjustment.approve')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Stock adjustment approval requires Warehouse Manager / Operations / Owner');
      }
      const adj = state.stockAdjustments.find((a) => a.id === adjApproveMatch[1] && a.tenant_id === activeTenantId);
      if (!adj) return makeJson({ error: 'NOT_FOUND', message: 'Stock adjustment not found' }, 404);
      const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'STOCK_ADJUSTMENT_APPROVE', adj.created_by_user_id);
      if (sodError) return sodError;
      adj.status = 'APPROVED';
      adj.approved_by_user_id = currentUser.id;
      recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'STOCK_ADJUSTMENT_APPROVED', adj.id);
      return makeJson(adj);
    }

    if (pathname === '/api/v1/inventory/valuation' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'inventory:read') && !userHasModulePerm(currentUser, 'finance:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Inventory valuation access denied');
      }
      return makeJson({ total_value: 214650, currency: 'AED', total_skus: state.rawMaterials.length, low_stock_count: 2, items: state.stockAvailability });
    }

    if (pathname === '/api/v1/inventory/racks' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'inventory:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Rack management access denied');
      }
      return makeJson([
        { id: 'rack-1', code: 'A-FRAME-01', rackCode: 'A-FRAME-01', zone: 'Dispatch Bay A', capacity: 40, current_load: 28, status: 'IN_USE' },
        { id: 'rack-2', code: 'REM-R1', rackCode: 'REM-R1', zone: 'Remnant Zone', capacity: 60, current_load: state.glassRemnants.filter((r) => r.tenant_id === activeTenantId && r.rackCode === 'REM-R1' && r.status === 'REGISTERED').length, status: 'AVAILABLE' },
      ]);
    }

    // INVENTORY LEDGER RECONCILIATION & MAKER-CHECKER ADJUSTMENT REQUESTS
    if (pathname === '/api/v1/inventory/reconciliation' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'inventory:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Inventory reconciliation access denied');
      }
      const tenantMats = state.rawMaterials.filter((m) => m.tenant_id === activeTenantId);
      let matchedSkus = 0;
      let varianceSkus = 0;
      let totalAbsoluteVariance = 0;
      const lines = tenantMats.map((m) => {
        const stock = state.stockAvailability.find((s) => s.material_id === m.id);
        const stockOnHand = Number(stock?.total_on_hand ?? 0);
        const ledgerNetQty = state.stockMovements
          .filter((mv) => mv.tenant_id === activeTenantId && mv.material_id === m.id)
          .reduce((sum, mv) => {
            if (mv.movement_type === 'RECEIPT' || mv.movement_type === 'RETURN' || mv.movement_type === 'ADJUSTMENT') return sum + mv.quantity;
            if (mv.movement_type === 'ISSUE' || mv.movement_type === 'SCRAP') return sum - mv.quantity;
            return sum;
          }, 0);
        const varianceQty = Number((stockOnHand - ledgerNetQty).toFixed(3));
        const reconciled = varianceQty === 0;
        if (reconciled) matchedSkus += 1;
        else {
          varianceSkus += 1;
          totalAbsoluteVariance += Math.abs(varianceQty);
        }
        return { materialId: m.id, materialCode: m.code, materialName: m.name, stockOnHand, ledgerNetQty, varianceQty, reconciled };
      });
      return makeJson({
        reconciledAt: new Date().toISOString(),
        totalSkus: tenantMats.length,
        matchedSkus,
        varianceSkus,
        totalAbsoluteVariance: Number(totalAbsoluteVariance.toFixed(3)),
        lines,
      });
    }

    if (pathname === '/api/v1/inventory/adjustments/requests') {
      if (!userHasModulePerm(currentUser, 'inventory:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Adjustment requests access denied');
      }
      if (method === 'GET') {
        const statusParam = url.searchParams.get('status')?.toUpperCase();
        const list = state.stockAdjustmentRequests.filter(
          (r) => r.tenant_id === activeTenantId && (!statusParam || r.status === statusParam)
        );
        return makeJson(list);
      }
      if (method === 'POST') {
        if (!userHasModulePerm(currentUser, 'inventory:write')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Creating stock adjustment request denied');
        }
        const materialId = String(body.materialId ?? '');
        const stock = state.stockAvailability.find((s) => s.material_id === materialId);
        const currentQty = Number(stock?.total_on_hand ?? 0);
        const targetQty = Math.max(0, Number(body.targetQty ?? currentQty));
        const created = {
          id: `adjreq-${Date.now()}`,
          tenant_id: activeTenantId,
          requestNo: `ADJ-${String(state.stockAdjustmentRequests.length + 1).padStart(4, '0')}`,
          materialId,
          location: String(body.location ?? 'MAIN'),
          currentQty,
          targetQty,
          deltaQty: Number((targetQty - currentQty).toFixed(3)),
          reason: String(body.reason ?? 'Cycle count adjustment'),
          status: 'PENDING_APPROVAL',
          requestedBy: currentUser.username,
          requestedByUserId: currentUser.id,
          approvedBy: null,
          createdAt: new Date().toISOString(),
        };
        state.stockAdjustmentRequests.unshift(created);
        return makeJson(created, 201);
      }
    }

    const adjReqApproveMatch = pathname.match(/^\/api\/v1\/inventory\/adjustments\/requests\/([^/]+)\/(approve|reject)$/);
    if (adjReqApproveMatch && method === 'POST') {
      const [, reqId, action] = adjReqApproveMatch;
      if (!userHasGranularPerm(currentUser, 'inventory.stock.adjustment.approve')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Stock adjustment approval requires Warehouse Manager / Operations Manager / Owner');
      }
      const req = state.stockAdjustmentRequests.find((r) => r.id === reqId && r.tenant_id === activeTenantId);
      if (!req) return makeJson({ error: 'NOT_FOUND', message: 'Adjustment request not found' }, 404);
      if (req.status !== 'PENDING_APPROVAL') return makeJson({ error: 'CONFLICT', message: 'Adjustment request already finalized' }, 409);

      if (action === 'reject') {
        req.status = 'REJECTED';
        req.approvedBy = currentUser.username;
        req.rejectionReason = String(body.reason ?? 'Rejected');
        return makeJson(req);
      }

      const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'STOCK_ADJUSTMENT_APPROVE', req.requestedByUserId);
      if (sodError) return sodError;

      const stock = state.stockAvailability.find((s) => s.material_id === req.materialId);
      const actualDelta = stock ? Number((req.targetQty - stock.total_on_hand).toFixed(3)) : req.deltaQty;
      if (stock) {
        stock.total_on_hand = req.targetQty;
        stock.total_available = Math.max(0, stock.total_on_hand - stock.total_reserved);
      }
      state.stockMovements.unshift({
        id: `mv-${Date.now()}`,
        tenant_id: activeTenantId,
        material_id: req.materialId,
        movement_type: 'ADJUSTMENT',
        quantity: actualDelta,
        reference_no: req.requestNo,
        created_at: new Date().toISOString(),
      });
      req.status = 'APPROVED';
      req.deltaQty = actualDelta;
      req.approvedBy = currentUser.username;
      recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'STOCK_ADJUSTMENT_REQUEST_APPROVED', req.id);
      return makeJson(req);
    }

    // GLASS REMNANTS LIFECYCLE API (/api/v1/inventory/remnants/*)
    if (pathname.startsWith('/api/v1/inventory/remnants')) {
      if (!userHasModulePerm(currentUser, 'inventory:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Glass remnants access denied');
      }

      const createRemnantRecord = (payload: JsonObject) => {
        const widthMm = Number(payload.widthMm ?? 500);
        const heightMm = Number(payload.heightMm ?? 500);
        const thicknessMm = Number(payload.thicknessMm ?? 6);
        const areaM2 = Number(((widthMm * heightMm) / 1_000_000).toFixed(4));
        const unitCostPerM2 = Number(payload.unitCostPerM2 ?? 85);
        const code = `REM-${thicknessMm}MM-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        const rackCode = payload.rackCode ? String(payload.rackCode).toUpperCase() : null;
        const autoRegister = Boolean(payload.autoRegister) && Boolean(rackCode);
        const status = autoRegister ? 'REGISTERED' : 'IDENTIFIED';
        const record = {
          id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          tenant_id: activeTenantId,
          remnantCode: code,
          qrPayload: `YASRAH:REMNANT:${code}:${Math.round(widthMm)}x${Math.round(heightMm)}x${thicknessMm}`,
          parentMaterialId: payload.parentMaterialId ?? null,
          glassType: String(payload.glassType ?? `${thicknessMm}mm Clear Float`),
          thicknessMm,
          widthMm,
          heightMm,
          areaM2,
          status,
          sourcePatternId: payload.sourcePatternId ?? null,
          sourceJobCardId: payload.sourceJobCardId ?? null,
          sourceSheetIndex: payload.sourceSheetIndex ?? 1,
          rackCode,
          location: String(payload.location ?? 'REMNANT-ZONE'),
          batchNo: payload.batchNo ?? null,
          reservedForOrderId: null,
          reservedForJobId: null,
          reservedBy: null,
          reservedAt: null,
          reusedInOrderId: null,
          reusedInJobId: null,
          reusedAreaM2: null,
          reusedAt: null,
          scrappedReason: null,
          unitCostPerM2,
          estimatedValue: Number((areaM2 * unitCostPerM2).toFixed(2)),
          notes: payload.notes ? String(payload.notes) : null,
          createdBy: currentUser.username,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        state.glassRemnants.unshift(record);
        state.glassRemnantEvents.unshift({
          id: `remev-${Date.now()}`,
          tenant_id: activeTenantId,
          remnantId: record.id,
          eventType: autoRegister ? 'REGISTERED' : 'CREATED',
          fromStatus: null,
          toStatus: status,
          actorUsername: currentUser.username,
          referenceNo: rackCode || code,
          notes: record.notes || 'Identified glass offcut',
          createdAt: new Date().toISOString(),
        });
        return record;
      };

      if (pathname === '/api/v1/inventory/remnants/yield-report' && method === 'GET') {
        const all = state.glassRemnants.filter((r) => r.tenant_id === activeTenantId);
        let identifiedCount = 0, registeredCount = 0, reservedCount = 0, reusedCount = 0, scrappedCount = 0;
        let totalCapturedAreaM2 = 0, availableAreaM2 = 0, reservedAreaM2 = 0, reusedAreaM2 = 0, scrappedAreaM2 = 0;
        let availableStockValue = 0, recoveredValue = 0;
        const specMap = new Map<string, typeof all>();

        for (const r of all) {
          totalCapturedAreaM2 += r.areaM2;
          if (r.status === 'IDENTIFIED') identifiedCount += 1;
          else if (r.status === 'REGISTERED') {
            registeredCount += 1;
            availableAreaM2 += r.areaM2;
            availableStockValue += r.estimatedValue;
          } else if (r.status === 'RESERVED') {
            reservedCount += 1;
            reservedAreaM2 += r.areaM2;
            availableStockValue += r.estimatedValue;
          } else if (r.status === 'REUSED') {
            reusedCount += 1;
            const used = Number(r.reusedAreaM2 ?? r.areaM2);
            reusedAreaM2 += used;
            recoveredValue += used * r.unitCostPerM2;
          } else if (r.status === 'SCRAPPED') {
            scrappedCount += 1;
            scrappedAreaM2 += r.areaM2;
          }
          const key = `${r.glassType}|${r.thicknessMm}`;
          const list = specMap.get(key) || [];
          list.push(r);
          specMap.set(key, list);
        }

        const byGlassSpec = Array.from(specMap.values()).map((items) => {
          const sample = items[0];
          const specTotal = items.reduce((s, x) => s + x.areaM2, 0);
          const specReused = items.filter((x) => x.status === 'REUSED').reduce((s, x) => s + Number(x.reusedAreaM2 ?? x.areaM2), 0);
          const specAvail = items.filter((x) => x.status === 'REGISTERED').reduce((s, x) => s + x.areaM2, 0);
          const specRecovered = items.filter((x) => x.status === 'REUSED').reduce((s, x) => s + Number(x.reusedAreaM2 ?? x.areaM2) * x.unitCostPerM2, 0);
          return {
            glassType: sample.glassType,
            thicknessMm: sample.thicknessMm,
            totalCount: items.length,
            availableCount: items.filter((x) => x.status === 'REGISTERED').length,
            reservedCount: items.filter((x) => x.status === 'RESERVED').length,
            reusedCount: items.filter((x) => x.status === 'REUSED').length,
            scrappedCount: items.filter((x) => x.status === 'SCRAPPED').length,
            totalAreaM2: Number(specTotal.toFixed(4)),
            reusedAreaM2: Number(specReused.toFixed(4)),
            availableAreaM2: Number(specAvail.toFixed(4)),
            reuseRatePct: specTotal > 0 ? Number(((specReused / specTotal) * 100).toFixed(2)) : 0,
            recoveredValue: Number(specRecovered.toFixed(2)),
          };
        });

        return makeJson({
          totalRemnants: all.length,
          identifiedCount,
          registeredCount,
          reservedCount,
          reusedCount,
          scrappedCount,
          totalCapturedAreaM2: Number(totalCapturedAreaM2.toFixed(4)),
          availableAreaM2: Number(availableAreaM2.toFixed(4)),
          reservedAreaM2: Number(reservedAreaM2.toFixed(4)),
          reusedAreaM2: Number(reusedAreaM2.toFixed(4)),
          scrappedAreaM2: Number(scrappedAreaM2.toFixed(4)),
          reuseYieldPct: totalCapturedAreaM2 > 0 ? Number(((reusedAreaM2 / totalCapturedAreaM2) * 100).toFixed(2)) : 0,
          availableStockValue: Number(availableStockValue.toFixed(2)),
          recoveredValue: Number(recoveredValue.toFixed(2)),
          byGlassSpec,
        });
      }

      if (pathname === '/api/v1/inventory/remnants/from-cutting' && method === 'POST') {
        if (!userHasModulePerm(currentUser, 'inventory:write')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Creating remnants denied');
        }
        const offcuts = Array.isArray(body.offcuts) ? (body.offcuts as JsonObject[]) : [];
        if (offcuts.length === 0) return makeJson({ error: 'BAD_REQUEST', message: 'At least one offcut is required' }, 400);
        const created = offcuts.map((offcut) =>
          createRemnantRecord({
            ...body,
            widthMm: offcut.widthMm,
            heightMm: offcut.heightMm,
            sourceSheetIndex: offcut.sourceSheetIndex ?? 1,
            notes: offcut.notes ?? body.notes,
          })
        );
        return makeJson(created, 201);
      }

      if (pathname === '/api/v1/inventory/remnants/match' && method === 'POST') {
        const reqW = Number(body.requiredWidthMm ?? 0);
        const reqH = Number(body.requiredHeightMm ?? 0);
        const allowRot = body.allowRotation !== false;
        const thicknessFilter = body.thicknessMm ? Number(body.thicknessMm) : null;
        const glassFilter = body.glassType ? String(body.glassType).toLowerCase() : null;
        const reqArea = (reqW * reqH) / 1_000_000;

        const matches = state.glassRemnants
          .filter((r) => r.tenant_id === activeTenantId && r.status === 'REGISTERED')
          .filter((r) => !thicknessFilter || r.thicknessMm === thicknessFilter)
          .filter((r) => !glassFilter || r.glassType.toLowerCase().includes(glassFilter))
          .map((r) => {
            const fitsDirect = r.widthMm >= reqW && r.heightMm >= reqH;
            const fitsRotated = allowRot && r.widthMm >= reqH && r.heightMm >= reqW;
            if (!fitsDirect && !fitsRotated) return null;
            const wasteAreaM2 = Number(Math.max(0, r.areaM2 - reqArea).toFixed(4));
            const fitUtilizationPct = r.areaM2 > 0 ? Number(((reqArea / r.areaM2) * 100).toFixed(2)) : 0;
            return { remnant: r, rotated: !fitsDirect && fitsRotated, wasteAreaM2, fitUtilizationPct };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null)
          .sort((a, b) => a.wasteAreaM2 - b.wasteAreaM2);
        return makeJson(matches);
      }

      if (pathname === '/api/v1/inventory/remnants') {
        if (method === 'GET') {
          const statusParam = url.searchParams.get('status')?.toUpperCase();
          const glassParam = url.searchParams.get('glassType')?.toLowerCase();
          const rackParam = url.searchParams.get('rackCode')?.toUpperCase();
          const list = state.glassRemnants.filter(
            (r) =>
              r.tenant_id === activeTenantId &&
              (!statusParam || r.status === statusParam) &&
              (!glassParam || r.glassType.toLowerCase().includes(glassParam)) &&
              (!rackParam || String(r.rackCode || '').toUpperCase() === rackParam)
          );
          return makeJson(list);
        }
        if (method === 'POST') {
          if (!userHasModulePerm(currentUser, 'inventory:write')) {
            return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Remnant creation denied');
          }
          return makeJson(createRemnantRecord(body), 201);
        }
      }

      const remEventsMatch = pathname.match(/^\/api\/v1\/inventory\/remnants\/([^/]+)\/events$/);
      if (remEventsMatch && method === 'GET') {
        const rem = state.glassRemnants.find((r) => r.id === remEventsMatch[1] && r.tenant_id === activeTenantId);
        if (!rem) return makeJson({ error: 'NOT_FOUND', message: 'Remnant not found' }, 404);
        return makeJson(state.glassRemnantEvents.filter((e) => e.remnantId === rem.id && e.tenant_id === activeTenantId));
      }

      const remActionMatch = pathname.match(/^\/api\/v1\/inventory\/remnants\/([^/]+)\/(register|reserve|release|reuse|scrap)$/);
      if (remActionMatch && method === 'POST') {
        if (!userHasModulePerm(currentUser, 'inventory:write')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Remnant mutation denied');
        }
        const [, remId, action] = remActionMatch;
        const rem = state.glassRemnants.find((r) => r.id === remId && r.tenant_id === activeTenantId);
        if (!rem) return makeJson({ error: 'NOT_FOUND', message: 'Remnant not found' }, 404);
        const prev = rem.status;

        if (action === 'register') {
          if (rem.status !== 'IDENTIFIED' && rem.status !== 'REGISTERED') {
            return makeJson({ error: 'CONFLICT', message: `Cannot register remnant in ${rem.status} status` }, 409);
          }
          rem.rackCode = String(body.rackCode ?? 'REM-R1').toUpperCase();
          rem.location = String(body.location ?? rem.location ?? 'REMNANT-ZONE');
          rem.status = 'REGISTERED';
        } else if (action === 'reserve') {
          if (rem.status !== 'REGISTERED') {
            return makeJson({ error: 'CONFLICT', message: 'Remnant must be REGISTERED before reservation' }, 409);
          }
          rem.status = 'RESERVED';
          rem.reservedForOrderId = body.orderId ?? null;
          rem.reservedForJobId = body.jobCardId ?? null;
          rem.reservedBy = currentUser.username;
          rem.reservedAt = new Date().toISOString();
        } else if (action === 'release') {
          if (rem.status !== 'RESERVED') {
            return makeJson({ error: 'CONFLICT', message: 'Only RESERVED remnants can be released' }, 409);
          }
          rem.status = 'REGISTERED';
          rem.reservedForOrderId = null;
          rem.reservedForJobId = null;
          rem.reservedBy = null;
          rem.reservedAt = null;
        } else if (action === 'reuse') {
          if (rem.status !== 'REGISTERED' && rem.status !== 'RESERVED') {
            return makeJson({ error: 'CONFLICT', message: 'Only REGISTERED or RESERVED remnants can be reused' }, 409);
          }
          const used = body.usedAreaM2 && Number(body.usedAreaM2) > 0 ? Math.min(rem.areaM2, Number(body.usedAreaM2)) : rem.areaM2;
          rem.status = 'REUSED';
          rem.reusedAreaM2 = used;
          rem.reusedInOrderId = body.orderId ?? rem.reservedForOrderId ?? null;
          rem.reusedInJobId = body.jobCardId ?? rem.reservedForJobId ?? null;
          rem.reusedAt = new Date().toISOString();
        } else if (action === 'scrap') {
          if (rem.status === 'REUSED' || rem.status === 'SCRAPPED') {
            return makeJson({ error: 'CONFLICT', message: 'Remnant already finalized' }, 409);
          }
          rem.status = 'SCRAPPED';
          rem.scrappedReason = String(body.reason ?? 'Damaged offcut');
        }
        rem.updatedAt = new Date().toISOString();
        state.glassRemnantEvents.unshift({
          id: `remev-${Date.now()}`,
          tenant_id: activeTenantId,
          remnantId: rem.id,
          eventType:
            action === 'register' ? 'REGISTERED'
            : action === 'reserve' ? 'RESERVED'
            : action === 'release' ? 'RELEASED'
            : action === 'reuse' ? 'REUSED'
            : 'SCRAPPED',
          fromStatus: prev,
          toStatus: rem.status,
          actorUsername: currentUser.username,
          referenceNo: String(rem.rackCode || rem.remnantCode),
          notes: String(body.notes ?? body.reason ?? ''),
          createdAt: new Date().toISOString(),
        });
        return makeJson(rem);
      }

      const remByIdMatch = pathname.match(/^\/api\/v1\/inventory\/remnants\/([^/]+)$/);
      if (remByIdMatch && method === 'GET') {
        const key = decodeURIComponent(remByIdMatch[1]);
        const rem = state.glassRemnants.find(
          (r) => r.tenant_id === activeTenantId && (r.id === key || r.remnantCode.toUpperCase() === key.toUpperCase())
        );
        if (!rem) return makeJson({ error: 'NOT_FOUND', message: 'Remnant not found' }, 404);
        return makeJson(rem);
      }
    }

    // PROCUREMENT + PO MAKER-CHECKER + SUPPLIER PORTAL ISOLATION
    if (pathname === '/api/v1/procurement/summary' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Procurement summary access denied');
      }
      return makeJson({ total_suppliers: state.suppliers.length, active_suppliers: state.suppliers.length, total_purchase_orders: state.purchaseOrders.length, pending_orders: 1, total_spend: 126500 });
    }

    if (pathname === '/api/v1/procurement/suppliers') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Suppliers access denied');
      }
      if (method === 'GET') {
        const list = state.suppliers.filter((s) => s.tenant_id === activeTenantId);
        if (effectiveRole === 'SUPPLIER' && currentUser.supplier_id) {
          return makeJson(list.filter((s) => s.id === currentUser.supplier_id));
        }
        return makeJson(list);
      }
      if (method === 'POST') {
        if (effectiveRole === 'SUPPLIER') {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Suppliers cannot create supplier records');
        }
        const created = { id: `sup-${Date.now()}`, tenant_id: activeTenantId, code: `SUP-00${state.suppliers.length + 1}`, name: String(body.name ?? 'New Supplier'), contact_name: String(body.contact_name ?? ''), email: String(body.email ?? ''), phone: String(body.phone ?? ''), payment_terms: 'NET_30', status: 'ACTIVE', created_at: NOW };
        state.suppliers.unshift(created);
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/procurement/purchase-orders') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Purchase orders access denied');
      }
      if (method === 'GET') {
        let list = state.purchaseOrders.filter((po) => po.tenant_id === activeTenantId);
        if (effectiveRole === 'SUPPLIER' && currentUser.supplier_id) {
          list = list.filter((po) => po.supplier_id === currentUser.supplier_id);
        }
        return makeJson(list);
      }
      if (method === 'POST') {
        if (effectiveRole === 'SUPPLIER') {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Suppliers cannot create purchase orders');
        }
        const sup = state.suppliers.find((s) => s.id === body.supplier_id) ?? state.suppliers[0];
        const created: MockPurchaseOrder = {
          id: `po-${Date.now()}`,
          tenant_id: activeTenantId,
          po_number: `PO-SUP-2026-0${15 + state.purchaseOrders.length}`,
          supplier_id: sup.id,
          supplier_name: sup.name,
          status: 'PENDING_APPROVAL',
          order_date: NOW.slice(0, 10),
          expected_delivery_date: IN_14_DAYS,
          currency: 'AED',
          total_amount: Number(body.total_amount ?? 0),
          created_by_user_id: currentUser.id,
          approved_by_user_id: null,
          items: [],
          created_at: NOW,
        };
        state.purchaseOrders.unshift(created);
        return makeJson(created, 201);
      }
    }

    const poByIdMatch = pathname.match(/^\/api\/v1\/procurement\/purchase-orders\/([^/]+)$/);
    if (poByIdMatch && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Purchase order access denied');
      }
      const po = state.purchaseOrders.find((item) => item.id === poByIdMatch[1]);
      if (!po) return makeJson({ error: 'NOT_FOUND', message: 'PO not found' }, 404);
      if (po.tenant_id !== activeTenantId) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'CROSS_TENANT_DENIED', 'PO belongs to another tenant');
      }
      if (effectiveRole === 'SUPPLIER' && currentUser.supplier_id && po.supplier_id !== currentUser.supplier_id) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'RECORD_SCOPE_DENIED', 'Supplier can only view own purchase orders');
      }
      return makeJson(po);
    }

    const poApproveMatch = pathname.match(/^\/api\/v1\/procurement\/purchase-orders\/([^/]+)\/approve$/);
    if (poApproveMatch && method === 'POST') {
      if (!userHasGranularPerm(currentUser, 'procurement.purchase_order.approve')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'PO approval requires Procurement Manager / Finance Manager / Owner');
      }
      const po = state.purchaseOrders.find((item) => item.id === poApproveMatch[1] && item.tenant_id === activeTenantId);
      if (!po) return makeJson({ error: 'NOT_FOUND', message: 'PO not found' }, 404);
      const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'PURCHASE_ORDER_APPROVE', po.created_by_user_id);
      if (sodError) return sodError;
      po.status = 'APPROVED';
      po.approved_by_user_id = currentUser.id;
      recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'PO_APPROVED', po.id);
      return makeJson(po);
    }

    // PROCUREMENT EXTENSIONS: PR (SoD) -> RFQ COMPARISON -> AWARD PO -> GRN -> INSPECTION -> 3-WAY MATCHED SUPPLIER INVOICE
    if (pathname === '/api/v1/procurement/requisitions') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Purchase requisitions denied');
      }
      if (method === 'GET') return makeJson(state.procurementRequisitions.filter((pr) => pr.tenant_id === activeTenantId));
      if (method === 'POST') {
        const created = {
          id: `pr-${Date.now()}`,
          tenant_id: activeTenantId,
          pr_number: `PR-2026-${String(state.procurementRequisitions.length + 1).padStart(4, '0')}`,
          department: String(body.department ?? 'PRODUCTION'),
          priority: String(body.priority ?? 'HIGH'),
          items: Array.isArray(body.items) ? body.items : [],
          status: 'PENDING_APPROVAL',
          created_by_user_id: currentUser.id,
          requested_by: currentUser.username,
          approved_by_user_id: null,
          created_at: new Date().toISOString(),
        };
        state.procurementRequisitions.unshift(created);
        return makeJson(created, 201);
      }
    }

    const prApproveMatch = pathname.match(/^\/api\/v1\/procurement\/requisitions\/([^/]+)\/approve$/);
    if (prApproveMatch && method === 'POST') {
      if (!userHasGranularPerm(currentUser, 'procurement.requisition.approve')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'PR approval requires Procurement Manager / Owner');
      }
      const pr = state.procurementRequisitions.find((item) => item.id === prApproveMatch[1] && item.tenant_id === activeTenantId);
      if (!pr) return makeJson({ error: 'NOT_FOUND', message: 'PR not found' }, 404);
      const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'PURCHASE_REQUISITION_APPROVE', String(pr.created_by_user_id ?? ''));
      if (sodError) return sodError;
      pr.status = 'APPROVED';
      pr.approved_by_user_id = currentUser.id;
      return makeJson(pr);
    }

    if (pathname === '/api/v1/procurement/quotations') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Supplier quotations denied');
      }
      if (method === 'GET') return makeJson(state.procurementQuotations.filter((q) => q.tenant_id === activeTenantId));
      if (method === 'POST') {
        const sup = state.suppliers.find((s) => s.id === body.supplier_id) ?? state.suppliers[0];
        const created = {
          id: `rfq-${Date.now()}`,
          tenant_id: activeTenantId,
          requisition_id: String(body.requisition_id ?? ''),
          supplier_id: sup.id,
          supplier_name: sup.name,
          quoted_total: Number(body.quoted_total ?? 0),
          lead_time_days: Number(body.lead_time_days ?? 7),
          status: 'SUBMITTED',
          created_at: new Date().toISOString(),
        };
        state.procurementQuotations.unshift(created);
        return makeJson(created, 201);
      }
    }

    const prCompareMatch = pathname.match(/^\/api\/v1\/procurement\/requisitions\/([^/]+)\/comparison$/);
    if (prCompareMatch && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Supplier comparison denied');
      }
      const quotes = state.procurementQuotations
        .filter((q) => q.tenant_id === activeTenantId && q.requisition_id === prCompareMatch[1])
        .sort((a, b) => Number(a.quoted_total) - Number(b.quoted_total));
      return makeJson({
        requisition_id: prCompareMatch[1],
        quotes,
        recommended_quotation_id: quotes[0]?.id ?? null,
      });
    }

    const rfqAwardMatch = pathname.match(/^\/api\/v1\/procurement\/quotations\/([^/]+)\/award$/);
    if (rfqAwardMatch && method === 'POST') {
      if (!userHasModulePerm(currentUser, 'procurement:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Awarding RFQ denied');
      }
      const quote = state.procurementQuotations.find((q) => q.id === rfqAwardMatch[1] && q.tenant_id === activeTenantId);
      if (!quote) return makeJson({ error: 'NOT_FOUND', message: 'Supplier quotation not found' }, 404);
      quote.status = 'AWARDED';
      const po: MockPurchaseOrder = {
        id: `po-${Date.now()}`,
        tenant_id: activeTenantId,
        po_number: `PO-SUP-2026-0${15 + state.purchaseOrders.length}`,
        supplier_id: String(quote.supplier_id),
        supplier_name: String(quote.supplier_name),
        status: 'PENDING_APPROVAL',
        order_date: NOW.slice(0, 10),
        expected_delivery_date: IN_14_DAYS,
        currency: 'AED',
        total_amount: Number(quote.quoted_total),
        created_by_user_id: currentUser.id,
        approved_by_user_id: null,
        items: [],
        created_at: new Date().toISOString(),
      };
      state.purchaseOrders.unshift(po);
      return makeJson({ quotation: quote, purchaseOrder: po }, 201);
    }

    if (pathname === '/api/v1/procurement/grns') {
      if (!userHasModulePerm(currentUser, 'procurement:manage') && !userHasModulePerm(currentUser, 'inventory:write')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'GRN access denied');
      }
      if (method === 'GET') return makeJson(state.procurementGrns.filter((g) => g.tenant_id === activeTenantId));
      if (method === 'POST') {
        const po = state.purchaseOrders.find((p) => p.id === body.purchase_order_id && p.tenant_id === activeTenantId);
        if (!po) return makeJson({ error: 'NOT_FOUND', message: 'Purchase order not found' }, 404);
        const created = {
          id: `grn-${Date.now()}`,
          tenant_id: activeTenantId,
          grn_number: `GRN-2026-${String(state.procurementGrns.length + 1).padStart(4, '0')}`,
          purchase_order_id: po.id,
          supplier_id: po.supplier_id,
          received_qty: Number(body.received_qty ?? 100),
          material_id: String(body.material_id ?? 'rm-2'),
          status: 'RECEIVED',
          received_by: currentUser.username,
          created_at: new Date().toISOString(),
        };
        state.procurementGrns.unshift(created);
        po.status = 'RECEIVED';
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/procurement/inspections') {
      if (!userHasModulePerm(currentUser, 'procurement:manage') && !userHasModulePerm(currentUser, 'quality:inspect')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Incoming inspection denied');
      }
      if (method === 'GET') return makeJson(state.procurementInspections.filter((i) => i.tenant_id === activeTenantId));
      if (method === 'POST') {
        const grn = state.procurementGrns.find((g) => g.id === body.grn_id && g.tenant_id === activeTenantId);
        if (!grn) return makeJson({ error: 'NOT_FOUND', message: 'GRN not found' }, 404);
        const acceptedQty = Number(body.accepted_qty ?? grn.received_qty ?? 0);
        const rejectedQty = Number(body.rejected_qty ?? 0);
        const status = rejectedQty === 0 ? 'PASSED' : acceptedQty > 0 ? 'PARTIAL' : 'REJECTED';
        const created = {
          id: `insp-${Date.now()}`,
          tenant_id: activeTenantId,
          grn_id: grn.id,
          accepted_qty: acceptedQty,
          rejected_qty: rejectedQty,
          status,
          inspected_by: currentUser.username,
          created_at: new Date().toISOString(),
        };
        state.procurementInspections.unshift(created);
        if (acceptedQty > 0) {
          const matId = String(grn.material_id ?? 'rm-2');
          const stock = state.stockAvailability.find((s) => s.material_id === matId);
          if (stock) {
            stock.total_on_hand += acceptedQty;
            stock.total_available = Math.max(0, stock.total_on_hand - stock.total_reserved);
          }
          state.stockMovements.unshift({
            id: `mv-${Date.now()}`,
            tenant_id: activeTenantId,
            material_id: matId,
            movement_type: 'RECEIPT',
            quantity: acceptedQty,
            reference_no: String(grn.grn_number),
            created_at: new Date().toISOString(),
          });
        }
        grn.status = status === 'REJECTED' ? 'REJECTED' : 'INSPECTED';
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/procurement/invoices') {
      if (!userHasModulePerm(currentUser, 'procurement:manage') && !userHasModulePerm(currentUser, 'finance:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Supplier invoices denied');
      }
      if (method === 'GET') return makeJson(state.procurementInvoices.filter((inv) => inv.tenant_id === activeTenantId));
      if (method === 'POST') {
        const po = state.purchaseOrders.find((p) => p.id === body.purchase_order_id && p.tenant_id === activeTenantId);
        const grn = state.procurementGrns.find((g) => g.id === body.grn_id && g.tenant_id === activeTenantId);
        const invoiceAmount = Number(body.invoice_amount ?? 0);
        const matchStatus = po && grn && Math.abs(po.total_amount - invoiceAmount) < 0.01 ? 'MATCHED' : 'VARIANCE';
        const created = {
          id: `sinv-${Date.now()}`,
          tenant_id: activeTenantId,
          invoice_number: String(body.invoice_number ?? `SINV-${Date.now().toString().slice(-5)}`),
          purchase_order_id: po?.id ?? null,
          grn_id: grn?.id ?? null,
          invoice_amount: invoiceAmount,
          three_way_match_status: matchStatus,
          status: 'PENDING_APPROVAL',
          created_by_user_id: currentUser.id,
          created_at: new Date().toISOString(),
        };
        state.procurementInvoices.unshift(created);
        return makeJson(created, 201);
      }
    }

    const sinvApproveMatch = pathname.match(/^\/api\/v1\/procurement\/invoices\/([^/]+)\/approve$/);
    if (sinvApproveMatch && method === 'POST') {
      if (!userHasGranularPerm(currentUser, 'finance.invoice.approve')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Supplier invoice approval denied');
      }
      const sinv = state.procurementInvoices.find((i) => i.id === sinvApproveMatch[1] && i.tenant_id === activeTenantId);
      if (!sinv) return makeJson({ error: 'NOT_FOUND', message: 'Supplier invoice not found' }, 404);
      const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'INVOICE_APPROVAL', String(sinv.created_by_user_id ?? ''));
      if (sodError) return sodError;
      sinv.status = 'APPROVED';
      return makeJson(sinv);
    }

    // FINANCE + PAYMENT/JOURNAL MAKER-CHECKER
    if (pathname.startsWith('/api/v1/finance/')) {
      if (!userHasModulePerm(currentUser, 'finance:read')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', `Role ${effectiveRole} is not permitted to access Finance endpoints`);
      }

      if (pathname === '/api/v1/finance/summary' && method === 'GET') {
        if (effectiveRole === 'CUSTOMER') {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Customers cannot view company financial summary');
        }
        return makeJson({ total_receivables: 77250, total_payables: 42000, cash_balance: 318500, revenue_mtd: 485000, vat_payable: 7250, currency: 'AED' });
      }

      if (pathname === '/api/v1/finance/invoices') {
        if (method === 'GET') {
          let list = state.invoices.filter((inv) => inv.tenant_id === activeTenantId);
          if (effectiveRole === 'CUSTOMER' && currentUser.customer_id) {
            list = list.filter((inv) => inv.customer_id === currentUser.customer_id);
          }
          return makeJson(list);
        }
        if (method === 'POST') {
          if (!userHasGranularPerm(currentUser, 'finance.invoice.approve') && effectiveRole !== 'ACCOUNTANT') {
            return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Invoice creation denied');
          }
          const created = {
            id: `inv-${Date.now()}`,
            tenant_id: activeTenantId,
            invoice_no: `INV-2026-0${40 + state.invoices.length + 1}`,
            customer_id: String(body.customer_id ?? 'cust-1'),
            customer_name: String(body.customer_name ?? 'Al Noor Facades LLC'),
            issue_date: NOW.slice(0, 10),
            due_date: IN_14_DAYS,
            subtotal: Number(body.subtotal ?? 10000),
            vat_amount: Number(body.vat_amount ?? 500),
            total_amount: Number(body.total_amount ?? 10500),
            paid_amount: 0,
            balance_due: Number(body.total_amount ?? 10500),
            status: 'DRAFT',
            currency: 'AED',
          };
          state.invoices.unshift(created);
          return makeJson(created, 201);
        }
      }

      if (pathname === '/api/v1/finance/payments') {
        if (method === 'GET') {
          return makeJson(state.payments.filter((p) => p.tenant_id === activeTenantId));
        }
        if (method === 'POST') {
          if (!['ACCOUNTANT', 'FINANCE_MANAGER', 'COMPANY_OWNER', 'ADMIN'].includes(effectiveRole)) {
            return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Payment creation denied');
          }
          const created: MockPayment = {
            id: `pay-${Date.now()}`,
            tenant_id: activeTenantId,
            invoice_id: String(body.invoice_id ?? 'inv-1'),
            amount: Number(body.amount ?? 10000),
            currency: 'AED',
            status: 'PENDING_APPROVAL',
            created_by_user_id: currentUser.id,
            approved_by_user_id: null,
            created_at: new Date().toISOString(),
          };
          state.payments.unshift(created);
          return makeJson(created, 201);
        }
      }

      const payApproveMatch = pathname.match(/^\/api\/v1\/finance\/payments\/([^/]+)\/approve$/);
      if (payApproveMatch && method === 'POST') {
        if (!userHasGranularPerm(currentUser, 'finance.payment.approve')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Payment approval requires Finance Manager or Company Owner');
        }
        const payment = state.payments.find((p) => p.id === payApproveMatch[1] && p.tenant_id === activeTenantId);
        if (!payment) return makeJson({ error: 'NOT_FOUND', message: 'Payment not found' }, 404);
        const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'PAYMENT_APPROVE', payment.created_by_user_id);
        if (sodError) return sodError;
        payment.status = 'APPROVED';
        payment.approved_by_user_id = currentUser.id;
        recordAudit(currentUser, activeTenantId, method, pathname, 'ALLOWED', 'PAYMENT_APPROVED', payment.id);
        return makeJson(payment);
      }

      if (pathname === '/api/v1/finance/journals') {
        if (method === 'GET') {
          return makeJson(state.journals.filter((j) => j.tenant_id === activeTenantId));
        }
        if (method === 'POST') {
          if (!['ACCOUNTANT', 'FINANCE_MANAGER', 'COMPANY_OWNER', 'ADMIN'].includes(effectiveRole)) {
            return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Journal creation denied');
          }
          const lines = Array.isArray(body.lines) ? (body.lines as Array<{ account_code?: string; debit?: number; credit?: number }>) : [];
          const totalDebit = Number(lines.reduce((s, l) => s + Number(l.debit ?? 0), 0).toFixed(2));
          const totalCredit = Number(lines.reduce((s, l) => s + Number(l.credit ?? 0), 0).toFixed(2));
          if (lines.length < 2 || totalDebit <= 0 || Math.abs(totalDebit - totalCredit) > 0.001) {
            return makeJson(
              { error: 'UNBALANCED_JOURNAL', message: `Double-entry journal must balance (debit=${totalDebit}, credit=${totalCredit})` },
              400
            );
          }
          const created: MockJournal = {
            id: `jrn-${Date.now()}`,
            tenant_id: activeTenantId,
            reference: String(body.reference ?? `JRN-2026-${String(state.journals.length + 10).padStart(3, '0')}`),
            amount: totalDebit,
            status: 'DRAFT',
            created_by_user_id: currentUser.id,
            posted_by_user_id: null,
            created_at: new Date().toISOString(),
          };
          state.journals.unshift(created);
          return makeJson({ ...created, total_debit: totalDebit, total_credit: totalCredit, lines }, 201);
        }
      }

      const journalPostMatch = pathname.match(/^\/api\/v1\/finance\/journals\/([^/]+)\/post$/);
      if (journalPostMatch && method === 'POST') {
        if (!userHasGranularPerm(currentUser, 'finance.journal.post')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Journal posting requires Finance Manager or Company Owner');
        }
        const journal = state.journals.find((j) => j.id === journalPostMatch[1] && j.tenant_id === activeTenantId);
        if (!journal) return makeJson({ error: 'NOT_FOUND', message: 'Journal not found' }, 404);
        const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'JOURNAL_POST', journal.created_by_user_id);
        if (sodError) return sodError;
        journal.status = 'POSTED';
        journal.posted_by_user_id = currentUser.id;
        return makeJson(journal);
      }

      if (pathname === '/api/v1/finance/settings' && method === 'GET') {
        return makeJson({ currency: 'AED', vat_rate_pct: 5, fiscal_year_start: '01-01', trn_number: '100294857100003' });
      }
    }

    // QUALITY CONTROL + RELEASE MAKER-CHECKER
    if (pathname.startsWith('/api/v1/qc')) {
      if (!userHasModulePerm(currentUser, 'quality:inspect')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Quality control access denied');
      }
      const qcReleaseMatch = pathname.match(/^\/api\/v1\/qc\/inspections\/([^/]+)\/release$/);
      if (qcReleaseMatch && method === 'POST') {
        if (!userHasGranularPerm(currentUser, 'quality.inspection.release')) {
          return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'QC release requires Quality Manager');
        }
        const inspection = state.qcInspections.find((q) => q.id === qcReleaseMatch[1] && q.tenant_id === activeTenantId);
        if (!inspection) return makeJson({ error: 'NOT_FOUND', message: 'QC inspection not found' }, 404);
        const sodError = checkMakerChecker(currentUser, activeTenantId, method, pathname, 'QUALITY_RELEASE', inspection.created_by_user_id);
        if (sodError) return sodError;
        inspection.status = 'RELEASED';
        return makeJson(inspection);
      }
      if (pathname === '/api/v1/qc/rework' && method === 'GET') {
        return makeJson(state.reworkItems);
      }
      if (pathname === '/api/v1/qc/extensions/summary' && method === 'GET') {
        return makeJson({ total_inspections: 14, pass_rate_pct: 96.4, open_rework: 0, scrap_rate_pct: 1.2 });
      }
    }

    // SHIFT HANDOVERS & DOWNTIME
    if (pathname === '/api/v1/shift-handovers') {
      if (!isStationAllowedForUser(currentUser.role, currentUser.username)) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Shift handovers access denied');
      }
      if (method === 'GET') {
        return makeJson(state.shiftHandovers.filter((s) => s.tenant_id === activeTenantId));
      }
      if (method === 'POST') {
        const created = {
          id: `sh-${Date.now()}`,
          tenant_id: activeTenantId,
          shift_date: String(body.shift_date ?? NOW.slice(0, 10)),
          shift_name: String(body.shift_name ?? 'Shift Handover'),
          from_shift: String(body.from_shift ?? 'SHIFT_A'),
          to_shift: String(body.to_shift ?? 'SHIFT_B'),
          work_center_id: String(body.work_center_id ?? 'wc-1'),
          outgoing_notes: String(body.outgoing_notes ?? ''),
          incoming_notes: String(body.incoming_notes ?? ''),
          open_issues: String(body.open_issues ?? ''),
          safety_notes: String(body.safety_notes ?? ''),
          handed_over_by: currentUser.full_name,
          created_at: new Date().toISOString(),
        };
        state.shiftHandovers.unshift(created);
        return makeJson(created, 201);
      }
    }

    if (pathname === '/api/v1/work-centers/downtime' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'production:execute')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Work center downtime access denied');
      }
      return makeJson(state.downtimeLogs);
    }

    // GLASS CONFIGURATIONS
    if (pathname.startsWith('/api/v1/glass-configurations')) {
      if (!userHasModulePerm(currentUser, 'glass-engineering:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Glass configuration access denied');
      }
      if (pathname === '/api/v1/glass-configurations') {
        if (method === 'GET') {
          return makeJson(state.glassConfigurations.filter((c) => c.tenant_id === activeTenantId));
        }
        if (method === 'POST') {
          const layers = Array.isArray(body.layers) ? (body.layers as JsonObject[]) : [];
          const totalThickness = layers.reduce((sum, l) => sum + Number(l.thickness_mm ?? 0), 0);
          const created = {
            id: `gcfg-${Date.now()}`,
            tenant_id: activeTenantId,
            code: String(body.code ?? `GLS-${state.glassConfigurations.length + 1}`).toUpperCase(),
            name: String(body.name ?? 'Untitled Configuration'),
            description: body.description ? String(body.description) : null,
            glazing_type: String(body.glazing_type ?? 'DOUBLE'),
            shape: String(body.shape ?? 'RECTANGLE'),
            width_mm: Number(body.width_mm ?? 1200),
            height_mm: Number(body.height_mm ?? 2400),
            total_thickness_mm: Number(totalThickness.toFixed(2)),
            u_value_wm2k: String(body.glazing_type) === 'SINGLE' ? 5.6 : 1.18,
            acoustic_db: 34,
            light_transmission_pct: 72,
            shgc: 0.44,
            tempering_required: Boolean(body.tempering_required),
            heat_soak_required: Boolean(body.heat_soak_required),
            edge_process_type: String(body.edge_process_type ?? 'FLAT_POLISHED'),
            drilling_count: Number(body.drilling_count ?? 0),
            cutout_count: Number(body.cutout_count ?? 0),
            validation_status: 'PENDING',
            validation_issues: [],
            bom: [],
            routing: [],
            status: 'DRAFT',
            approved_by: null,
            approved_at: null,
            version: 1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
            layers: layers.map((l, idx) => ({
              id: `gl-${Date.now()}-${idx}`,
              layer_sequence: Number(l.layer_sequence ?? idx + 1),
              layer_type: String(l.layer_type ?? 'GLASS_PANE'),
              glass_type: l.glass_type ?? null,
              thickness_mm: Number(l.thickness_mm ?? 6),
              tint: l.tint ?? null,
              coating: l.coating ?? null,
              spacer_material: l.spacer_material ?? null,
              gas_fill: l.gas_fill ?? null,
              interlayer_type: l.interlayer_type ?? null,
            })),
          };
          state.glassConfigurations.unshift(created);
          return makeJson(created, 201);
        }
      }

      const cfgValidateMatch = pathname.match(/^\/api\/v1\/glass-configurations\/([^/]+)\/validate$/);
      if (cfgValidateMatch && method === 'POST') {
        const cfg = state.glassConfigurations.find((c) => c.id === cfgValidateMatch[1] && c.tenant_id === activeTenantId);
        if (!cfg) return makeJson({ error: 'NOT_FOUND', message: 'Glass configuration not found' }, 404);
        cfg.validation_status = 'VALID';
        cfg.validation_issues = [];
        if (cfg.status === 'DRAFT') cfg.status = 'VALIDATED';
        cfg.updated_at = new Date().toISOString();
        return makeJson({
          valid: true,
          validation_status: 'VALID',
          total_thickness_mm: Number(cfg.total_thickness_mm ?? 24),
          estimated_u_value_wm2k: Number(cfg.u_value_wm2k ?? 1.15),
          estimated_acoustic_db: Number(cfg.acoustic_db ?? 34),
          light_transmission_pct: Number(cfg.light_transmission_pct ?? 72),
          shgc: Number(cfg.shgc ?? 0.42),
          tempering_required: Boolean(cfg.tempering_required),
          heat_soak_required: Boolean(cfg.heat_soak_required),
          issues: [],
        });
      }

      const cfgBomMatch = pathname.match(/^\/api\/v1\/glass-configurations\/([^/]+)\/generate-bom-routing$/);
      if (cfgBomMatch && method === 'POST') {
        const cfg = state.glassConfigurations.find((c) => c.id === cfgBomMatch[1] && c.tenant_id === activeTenantId);
        if (!cfg) return makeJson({ error: 'NOT_FOUND', message: 'Glass configuration not found' }, 404);
        const areaSqm = Number(((Number(cfg.width_mm ?? 1200) * Number(cfg.height_mm ?? 2400)) / 1_000_000).toFixed(3));
        const perimeterM = Number((((Number(cfg.width_mm ?? 1200) + Number(cfg.height_mm ?? 2400)) * 2) / 1000).toFixed(3));
        const bom = [
          { line_no: 1, component_type: 'GLASS', material_code: 'GLS-PANE-OUTER', description: `${cfg.name} Outer Pane`, quantity: areaSqm, unit: 'm2', notes: 'Primary lite' },
          { line_no: 2, component_type: 'SEALANT', material_code: 'SLN-SIL-01', description: 'Secondary Structural Silicone', quantity: perimeterM, unit: 'lm', notes: 'Perimeter seal' },
        ];
        const routing = [
          { sequence: 10, stage: 'CUTTING', operation_code: 'OP-CUT', operation_name: 'CNC Glass Cutting', work_center_code: 'WC-CUT-01', qty_type: 'AREA_M2', setup_minutes: 5, run_minutes_per_unit: 1.5, estimated_minutes: Number((5 + areaSqm * 1.5).toFixed(1)), rate_per_unit: 12 },
          { sequence: 20, stage: 'GRINDING', operation_code: 'OP-EDG', operation_name: 'Edge Processing', work_center_code: 'WC-EDG-01', qty_type: 'PERIMETER_M', setup_minutes: 4, run_minutes_per_unit: 1.2, estimated_minutes: Number((4 + perimeterM * 1.2).toFixed(1)), rate_per_unit: 8.5 },
        ];
        cfg.bom = bom;
        cfg.routing = routing;
        cfg.updated_at = new Date().toISOString();
        return makeJson({ configuration_id: cfg.id, glazing_type: cfg.glazing_type, bom, routing });
      }

      const cfgApproveMatch = pathname.match(/^\/api\/v1\/glass-configurations\/([^/]+)\/approve$/);
      if (cfgApproveMatch && method === 'POST') {
        const cfg = state.glassConfigurations.find((c) => c.id === cfgApproveMatch[1] && c.tenant_id === activeTenantId);
        if (!cfg) return makeJson({ error: 'NOT_FOUND', message: 'Glass configuration not found' }, 404);
        cfg.status = 'APPROVED';
        cfg.validation_status = 'VALID';
        cfg.approved_by = currentUser.full_name;
        cfg.approved_at = new Date().toISOString();
        cfg.version += 1;
        return makeJson(cfg);
      }

      const cfgSingleMatch = pathname.match(/^\/api\/v1\/glass-configurations\/([^/]+)$/);
      if (cfgSingleMatch) {
        const cfg = state.glassConfigurations.find((c) => c.id === cfgSingleMatch[1] && c.tenant_id === activeTenantId);
        if (!cfg) return makeJson({ error: 'NOT_FOUND', message: 'Glass configuration not found' }, 404);
        if (method === 'GET') return makeJson(cfg);
        if (method === 'PUT') {
          const layers = Array.isArray(body.layers) ? (body.layers as JsonObject[]) : null;
          if (body.name) cfg.name = String(body.name);
          if (body.glazing_type) cfg.glazing_type = String(body.glazing_type);
          if (body.width_mm) cfg.width_mm = Number(body.width_mm);
          if (body.height_mm) cfg.height_mm = Number(body.height_mm);
          if (typeof body.tempering_required === 'boolean') cfg.tempering_required = body.tempering_required;
          if (typeof body.heat_soak_required === 'boolean') cfg.heat_soak_required = body.heat_soak_required;
          if (body.edge_process_type) cfg.edge_process_type = String(body.edge_process_type);
          if (layers) {
            cfg.layers = layers.map((l, idx) => ({
              id: `gl-${Date.now()}-${idx}`,
              layer_sequence: Number(l.layer_sequence ?? idx + 1),
              layer_type: String(l.layer_type ?? 'GLASS_PANE'),
              glass_type: l.glass_type ?? null,
              thickness_mm: Number(l.thickness_mm ?? 6),
              tint: l.tint ?? null,
              coating: l.coating ?? null,
              spacer_material: l.spacer_material ?? null,
              gas_fill: l.gas_fill ?? null,
              interlayer_type: l.interlayer_type ?? null,
            }));
            cfg.total_thickness_mm = Number(
              layers.reduce((sum, l) => sum + Number(l.thickness_mm ?? 0), 0).toFixed(2)
            );
          }
          cfg.version += 1;
          cfg.updated_at = new Date().toISOString();
          return makeJson(cfg);
        }
      }
    }

    // CUTTING OPTIMIZATION RUNS
    if (pathname.startsWith('/api/v1/cutting-optimizations')) {
      if (!userHasModulePerm(currentUser, 'production:execute')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Cutting optimization access denied');
      }
      if (pathname === '/api/v1/cutting-optimizations/runs') {
        if (method === 'GET') {
          return makeJson(state.cuttingOptimizationRuns.filter((r) => r.tenant_id === activeTenantId));
        }
        if (method === 'POST') {
          const sheetW = Number(body.sheet_width_mm ?? 6000);
          const sheetH = Number(body.sheet_height_mm ?? 3210);
          const parts = Array.isArray(body.parts) ? (body.parts as JsonObject[]) : [];
          const totalDemandArea = parts.reduce(
            (sum, p) => sum + (Number(p.width_mm ?? 0) * Number(p.height_mm ?? 0) * Number(p.quantity ?? 1)) / 1_000_000,
            0
          );
          const sheetArea = (sheetW * sheetH) / 1_000_000;
          const sheetsUsed = Math.max(1, Math.ceil(totalDemandArea / Math.max(0.1, sheetArea * 0.85)));
          const grossArea = sheetsUsed * sheetArea;
          const wasteArea = Math.max(0, grossArea - totalDemandArea);
          const wastePct = grossArea > 0 ? Number(((wasteArea / grossArea) * 100).toFixed(1)) : 0;
          const created = {
            id: `cor-${Date.now()}`,
            tenant_id: activeTenantId,
            name: String(body.name ?? 'Cutting Run'),
            description: body.description ? String(body.description) : null,
            engine_code: String(body.engine_code ?? 'MAXRECTS_GUILLOTINE'),
            algorithm_version: '2.1.0',
            sheet_width_mm: sheetW,
            sheet_height_mm: sheetH,
            sheet_thickness_mm: Number(body.sheet_thickness_mm ?? 6),
            glass_spec: String(body.glass_spec ?? '6 mm Clear Float'),
            pattern_count: sheetsUsed,
            total_sheets_used: sheetsUsed,
            total_waste_qty: Number(wasteArea.toFixed(2)),
            waste_percent: wastePct,
            optimization_score: Number(Math.max(0, 100 - wastePct).toFixed(1)),
            remnants_used_count: 0,
            remnants_created_count: body.create_offcut_remnants ? sheetsUsed : 0,
            status: 'COMPLETED',
            generated_at: new Date().toISOString(),
            completed_at: new Date().toISOString(),
            notes: null,
            sheets: [],
            unplaced_parts: [],
            created_remnant_ids: [],
            version: 1,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          state.cuttingOptimizationRuns.unshift(created);
          return makeJson(created, 201);
        }
      }

      const runMatchRemnants = pathname.match(/^\/api\/v1\/cutting-optimizations\/runs\/([^/]+)\/match-remnants$/);
      if (runMatchRemnants && method === 'POST') {
        const run = state.cuttingOptimizationRuns.find((r) => r.id === runMatchRemnants[1] && r.tenant_id === activeTenantId);
        if (!run) return makeJson({ error: 'NOT_FOUND', message: 'Optimization run not found' }, 404);
        const available = state.glassRemnants
          .filter((rem) => rem.tenant_id === activeTenantId && String(rem.status) === 'AVAILABLE')
          .slice(0, 2)
          .map((rem) => ({
            remnant_id: String(rem.id),
            remnant_code: String(rem.remnantCode ?? rem.code ?? rem.id),
            width_mm: Number(rem.widthMm ?? 1200),
            height_mm: Number(rem.heightMm ?? 900),
            area_sqm: Number(((Number(rem.widthMm ?? 1200) * Number(rem.heightMm ?? 900)) / 1_000_000).toFixed(2)),
            status: String(rem.status ?? 'AVAILABLE'),
            version: 1,
          }));
        const totalArea = available.reduce((s, r) => s + r.area_sqm, 0);
        return makeJson({
          run_id: run.id,
          applied: Boolean(body.apply),
          matched_remnants: available,
          total_matched_area_sqm: Number(totalArea.toFixed(2)),
        });
      }

      const runExportMatch = pathname.match(/^\/api\/v1\/cutting-optimizations\/runs\/([^/]+)\/export$/);
      if (runExportMatch && method === 'GET') {
        const run = state.cuttingOptimizationRuns.find((r) => r.id === runExportMatch[1] && r.tenant_id === activeTenantId);
        if (!run) return makeJson({ error: 'NOT_FOUND', message: 'Optimization run not found' }, 404);
        const format = (url.searchParams.get('format') || 'DXF').toUpperCase();
        const ext = format === 'GCODE' ? 'nc' : format.toLowerCase();
        const payload =
          format === 'CSV'
            ? `run_id,name,glass_spec,sheet_width_mm,sheet_height_mm,total_sheets_used\n${run.id},"${run.name}","${run.glass_spec}",${run.sheet_width_mm},${run.sheet_height_mm},${run.total_sheets_used}\n`
            : format === 'GCODE'
              ? `; Yasrah CNC Cutting Program — ${run.name}\nG21\nG90\nG00 X0 Y0\nM30\n`
              : `0\nSECTION\n2\nHEADER\n9\n$YASRAH_RUN\n1\n${run.id}\n0\nENDSEC\n0\nEOF\n`;
        return makeJson({
          export_id: `exp-${Date.now()}`,
          run_id: run.id,
          format,
          file_name: `${run.id}.${ext}`,
          content_type: format === 'CSV' ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8',
          checksum_sha256: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
          payload,
          exported_at: new Date().toISOString(),
        });
      }

      const runSingleMatch = pathname.match(/^\/api\/v1\/cutting-optimizations\/runs\/([^/]+)$/);
      if (runSingleMatch && method === 'GET') {
        const run = state.cuttingOptimizationRuns.find((r) => r.id === runSingleMatch[1] && r.tenant_id === activeTenantId);
        if (!run) return makeJson({ error: 'NOT_FOUND', message: 'Optimization run not found' }, 404);
        return makeJson(run);
      }
    }

    // GLASS 3D STUDIO
    if (pathname.startsWith('/api/glass3d/')) {
      if (!userHasModulePerm(currentUser, 'glass3d:view')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Glass 3D Studio access denied');
      }
      if (pathname === '/api/glass3d/categories' && method === 'GET') {
        return makeJson(state.glass3dCategories);
      }
      if (pathname === '/api/glass3d/models' && method === 'GET') {
        return makeJson(state.glass3dModels);
      }
      if (pathname.startsWith('/api/glass3d/configurations') && method === 'GET') {
        return makeJson([]);
      }
    }

    // PACKING BALANCES & PLANNING
    if (pathname.endsWith('/packable-balance') || pathname.endsWith('/balance')) {
      if (!userHasModulePerm(currentUser, 'inventory:write') && !userHasModulePerm(currentUser, 'production:execute')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Packing balance access denied');
      }
      return makeJson({ qc_approved: 30, total_packed: 10, packable_balance: 20 });
    }

    if (pathname === '/api/v1/planning/capacity' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'production:execute')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Planning capacity access denied');
      }
      return makeJson({ utilization_pct: 78, available_hours: 160, scheduled_hours: 125, work_centers: state.workCenters });
    }

    // AUDIT LOGS (Tenant Auditor / Owner / Admin)
    if (pathname === '/api/v1/audit/logs' && method === 'GET') {
      if (!userHasModulePerm(currentUser, 'reporting:view') && !userHasModulePerm(currentUser, 'organization:manage')) {
        return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', 'Audit log access denied');
      }
      return makeJson({ items: state.auditLogs.filter((l) => l.tenant_id === activeTenantId), total: state.auditLogs.length });
    }

    // DENY-BY-DEFAULT FOR UNRECOGNIZED MUTATIONS; SCOPED READ FALLBACK ONLY FOR KNOWN DASHBOARD/PREVIEW ENDPOINTS
    if (method === 'GET') {
      const singularEndpoints = ['/summary', '/details', '/settings', '/health', '/capacity', '/valuation', '/vat-return', '/trial-balance', '/profit-and-loss', '/balance-sheet', '/cash-flow'];
      const isSingular = singularEndpoints.some((suffix) => pathname.endsWith(suffix));
      return makeJson(isSingular ? {} : []);
    }

    return deny(currentUser, activeTenantId, method, pathname, 403, 'FORBIDDEN', `Unsupported or unauthorized mutation on ${pathname}`);
  }

  return { handleRequest, state };
}

function readJsonBody(req: IncomingMessage): Promise<JsonObject> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        const parsed: unknown = JSON.parse(raw);
        resolve(typeof parsed === 'object' && parsed !== null ? (parsed as JsonObject) : {});
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

function createApiMiddleware() {
  const { handleRequest } = createMockApiHandler();

  return async (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const rawUrl = req.url ?? '';
    if (!rawUrl.startsWith('/api/')) {
      next();
      return;
    }

    const method = (req.method ?? 'GET').toUpperCase();
    const body = method === 'GET' || method === 'HEAD' ? {} : await readJsonBody(req);
    const headers: Record<string, string | undefined> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      headers[key] = Array.isArray(value) ? value[0] : value;
    }

    const result = await handleRequest({
      method,
      url: rawUrl,
      headers,
      body,
    });

    res.statusCode = result.status;
    for (const [k, v] of Object.entries(result.headers)) {
      res.setHeader(k, v);
    }
    res.end(JSON.stringify(result.body));
  };
}

export function mockApiPlugin(): Plugin {
  const middleware = createApiMiddleware();
  return {
    name: 'yasrah-in-memory-mock-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
