import crypto from 'node:crypto';
import {
  advanceBillingPeriod,
  calculateArr,
  calculateChurnRate,
  calculateOverage,
  calculateProration,
  calculateTaxAmount,
  calculateTrialConversionRate,
  evaluateCoupon,
  normalizeToMonthlyMrr,
  roundMoney,
  validateRefundAmount,
} from './src/modules/platform-admin/components/subscriptions/calculations';
import type {
  AuditEventV2,
  BillingProfileV2,
  BillingSettingsV2,
  CouponRedemptionV2,
  CouponV2,
  CurrencyMetricV2,
  DunningAttemptV2,
  DunningPolicyV2,
  GatewayTransactionV2,
  NotificationConfigV2,
  NotificationLogV2,
  OverviewKpiSnapshotV2,
  PaymentGatewayConfigV2,
  PlanDetailV2,
  PlanQuotaConfig,
  PlanVersionSnapshot,
  SubscriptionCreditNoteV2,
  SubscriptionInvoiceLine,
  SubscriptionInvoiceV2,
  SubscriptionPaymentV2,
  SubscriptionRefundV2,
  TaxConfigV2,
  UsageMeterRowV2,
  WebhookEventV2,
} from './src/modules/platform-admin/components/subscriptions/types';

export interface SubV2Actor {
  id: string;
  username: string;
  role: string;
  tenant_id: string;
  effectiveRole: string;
  isPlatform: boolean;
}

export interface SubV2Request {
  method: string;
  pathname: string;
  searchParams: URLSearchParams;
  headers: Record<string, string | undefined>;
  body: Record<string, unknown>;
  rawBody?: string;
  actor: SubV2Actor | null;
}

export interface SubV2Response {
  status: number;
  headers: Record<string, string>;
  body: unknown;
  rawBody?: string;
}

interface TenantSubRecord {
  tenant_id: string;
  plan_id: string;
  plan_code: string;
  plan_name: string;
  plan_version_id: string;
  plan_version_number: number;
  status: string;
  start_date: string;
  trial_end: string | null;
  billing_period_start: string;
  billing_period_end: string;
  renewal_date: string;
  auto_renew: boolean;
  cancel_at_period_end: boolean;
  scheduled_plan_code: string | null;
  scheduled_change_at: string | null;
  billing_cycle: string;
  currency: string;
  price_amount: number;
  max_users: number;
  valid_until: string;
  usable: boolean;
  cancelled_at: string | null;
  change_reason: string | null;
  coupon_code: string | null;
  had_trial: boolean;
  feature_overrides: Record<string, { enabled: boolean; expires_at?: string | null }>;
}

interface SubHistoryEntry {
  id: string;
  tenant_id: string;
  from_status: string | null;
  to_status: string;
  from_plan_code: string | null;
  to_plan_code: string | null;
  changed_by_username: string;
  reason: string | null;
  created_at: string;
}

interface BillingAttemptRecord {
  id: string;
  tenant_id: string;
  billing_period_key: string;
  invoice_id: string | null;
  attempt_number: number;
  status: string;
  executed_at: string;
}

interface UsageEventRecord {
  id: string;
  tenant_id: string;
  quota_code: string;
  quantity: number;
  period_key: string;
  idempotency_key: string;
  source_module: string;
  recorded_at: string;
}

const PORTAL_ALLOWED_ROLES = new Set([
  'ADMIN',
  'COMPANY_OWNER',
  'COMPANY_SUPER_ADMIN',
  'COMPANY_ADMIN',
  'TENANT_ADMIN',
  'TENANT_OWNER',
  'FINANCE_MANAGER',
  'FINANCE_ADMIN',
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_ADMIN',
]);

const PLATFORM_ADMIN_ROLES = new Set([
  'PLATFORM_SUPER_ADMIN',
  'PLATFORM_ADMIN',
  'PLATFORM_FINANCE_ADMIN',
  'PLATFORM_AUDITOR',
]);

const PERMANENT_FAILURE_CATEGORIES = new Set([
  'CARD_STOLEN',
  'FRAUD_SUSPECTED',
  'ACCOUNT_CLOSED',
  'PERMANENT_DECLINE',
]);

const LIFECYCLE_TRANSITIONS: Record<string, Set<string>> = {
  DRAFT: new Set(['PENDING_ACTIVATION', 'TRIAL', 'ACTIVE', 'CANCELLED']),
  PENDING_ACTIVATION: new Set(['TRIAL', 'ACTIVE', 'CANCELLED']),
  TRIAL: new Set(['ACTIVE', 'EXPIRED', 'CANCELLED', 'SUSPENDED']),
  ACTIVE: new Set(['PAST_DUE', 'GRACE_PERIOD', 'SUSPENDED', 'EXPIRED', 'CANCELLED', 'TRIAL']),
  PAST_DUE: new Set(['ACTIVE', 'GRACE_PERIOD', 'SUSPENDED', 'EXPIRED', 'CANCELLED']),
  GRACE_PERIOD: new Set(['ACTIVE', 'SUSPENDED', 'EXPIRED', 'CANCELLED']),
  SUSPENDED: new Set(['ACTIVE', 'CANCELLED', 'EXPIRED']),
  EXPIRED: new Set(['ACTIVE', 'CANCELLED']),
  CANCELLED: new Set(['ACTIVE']),
};

function makeJson(body: unknown, status = 200): SubV2Response {
  return { status, headers: { 'Content-Type': 'application/json' }, body };
}

function makeErr(status: number, code: string, detail: string): SubV2Response {
  return makeJson({ error: code, code, detail, message: detail }, status);
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

function getHeader(headers: Record<string, string | undefined>, name: string): string | undefined {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return undefined;
}

function maskSecrets(obj: unknown): string | null {
  if (obj === null || obj === undefined) return null;
  const sensitive = ['secret', 'api_key', 'apikey', 'password', 'token', 'cvv', 'card_number', 'pan'];
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
        out[k] = sensitive.some((s) => k.toLowerCase().includes(s)) ? '****MASKED****' : walk(val);
      }
      return out;
    }
    return v;
  };
  return JSON.stringify(walk(obj));
}

function buildMinimalPdf(title: string, lines: string[]): string {
  const safe = (s: string) => s.replace(/[()\\]/g, ' ').replace(/[^\x20-\x7E]/g, ' ');
  const contentLines = [
    'BT',
    '/F1 15 Tf',
    '50 780 Td',
    `(${safe(title)}) Tj`,
    '/F1 10 Tf',
    '0 -24 Td',
    ...lines.flatMap((line) => [`(${safe(line)}) Tj`, '0 -15 Td']),
    'ET',
  ].join('\n');
  const objs: string[] = [];
  objs.push('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj');
  objs.push('2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj');
  objs.push('3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj');
  objs.push('4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj');
  objs.push(`5 0 obj << /Length ${Buffer.byteLength(contentLines, 'utf8')} >> stream\n${contentLines}\nendstream endobj`);
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const o of objs) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${o}\n`;
  }
  const xrefPos = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return pdf;
}

export function signWebhookPayload(rawPayload: string, secret: string, format: 'stripe' | 'raw' = 'raw'): string {
  if (format === 'stripe') {
    const ts = Math.floor(Date.now() / 1000);
    const sig = crypto.createHmac('sha256', secret).update(`${ts}.${rawPayload}`).digest('hex');
    return `t=${ts},v1=${sig}`;
  }
  return crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
}

export function createSubscriptionV2Engine(opts?: {
  companies?: Array<{ id: string; name: string; contact_email?: string | null }>;
  sandboxWebhookSecrets?: Record<string, string>;
}) {
  const nowDate = new Date();
  const nowIso = nowDate.toISOString();
  const plusDays = (d: number, base = nowDate) => new Date(base.getTime() + d * 86_400_000).toISOString();
  const minusDays = (d: number, base = nowDate) => new Date(base.getTime() - d * 86_400_000).toISOString();

  let invoiceSeq = 10003;
  let creditNoteSeq = 5001;

  // Deterministic sandbox fallback secret only if env var unset (for interactive preview & sandbox webhook tests)
  const sandboxSecrets: Record<string, string> = {
    STRIPE: opts?.sandboxWebhookSecrets?.STRIPE ?? process.env.STRIPE_WEBHOOK_SECRET ?? 'whsec_sandbox_local_stripe_test',
    RAZORPAY: opts?.sandboxWebhookSecrets?.RAZORPAY ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? 'whsec_sandbox_local_razorpay_test',
  };

  const defaultStarterQuotas: PlanQuotaConfig[] = [
    { quota_code: 'USERS', quota_limit: 10, reset_period: 'NONE', soft_warning_pct: 80, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 },
    { quota_code: 'CRM_LEADS', quota_limit: 250, reset_period: 'MONTHLY', soft_warning_pct: 80, enforcement_policy: 'SOFT_WARN', overage_unit_price: 0 },
    { quota_code: 'SALES_ORDERS', quota_limit: 100, reset_period: 'MONTHLY', soft_warning_pct: 85, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 },
    { quota_code: 'PRODUCTION_ACTIVE_JOBS', quota_limit: 25, reset_period: 'NONE', soft_warning_pct: 80, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 },
    { quota_code: 'FINANCE_INVOICES', quota_limit: 150, reset_period: 'MONTHLY', soft_warning_pct: 85, enforcement_policy: 'OVERAGE_BILL', overage_unit_price: 2.5 },
  ];

  const defaultStandardQuotas: PlanQuotaConfig[] = [
    { quota_code: 'USERS', quota_limit: 50, reset_period: 'NONE', soft_warning_pct: 80, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 },
    { quota_code: 'CRM_LEADS', quota_limit: 2000, reset_period: 'MONTHLY', soft_warning_pct: 80, enforcement_policy: 'SOFT_WARN', overage_unit_price: 0 },
    { quota_code: 'SALES_ORDERS', quota_limit: 1000, reset_period: 'MONTHLY', soft_warning_pct: 85, enforcement_policy: 'OVERAGE_BILL', overage_unit_price: 1.5 },
    { quota_code: 'PRODUCTION_ACTIVE_JOBS', quota_limit: 200, reset_period: 'NONE', soft_warning_pct: 80, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 },
    { quota_code: 'FINANCE_INVOICES', quota_limit: 1500, reset_period: 'MONTHLY', soft_warning_pct: 85, enforcement_policy: 'OVERAGE_BILL', overage_unit_price: 1.0 },
  ];

  const defaultEnterpriseQuotas: PlanQuotaConfig[] = [
    { quota_code: 'USERS', quota_limit: null, reset_period: 'NONE', soft_warning_pct: 90, enforcement_policy: 'SOFT_WARN', overage_unit_price: 0 },
    { quota_code: 'CRM_LEADS', quota_limit: null, reset_period: 'NONE', soft_warning_pct: 90, enforcement_policy: 'SOFT_WARN', overage_unit_price: 0 },
    { quota_code: 'SALES_ORDERS', quota_limit: null, reset_period: 'NONE', soft_warning_pct: 90, enforcement_policy: 'SOFT_WARN', overage_unit_price: 0 },
    { quota_code: 'PRODUCTION_ACTIVE_JOBS', quota_limit: null, reset_period: 'NONE', soft_warning_pct: 90, enforcement_policy: 'SOFT_WARN', overage_unit_price: 0 },
    { quota_code: 'FINANCE_INVOICES', quota_limit: null, reset_period: 'NONE', soft_warning_pct: 90, enforcement_policy: 'SOFT_WARN', overage_unit_price: 0 },
  ];

  const makeInitialVersion = (
    planId: string,
    planCode: string,
    name: string,
    desc: string,
    price: number,
    currency: string,
    cycle: 'MONTHLY' | 'ANNUAL',
    features: string[],
    quotas: PlanQuotaConfig[]
  ): PlanVersionSnapshot => ({
    id: `pv-${planCode.toLowerCase()}-1`,
    plan_id: planId,
    plan_code: planCode,
    version_number: 1,
    status: 'PUBLISHED',
    name,
    description: desc,
    pricing_model: 'FLAT',
    billing_cycle: cycle,
    currency,
    price,
    setup_fee: 0,
    intro_price: null,
    intro_cycles: null,
    overage_rate: 0,
    tax_inclusive: false,
    trial_eligible: true,
    trial_days: 14,
    features_json: JSON.stringify(features),
    quotas_json: JSON.stringify(quotas),
    effective_from: minusDays(90),
    published_by_username: 'superadmin',
    change_summary: 'Initial commercial plan release v1',
    created_at: minusDays(90),
  });

  const starterFeatures = ['CRM', 'SALES', 'INVENTORY', 'PRODUCTION', 'SHOP_FLOOR_QR', 'REPORTS'];
  const standardFeatures = [...starterFeatures, 'PROCUREMENT', 'FINANCE', 'QUALITY', 'MAINTENANCE', 'WORKFLOW_AUTOMATION'];
  const enterpriseFeatures = [...standardFeatures, 'GLASS_3D_STUDIO', 'API_WEBHOOKS', 'MULTI_PLANT', 'ADVANCED_ANALYTICS'];

  const plans: PlanDetailV2[] = [
    {
      id: 'plan-starter',
      plan_code: 'STARTER',
      name: 'Starter Glass Workshop',
      description: 'Core CRM, Sales, Inventory, and Shop-Floor MES tracking for growing fabrication workshops.',
      tier: 'STARTER',
      pricing_model: 'FLAT',
      billing_cycle: 'MONTHLY',
      currency: 'AED',
      price: 1490,
      setup_fee: 0,
      intro_price: null,
      intro_cycles: null,
      overage_rate: 2.5,
      tax_inclusive: false,
      default_tax_code: 'AE-VAT-5',
      trial_eligible: true,
      trial_days: 14,
      publicly_visible: true,
      sort_order: 1,
      status: 'ACTIVE',
      version: 1,
      scheduled_price: null,
      scheduled_price_effective_at: null,
      feature_keys: starterFeatures,
      quotas: defaultStarterQuotas,
      active_subscriber_count: 0,
      versions: [makeInitialVersion('plan-starter', 'STARTER', 'Starter Glass Workshop', 'Core fabrication MES', 1490, 'AED', 'MONTHLY', starterFeatures, defaultStarterQuotas)],
    },
    {
      id: 'plan-standard',
      plan_code: 'STANDARD',
      name: 'Standard Commercial ERP',
      description: 'Full ERP + MES + Finance + Quality + Procurement suite for commercial glass processors.',
      tier: 'STANDARD',
      pricing_model: 'FLAT',
      billing_cycle: 'MONTHLY',
      currency: 'AED',
      price: 3990,
      setup_fee: 500,
      intro_price: null,
      intro_cycles: null,
      overage_rate: 1.5,
      tax_inclusive: false,
      default_tax_code: 'AE-VAT-5',
      trial_eligible: true,
      trial_days: 14,
      publicly_visible: true,
      sort_order: 2,
      status: 'ACTIVE',
      version: 1,
      scheduled_price: null,
      scheduled_price_effective_at: null,
      feature_keys: standardFeatures,
      quotas: defaultStandardQuotas,
      active_subscriber_count: 1,
      versions: [makeInitialVersion('plan-standard', 'STANDARD', 'Standard Commercial ERP', 'Full commercial ERP & MES', 3990, 'AED', 'MONTHLY', standardFeatures, defaultStandardQuotas)],
    },
    {
      id: 'plan-enterprise',
      plan_code: 'ENTERPRISE',
      name: 'Enterprise Multi-Plant',
      description: 'Unlimited capacity, 3D Glass Studio, multi-plant controls, dedicated SLA, and webhook APIs.',
      tier: 'ENTERPRISE',
      pricing_model: 'FLAT',
      billing_cycle: 'MONTHLY',
      currency: 'AED',
      price: 8990,
      setup_fee: 0,
      intro_price: null,
      intro_cycles: null,
      overage_rate: 0,
      tax_inclusive: false,
      default_tax_code: 'AE-VAT-5',
      trial_eligible: true,
      trial_days: 14,
      publicly_visible: true,
      sort_order: 3,
      status: 'ACTIVE',
      version: 1,
      scheduled_price: null,
      scheduled_price_effective_at: null,
      feature_keys: enterpriseFeatures,
      quotas: defaultEnterpriseQuotas,
      active_subscriber_count: 1,
      versions: [makeInitialVersion('plan-enterprise', 'ENTERPRISE', 'Enterprise Multi-Plant', 'Unlimited multi-plant ERP/MES', 8990, 'AED', 'MONTHLY', enterpriseFeatures, defaultEnterpriseQuotas)],
    },
  ];

  const subscriptions = new Map<string, TenantSubRecord>([
    [
      'tenant-yasrah-001',
      {
        tenant_id: 'tenant-yasrah-001',
        plan_id: 'plan-enterprise',
        plan_code: 'ENTERPRISE',
        plan_name: 'Enterprise Multi-Plant',
        plan_version_id: 'pv-enterprise-1',
        plan_version_number: 1,
        status: 'ACTIVE',
        start_date: minusDays(60),
        trial_end: null,
        billing_period_start: minusDays(10),
        billing_period_end: plusDays(20),
        renewal_date: plusDays(20),
        auto_renew: true,
        cancel_at_period_end: false,
        scheduled_plan_code: null,
        scheduled_change_at: null,
        billing_cycle: 'MONTHLY',
        currency: 'AED',
        price_amount: 8990,
        max_users: 0,
        valid_until: plusDays(20),
        usable: true,
        cancelled_at: null,
        change_reason: 'Initial enterprise contract',
        coupon_code: null,
        had_trial: false,
        feature_overrides: {},
      },
    ],
    [
      'tenant-horizon-002',
      {
        tenant_id: 'tenant-horizon-002',
        plan_id: 'plan-standard',
        plan_code: 'STANDARD',
        plan_name: 'Standard Commercial ERP',
        plan_version_id: 'pv-standard-1',
        plan_version_number: 1,
        status: 'TRIAL',
        start_date: minusDays(6),
        trial_end: plusDays(8),
        billing_period_start: minusDays(6),
        billing_period_end: plusDays(8),
        renewal_date: plusDays(8),
        auto_renew: false,
        cancel_at_period_end: false,
        scheduled_plan_code: null,
        scheduled_change_at: null,
        billing_cycle: 'MONTHLY',
        currency: 'AED',
        price_amount: 3990,
        max_users: 50,
        valid_until: plusDays(8),
        usable: true,
        cancelled_at: null,
        change_reason: '14-day commercial evaluation trial',
        coupon_code: null,
        had_trial: true,
        feature_overrides: {},
      },
    ],
  ]);

  const billingProfiles = new Map<string, BillingProfileV2>([
    [
      'tenant-yasrah-001',
      {
        id: 'bp-001',
        tenant_id: 'tenant-yasrah-001',
        legal_name: 'Yasrah Architectural Glass Industries LLC',
        billing_email: 'finance@yasrahglass.example',
        billing_contact_name: 'Tariq Al Mansoori',
        billing_phone: '+971-4-555-0190',
        address_line1: 'Plot 412, Dubai Industrial City',
        address_line2: 'Phase 2, Glass Processing Zone',
        city: 'Dubai',
        state_region: 'Dubai',
        postal_code: '500001',
        country_code: 'AE',
        tax_id: 'TRN-100293847500003',
        tax_exempt: false,
        tax_exemption_reason: null,
        preferred_currency: 'AED',
        invoice_delivery_pref: 'EMAIL_PDF',
        payment_terms_days: 14,
        gateway_customer_ref: 'cus_yasrah_live001',
        payment_method_brand: 'VISA',
        payment_method_last4: '4242',
        payment_method_exp: '09/2028',
      },
    ],
    [
      'tenant-horizon-002',
      {
        id: 'bp-002',
        tenant_id: 'tenant-horizon-002',
        legal_name: 'Horizon Glazing & Facades LLC',
        billing_email: 'accounts@horizonglazing.example',
        billing_contact_name: 'Nadia Haddad',
        billing_phone: '+971-2-555-0144',
        address_line1: 'ICAD III, Sector 14',
        address_line2: null,
        city: 'Abu Dhabi',
        state_region: 'Abu Dhabi',
        postal_code: '112233',
        country_code: 'AE',
        tax_id: 'TRN-100991122300003',
        tax_exempt: false,
        tax_exemption_reason: null,
        preferred_currency: 'AED',
        invoice_delivery_pref: 'EMAIL_PDF',
        payment_terms_days: 14,
        gateway_customer_ref: null,
        payment_method_brand: null,
        payment_method_last4: null,
        payment_method_exp: null,
      },
    ],
  ]);

  const taxConfigs: TaxConfigV2[] = [
    {
      id: 'tax-ae-5',
      tax_code: 'AE-VAT-5',
      name: 'UAE Standard VAT (5%)',
      jurisdiction_country: 'AE',
      jurisdiction_region: null,
      category: 'SAAS_SUBSCRIPTION',
      rate_pct: 5,
      inclusive: false,
      components_json: JSON.stringify([{ name: 'UAE VAT', rate_pct: 5 }]),
      registration_number: 'TRN-100492817400003',
      active: true,
    },
    {
      id: 'tax-sa-15',
      tax_code: 'SA-VAT-15',
      name: 'Saudi Arabia VAT (15%)',
      jurisdiction_country: 'SA',
      jurisdiction_region: null,
      category: 'SAAS_SUBSCRIPTION',
      rate_pct: 15,
      inclusive: false,
      components_json: JSON.stringify([{ name: 'KSA VAT', rate_pct: 15 }]),
      registration_number: 'VAT-300492817400003',
      active: true,
    },
    {
      id: 'tax-in-18',
      tax_code: 'IN-GST-18',
      name: 'India GST (18% CGST+SGST)',
      jurisdiction_country: 'IN',
      jurisdiction_region: 'MH',
      category: 'SAAS_SUBSCRIPTION',
      rate_pct: 18,
      inclusive: false,
      components_json: JSON.stringify([
        { name: 'CGST', rate_pct: 9 },
        { name: 'SGST', rate_pct: 9 },
      ]),
      registration_number: '27AAACY1234F1Z5',
      active: true,
    },
    {
      id: 'tax-zero',
      tax_code: 'ZERO-EXEMPT',
      name: 'Zero-Rated / Tax Exempt',
      jurisdiction_country: 'GLOBAL',
      jurisdiction_region: null,
      category: 'EXEMPT',
      rate_pct: 0,
      inclusive: false,
      components_json: '[]',
      registration_number: null,
      active: true,
    },
  ];

  const coupons: CouponV2[] = [
    {
      id: 'cpn-launch20',
      code: 'LAUNCH20',
      name: '20% Commercial Launch Discount',
      description: '20% off first commercial subscription invoice for Standard or Enterprise.',
      discount_type: 'PERCENTAGE',
      discount_value: 20,
      currency: null,
      applies_to: 'FIRST_INVOICE',
      duration_months: 1,
      applicable_plan_codes_json: JSON.stringify(['STANDARD', 'ENTERPRISE']),
      restricted_tenant_id: null,
      max_redemptions: 100,
      current_redemptions: 1,
      min_purchase_amount: 1000,
      stackable: false,
      valid_from: minusDays(60),
      valid_until: plusDays(180),
      status: 'ACTIVE',
    },
    {
      id: 'cpn-flat500',
      code: 'GLASS500',
      name: 'AED 500 Fixed Credit',
      description: 'Flat AED 500 discount on qualifying renewals.',
      discount_type: 'FIXED_AMOUNT',
      discount_value: 500,
      currency: 'AED',
      applies_to: 'RENEWAL',
      duration_months: 1,
      applicable_plan_codes_json: '[]',
      restricted_tenant_id: null,
      max_redemptions: 50,
      current_redemptions: 0,
      min_purchase_amount: 1400,
      stackable: false,
      valid_from: minusDays(30),
      valid_until: plusDays(90),
      status: 'ACTIVE',
    },
  ];

  const couponRedemptions: CouponRedemptionV2[] = [];

  const invoices: SubscriptionInvoiceV2[] = [
    {
      id: 'inv-seed-001',
      tenant_id: 'tenant-yasrah-001',
      invoice_number: 'INV-2026-010001',
      invoice_type: 'RECURRING',
      status: 'PAID',
      plan_code: 'ENTERPRISE',
      plan_version_number: 1,
      billing_period_start: minusDays(40),
      billing_period_end: minusDays(10),
      issue_date: minusDays(40),
      due_date: minusDays(26),
      finalized_at: minusDays(40),
      paid_at: minusDays(39),
      voided_at: null,
      currency: 'AED',
      subtotal: 8990,
      discount_total: 0,
      tax_total: 449.5,
      total_amount: 9439.5,
      amount_paid: 9439.5,
      amount_due: 0,
      coupon_code: null,
      tax_code: 'AE-VAT-5',
      tax_breakdown_json: JSON.stringify([{ name: 'UAE VAT', rate_pct: 5, amount: 449.5 }]),
      billing_snapshot_json: JSON.stringify({ seller_name: 'Yasrah Enterprise Technologies LLC', buyer_name: 'Yasrah Architectural Glass Industries LLC' }),
      idempotency_key: 'seed-inv-001',
      notes: 'Monthly Enterprise Multi-Plant subscription',
      lines: [
        {
          id: 'invl-001',
          invoice_id: 'inv-seed-001',
          line_type: 'SUBSCRIPTION',
          description: 'Enterprise Multi-Plant (v1) — Monthly',
          quantity: 1,
          unit_price: 8990,
          discount_amount: 0,
          tax_amount: 449.5,
          line_total: 8990,
        },
      ],
    },
    {
      id: 'inv-seed-002',
      tenant_id: 'tenant-yasrah-001',
      invoice_number: 'INV-2026-010002',
      invoice_type: 'RECURRING',
      status: 'PAID',
      plan_code: 'ENTERPRISE',
      plan_version_number: 1,
      billing_period_start: minusDays(10),
      billing_period_end: plusDays(20),
      issue_date: minusDays(10),
      due_date: plusDays(4),
      finalized_at: minusDays(10),
      paid_at: minusDays(9),
      voided_at: null,
      currency: 'AED',
      subtotal: 8990,
      discount_total: 0,
      tax_total: 449.5,
      total_amount: 9439.5,
      amount_paid: 9439.5,
      amount_due: 0,
      coupon_code: null,
      tax_code: 'AE-VAT-5',
      tax_breakdown_json: JSON.stringify([{ name: 'UAE VAT', rate_pct: 5, amount: 449.5 }]),
      billing_snapshot_json: JSON.stringify({ seller_name: 'Yasrah Enterprise Technologies LLC', buyer_name: 'Yasrah Architectural Glass Industries LLC' }),
      idempotency_key: 'seed-inv-002',
      notes: 'Current cycle Enterprise Multi-Plant subscription',
      lines: [
        {
          id: 'invl-002',
          invoice_id: 'inv-seed-002',
          line_type: 'SUBSCRIPTION',
          description: 'Enterprise Multi-Plant (v1) — Monthly',
          quantity: 1,
          unit_price: 8990,
          discount_amount: 0,
          tax_amount: 449.5,
          line_total: 8990,
        },
      ],
    },
  ];

  const creditNotes: SubscriptionCreditNoteV2[] = [];

  const payments: SubscriptionPaymentV2[] = [
    {
      id: 'pay-seed-001',
      tenant_id: 'tenant-yasrah-001',
      invoice_id: 'inv-seed-001',
      payment_ref: 'PAY-9439A001',
      amount: 9439.5,
      refunded_amount: 0,
      currency: 'AED',
      gateway: 'STRIPE',
      payment_method: 'CARD',
      payment_source: 'GATEWAY_VERIFIED',
      gateway_tx_ref: 'pi_3QaSeed001',
      status: 'CAPTURED',
      reconciliation_status: 'RECONCILED',
      failure_category: null,
      failure_reason: null,
      created_at: minusDays(39),
    },
    {
      id: 'pay-seed-002',
      tenant_id: 'tenant-yasrah-001',
      invoice_id: 'inv-seed-002',
      payment_ref: 'PAY-9439A002',
      amount: 9439.5,
      refunded_amount: 0,
      currency: 'AED',
      gateway: 'STRIPE',
      payment_method: 'CARD',
      payment_source: 'GATEWAY_VERIFIED',
      gateway_tx_ref: 'pi_3QaSeed002',
      status: 'CAPTURED',
      reconciliation_status: 'RECONCILED',
      failure_category: null,
      failure_reason: null,
      created_at: minusDays(9),
    },
  ];

  const refunds: SubscriptionRefundV2[] = [];

  const gateways: PaymentGatewayConfigV2[] = [
    {
      id: 'gw-stripe',
      provider: 'STRIPE',
      display_name: 'Stripe Billing Gateway',
      mode: 'SANDBOX',
      enabled: true,
      supported_currencies_json: JSON.stringify(['AED', 'USD', 'EUR', 'GBP', 'SAR']),
      supported_intervals_json: JSON.stringify(['MONTHLY', 'QUARTERLY', 'HALF_YEARLY', 'ANNUAL']),
      public_key_hint: 'pk_test_****92a4',
      secret_env_var: 'STRIPE_SECRET_KEY',
      secret_configured: Boolean(process.env.STRIPE_SECRET_KEY),
      webhook_secret_env_var: 'STRIPE_WEBHOOK_SECRET',
      webhook_secret_configured: Boolean(process.env.STRIPE_WEBHOOK_SECRET),
      webhook_endpoint_path: '/api/v1/subscriptions/webhooks/stripe',
      last_tested_at: minusDays(1),
      last_test_status: 'OK',
    },
    {
      id: 'gw-razorpay',
      provider: 'RAZORPAY',
      display_name: 'Razorpay Subscriptions Gateway',
      mode: 'SANDBOX',
      enabled: false,
      supported_currencies_json: JSON.stringify(['INR', 'AED', 'USD']),
      supported_intervals_json: JSON.stringify(['MONTHLY', 'QUARTERLY', 'ANNUAL']),
      public_key_hint: 'rzp_test_****41b0',
      secret_env_var: 'RAZORPAY_KEY_SECRET',
      secret_configured: Boolean(process.env.RAZORPAY_KEY_SECRET),
      webhook_secret_env_var: 'RAZORPAY_WEBHOOK_SECRET',
      webhook_secret_configured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
      webhook_endpoint_path: '/api/v1/subscriptions/webhooks/razorpay',
      last_tested_at: null,
      last_test_status: null,
    },
  ];

  const gatewayTransactions: GatewayTransactionV2[] = [
    {
      id: 'gwtx-001',
      tenant_id: 'tenant-yasrah-001',
      provider: 'STRIPE',
      operation: 'CHARGE_CAPTURE',
      external_tx_id: 'pi_3QaSeed002',
      session_id: 'cs_test_seed002',
      invoice_id: 'inv-seed-002',
      amount: 9439.5,
      currency: 'AED',
      status: 'SUCCEEDED',
      created_at: minusDays(9),
    },
  ];

  const webhookEvents: WebhookEventV2[] = [];

  let dunningPolicy: DunningPolicyV2 = {
    id: 'dp-default',
    policy_code: 'DEFAULT',
    name: 'Standard SaaS Recovery Policy',
    retry_intervals_days_json: '[1,3,7]',
    max_retries: 3,
    grace_period_days: 7,
    final_action: 'SUSPEND',
    stop_on_permanent_failure: true,
    active: true,
  };

  const dunningAttempts: DunningAttemptV2[] = [];
  const billingAttempts: BillingAttemptRecord[] = [];
  const usageEvents: UsageEventRecord[] = [];

  const liveUsageSeed: Record<string, Record<string, number>> = {
    'tenant-yasrah-001': {
      USERS: 18,
      CRM_LEADS: 142,
      SALES_ORDERS: 64,
      PRODUCTION_ACTIVE_JOBS: 19,
      FINANCE_INVOICES: 118,
    },
    'tenant-horizon-002': {
      USERS: 12,
      CRM_LEADS: 88,
      SALES_ORDERS: 31,
      PRODUCTION_ACTIVE_JOBS: 9,
      FINANCE_INVOICES: 44,
    },
  };

  const notificationConfigs: NotificationConfigV2[] = [
    { id: 'nc-1', event_code: 'SUBSCRIPTION_PROVISIONED', name: 'Subscription Provisioned', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Welcome — {{plan_name}} Active', body_template: 'Your {{plan_name}} subscription is now active.' },
    { id: 'nc-2', event_code: 'TRIAL_STARTED', name: 'Trial Started', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Your Trial Has Started', body_template: 'Trial ends on {{trial_end}}.' },
    { id: 'nc-3', event_code: 'TRIAL_NEARING_EXPIRY', name: 'Trial Nearing Expiry', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 3, subject_template: 'Trial Expiring Soon', body_template: 'Add a payment method before {{trial_end}}.' },
    { id: 'nc-4', event_code: 'TRIAL_EXPIRED', name: 'Trial Expired', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Trial Expired', body_template: 'Your trial period has ended.' },
    { id: 'nc-5', event_code: 'PAYMENT_SUCCESSFUL', name: 'Payment Successful', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Payment Receipt {{payment_ref}}', body_template: 'Received {{currency}} {{amount}}.' },
    { id: 'nc-6', event_code: 'PAYMENT_FAILED', name: 'Payment Failed', enabled: true, recipient_rule: 'BILLING_AND_ADMIN', reminder_offset_days: 0, subject_template: 'Action Required: Payment Failed', body_template: 'Payment failed for invoice {{invoice_number}}.' },
    { id: 'nc-7', event_code: 'INVOICE_GENERATED', name: 'Invoice Generated', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'New Invoice {{invoice_number}}', body_template: 'Invoice {{invoice_number}} for {{currency}} {{total}} is issued.' },
    { id: 'nc-8', event_code: 'INVOICE_DUE', name: 'Invoice Due Soon', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 3, subject_template: 'Invoice {{invoice_number}} Due Soon', body_template: 'Due on {{due_date}}.' },
    { id: 'nc-9', event_code: 'INVOICE_OVERDUE', name: 'Invoice Overdue', enabled: true, recipient_rule: 'BILLING_AND_ADMIN', reminder_offset_days: 1, subject_template: 'Overdue Notice: {{invoice_number}}', body_template: 'Invoice {{invoice_number}} is past due.' },
    { id: 'nc-10', event_code: 'RENEWAL_APPROACHING', name: 'Renewal Approaching', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 7, subject_template: 'Upcoming Renewal', body_template: 'Renews on {{renewal_date}}.' },
    { id: 'nc-11', event_code: 'RENEWAL_SUCCESSFUL', name: 'Renewal Successful', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Subscription Renewed', body_template: 'Renewed for next billing period.' },
    { id: 'nc-12', event_code: 'RENEWAL_FAILED', name: 'Renewal Failed', enabled: true, recipient_rule: 'BILLING_AND_ADMIN', reminder_offset_days: 0, subject_template: 'Renewal Failed — Retry Scheduled', body_template: 'Automatic renewal failed.' },
    { id: 'nc-13', event_code: 'SUBSCRIPTION_UPGRADED', name: 'Subscription Upgraded', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Plan Upgraded to {{plan_name}}', body_template: 'New entitlements are active.' },
    { id: 'nc-14', event_code: 'SUBSCRIPTION_DOWNGRADED', name: 'Subscription Downgraded', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Plan Downgrade Confirmed', body_template: 'Plan change recorded.' },
    { id: 'nc-15', event_code: 'SUBSCRIPTION_SUSPENDED', name: 'Subscription Suspended', enabled: true, recipient_rule: 'BILLING_AND_ADMIN', reminder_offset_days: 0, subject_template: 'Subscription Suspended', body_template: 'Access suspended due to billing status.' },
    { id: 'nc-16', event_code: 'SUBSCRIPTION_REACTIVATED', name: 'Subscription Reactivated', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Subscription Reactivated', body_template: 'Workspace access restored.' },
    { id: 'nc-17', event_code: 'SUBSCRIPTION_CANCELLED', name: 'Subscription Cancelled', enabled: true, recipient_rule: 'BILLING_AND_ADMIN', reminder_offset_days: 0, subject_template: 'Subscription Cancelled', body_template: 'Cancellation processed.' },
    { id: 'nc-18', event_code: 'REFUND_PROCESSED', name: 'Refund Processed', enabled: true, recipient_rule: 'BILLING_CONTACT', reminder_offset_days: 0, subject_template: 'Refund Confirmation {{refund_ref}}', body_template: 'Refund of {{currency}} {{amount}} issued.' },
    { id: 'nc-19', event_code: 'QUOTA_NEARING_LIMIT', name: 'Quota Nearing Limit', enabled: true, recipient_rule: 'TENANT_ADMIN', reminder_offset_days: 0, subject_template: 'Usage Warning: {{quota_code}}', body_template: 'Approaching configured quota limit.' },
    { id: 'nc-20', event_code: 'QUOTA_EXCEEDED', name: 'Quota Exceeded', enabled: true, recipient_rule: 'TENANT_ADMIN', reminder_offset_days: 0, subject_template: 'Quota Limit Reached: {{quota_code}}', body_template: 'Upgrade to unlock capacity.' },
  ];

  const notificationLogs: NotificationLogV2[] = [
    {
      id: 'nlog-001',
      tenant_id: 'tenant-yasrah-001',
      event_code: 'PAYMENT_SUCCESSFUL',
      dedup_key: 'pay:PAY-9439A002',
      recipient_email: 'finance@yasrahglass.example',
      subject: 'Payment Receipt PAY-9439A002',
      status: 'SENT',
      attempt_count: 1,
      error_message: null,
      created_at: minusDays(9),
    },
  ];

  let billingSettings: BillingSettingsV2 = {
    id: 'DEFAULT',
    invoice_prefix: 'INV',
    credit_note_prefix: 'CN',
    default_currency: 'AED',
    default_payment_terms_days: 14,
    default_trial_days: 14,
    trial_expiry_policy: 'EXPIRE',
    prevent_repeat_trials: true,
    billing_grace_days: 7,
    billing_timezone: 'UTC',
    auto_finalize_invoices: true,
    allow_tenant_self_upgrade: true,
    allow_tenant_self_downgrade: true,
    allow_tenant_self_cancel: true,
    legal_entity_name: 'Yasrah Enterprise Technologies LLC',
    legal_entity_address: 'Dubai Industrial City, Dubai, UAE',
    legal_tax_id: 'TRN-100492817400003',
  };

  const history: SubHistoryEntry[] = [
    {
      id: 'hist-001',
      tenant_id: 'tenant-yasrah-001',
      from_status: null,
      to_status: 'ACTIVE',
      from_plan_code: null,
      to_plan_code: 'ENTERPRISE',
      changed_by_username: 'superadmin',
      reason: 'Initial enterprise contract provisioned',
      created_at: minusDays(60),
    },
    {
      id: 'hist-002',
      tenant_id: 'tenant-horizon-002',
      from_status: null,
      to_status: 'TRIAL',
      from_plan_code: null,
      to_plan_code: 'STANDARD',
      changed_by_username: 'superadmin',
      reason: '14-day commercial evaluation trial',
      created_at: minusDays(6),
    },
  ];

  const auditEvents: AuditEventV2[] = [
    {
      id: 'aud-001',
      tenant_id: 'tenant-yasrah-001',
      actor_username: 'superadmin',
      actor_role: 'PLATFORM_SUPER_ADMIN',
      operation: 'SUBSCRIPTION_PROVISIONED',
      entity_type: 'TENANT_SUBSCRIPTION',
      entity_id: 'tenant-yasrah-001',
      before_json: null,
      after_json: JSON.stringify({ plan_code: 'ENTERPRISE', version: 1, status: 'ACTIVE' }),
      reason: 'Initial enterprise contract',
      created_at: minusDays(60),
    },
  ];

  function addAudit(
    tenantId: string | null,
    actor: SubV2Actor | null,
    operation: string,
    entityType: string,
    entityId: string | null,
    beforeState: unknown,
    afterState: unknown,
    reason?: string | null
  ) {
    auditEvents.unshift({
      id: uid('aud'),
      tenant_id: tenantId,
      actor_username: actor?.username ?? 'system',
      actor_role: actor?.effectiveRole ?? 'SYSTEM',
      operation,
      entity_type: entityType,
      entity_id: entityId,
      before_json: maskSecrets(beforeState),
      after_json: maskSecrets(afterState),
      reason: reason ?? null,
      created_at: new Date().toISOString(),
    });
  }

  function addHistory(
    sub: TenantSubRecord,
    fromStatus: string | null,
    fromPlanCode: string | null,
    actorName: string,
    reason: string | null
  ) {
    history.unshift({
      id: uid('hist'),
      tenant_id: sub.tenant_id,
      from_status: fromStatus,
      to_status: sub.status,
      from_plan_code: fromPlanCode,
      to_plan_code: sub.plan_code,
      changed_by_username: actorName,
      reason,
      created_at: new Date().toISOString(),
    });
  }

  function dispatchNotification(tenantId: string, eventCode: string, dedupKey: string, vars: Record<string, string>) {
    const cfg = notificationConfigs.find((n) => n.event_code === eventCode);
    if (!cfg || !cfg.enabled) return;
    if (notificationLogs.some((l) => l.tenant_id === tenantId && l.dedup_key === dedupKey)) return;
    let subject = cfg.subject_template;
    for (const [k, v] of Object.entries(vars)) {
      subject = subject.split(`{{${k}}}`).join(v);
    }
    const email = billingProfiles.get(tenantId)?.billing_email ?? `billing@${tenantId}.example`;
    notificationLogs.unshift({
      id: uid('nlog'),
      tenant_id: tenantId,
      event_code: eventCode,
      dedup_key: dedupKey,
      recipient_email: email,
      subject,
      status: 'SENT',
      attempt_count: 1,
      error_message: null,
      created_at: new Date().toISOString(),
    });
  }

  function findPlan(planCode: string): PlanDetailV2 | undefined {
    return plans.find((p) => p.plan_code.toUpperCase() === planCode.trim().toUpperCase());
  }

  function resolvePinnedVersion(sub: TenantSubRecord): PlanVersionSnapshot | null {
    const plan = findPlan(sub.plan_code);
    if (!plan) return null;
    return (
      plan.versions.find((v) => v.id === sub.plan_version_id) ??
      plan.versions.find((v) => v.version_number === sub.plan_version_number) ??
      plan.versions[0] ??
      null
    );
  }

  function computeUsageRows(tenantId: string, periodKey?: string | null): UsageMeterRowV2[] {
    const sub = subscriptions.get(tenantId);
    if (!sub) return [];
    const pKey = periodKey || new Date().toISOString().slice(0, 7);
    const pinned = resolvePinnedVersion(sub);
    let quotas: PlanQuotaConfig[] = [];
    if (pinned) {
      try {
        quotas = JSON.parse(pinned.quotas_json) as PlanQuotaConfig[];
      } catch {
        quotas = [];
      }
    } else {
      quotas = findPlan(sub.plan_code)?.quotas ?? [];
    }

    const liveMap = liveUsageSeed[tenantId] ?? { USERS: 3, CRM_LEADS: 10, SALES_ORDERS: 4, PRODUCTION_ACTIVE_JOBS: 2, FINANCE_INVOICES: 5 };
    return quotas.map((q) => {
      const live = liveMap[q.quota_code] ?? 0;
      const metered = usageEvents
        .filter((e) => e.tenant_id === tenantId && e.quota_code === q.quota_code && e.period_key === pKey)
        .reduce((sum, e) => sum + e.quantity, 0);
      const total = live + metered;
      const pct = q.quota_limit && q.quota_limit > 0 ? Math.round((total / q.quota_limit) * 1000) / 10 : 0;
      const ov = calculateOverage({
        used: total,
        limit: q.quota_limit,
        enforcementPolicy: q.enforcement_policy,
        overageUnitPrice: q.overage_unit_price,
      });
      const alertState =
        q.quota_limit === null
          ? 'UNLIMITED'
          : total >= q.quota_limit
          ? 'EXCEEDED'
          : pct >= q.soft_warning_pct
          ? 'WARNING'
          : 'OK';
      return {
        quota_code: q.quota_code,
        live_usage: live,
        metered_events_usage: metered,
        total_usage: total,
        quota_limit: q.quota_limit,
        utilization_pct: pct,
        soft_warning_pct: q.soft_warning_pct,
        enforcement_policy: q.enforcement_policy,
        overage_units: ov.overageUnits,
        overage_unit_price: q.overage_unit_price,
        estimated_overage_charge: ov.estimatedCharge,
        alert_state: alertState,
      };
    });
  }

  function buildEntitlementSnapshot(tenantId: string) {
    const sub = subscriptions.get(tenantId);
    if (!sub) {
      return {
        tenant_id: tenantId,
        plan_code: null,
        plan_name: null,
        plan_version_number: null,
        status: null,
        trial_end: null,
        billing_period_end: null,
        features: [],
        entitled_features: [],
        feature_overrides: {},
        quotas: [],
      };
    }
    const pinned = resolvePinnedVersion(sub);
    let planFeatures: string[] = [];
    if (pinned) {
      try {
        planFeatures = JSON.parse(pinned.features_json) as string[];
      } catch {
        planFeatures = [];
      }
    } else {
      planFeatures = findPlan(sub.plan_code)?.feature_keys ?? [];
    }

    const usable = sub.status === 'ACTIVE' || sub.status === 'TRIAL';
    const effectiveFeatures = usable
      ? planFeatures.filter((fk) => {
          const ov = sub.feature_overrides[fk];
          if (!ov) return true;
          if (!ov.enabled) return false;
          if (ov.expires_at && new Date(ov.expires_at).getTime() < Date.now()) return false;
          return true;
        })
      : [];

    const usageRows = computeUsageRows(tenantId);
    return {
      tenant_id: tenantId,
      plan_code: sub.plan_code,
      plan_name: sub.plan_name,
      plan_version_number: sub.plan_version_number,
      status: sub.status,
      trial_end: sub.trial_end,
      billing_period_end: sub.billing_period_end,
      features: effectiveFeatures,
      entitled_features: effectiveFeatures,
      plan_features: planFeatures,
      feature_overrides: sub.feature_overrides,
      quotas: usageRows.map((u) => ({
        quota_code: u.quota_code,
        limit: u.quota_limit,
        used: u.total_usage,
        remaining: u.quota_limit === null ? null : Math.max(0, u.quota_limit - u.total_usage),
        unlimited: u.quota_limit === null,
        allowed: usable && (u.quota_limit === null || u.total_usage < u.quota_limit || u.enforcement_policy !== 'HARD_BLOCK'),
        enforcement_policy: u.enforcement_policy,
        soft_warning_pct: u.soft_warning_pct,
      })),
    };
  }

  function generateInvoiceInternal(params: {
    tenantId: string;
    invoiceType?: string;
    planCode?: string | null;
    planVersionNumber?: number;
    billingPeriodStart?: string;
    billingPeriodEnd?: string;
    currency?: string;
    couponCode?: string | null;
    taxCode?: string | null;
    idempotencyKey?: string | null;
    autoFinalize?: boolean;
    notes?: string | null;
    lines?: Array<{ line_type?: string; description: string; quantity: number; unit_price: number }>;
    actor: SubV2Actor | null;
  }): SubscriptionInvoiceV2 {
    if (params.idempotencyKey) {
      const existing = invoices.find(
        (i) => i.tenant_id === params.tenantId && i.idempotency_key === params.idempotencyKey
      );
      if (existing) return existing;
    }

    const sub = subscriptions.get(params.tenantId);
    const profile = billingProfiles.get(params.tenantId);
    const currency = (params.currency || sub?.currency || billingSettings.default_currency).toUpperCase();
    const rawLines =
      params.lines && params.lines.length > 0
        ? params.lines
        : [
            {
              line_type: 'SUBSCRIPTION',
              description: `${sub?.plan_name ?? params.planCode ?? 'Subscription'} (v${sub?.plan_version_number ?? 1})`,
              quantity: 1,
              unit_price: sub?.price_amount ?? 0,
            },
          ];

    const subtotal = roundMoney(rawLines.reduce((acc, l) => acc + roundMoney(l.quantity * l.unit_price), 0));

    let discountTotal = 0;
    let appliedCoupon: string | null = null;
    if (params.couponCode) {
      const cpn = coupons.find((c) => c.code.toUpperCase() === params.couponCode!.trim().toUpperCase()) ?? null;
      const cv = evaluateCoupon({
        coupon: cpn,
        subtotal,
        currency,
        planCode: params.planCode ?? sub?.plan_code ?? null,
        tenantId: params.tenantId,
      });
      if (!cv.valid) {
        throw new Error(`Coupon rejected: ${cv.reason}`);
      }
      discountTotal = cv.discount_amount;
      appliedCoupon = cpn!.code;
    }

    const netBeforeTax = roundMoney(Math.max(0, subtotal - discountTotal));
    const taxCfg =
      (params.taxCode
        ? taxConfigs.find((t) => t.tax_code.toUpperCase() === params.taxCode!.toUpperCase())
        : null) ??
      (profile?.country_code ? taxConfigs.find((t) => t.jurisdiction_country === profile.country_code && t.active) : null) ??
      taxConfigs.find((t) => t.tax_code === 'AE-VAT-5') ??
      null;

    const taxResult = calculateTaxAmount({
      amount: netBeforeTax,
      taxConfig: taxCfg,
      taxExempt: profile?.tax_exempt ?? false,
    });

    const seq = invoiceSeq++;
    const year = new Date().getUTCFullYear();
    const invNumber = `${billingSettings.invoice_prefix}-${year}-${String(seq).padStart(6, '0')}`;
    const issuedNow = new Date().toISOString();
    const dueDays = profile?.payment_terms_days ?? billingSettings.default_payment_terms_days;
    const finalized = params.autoFinalize ?? billingSettings.auto_finalize_invoices;

    const invId = uid('inv');
    const invLines: SubscriptionInvoiceLine[] = rawLines.map((l) => ({
      id: uid('invl'),
      invoice_id: invId,
      line_type: (l.line_type || 'SUBSCRIPTION').toUpperCase(),
      description: l.description,
      quantity: l.quantity,
      unit_price: roundMoney(l.unit_price),
      discount_amount: 0,
      tax_amount: 0,
      line_total: roundMoney(l.quantity * l.unit_price),
    }));

    const inv: SubscriptionInvoiceV2 = {
      id: invId,
      tenant_id: params.tenantId,
      invoice_number: invNumber,
      invoice_type: (params.invoiceType || 'RECURRING').toUpperCase(),
      status: finalized ? 'ISSUED' : 'DRAFT',
      plan_code: params.planCode ?? sub?.plan_code ?? null,
      plan_version_number: params.planVersionNumber ?? sub?.plan_version_number ?? 1,
      billing_period_start: params.billingPeriodStart ?? sub?.billing_period_start ?? issuedNow,
      billing_period_end: params.billingPeriodEnd ?? sub?.billing_period_end ?? plusDays(30),
      issue_date: issuedNow,
      due_date: plusDays(Math.max(1, dueDays)),
      finalized_at: finalized ? issuedNow : null,
      paid_at: null,
      voided_at: null,
      currency,
      subtotal,
      discount_total: discountTotal,
      tax_total: taxResult.tax_amount,
      total_amount: taxResult.gross_total,
      amount_paid: 0,
      amount_due: taxResult.gross_total,
      coupon_code: appliedCoupon,
      tax_code: taxResult.tax_code,
      tax_breakdown_json: JSON.stringify(taxResult.breakdown),
      billing_snapshot_json: JSON.stringify({
        seller_name: billingSettings.legal_entity_name,
        seller_tax_id: billingSettings.legal_tax_id,
        buyer_name: profile?.legal_name ?? params.tenantId,
        buyer_tax_id: profile?.tax_id ?? null,
      }),
      idempotency_key: params.idempotencyKey ?? null,
      notes: params.notes ?? null,
      lines: invLines,
    };
    invoices.unshift(inv);

    if (appliedCoupon) {
      const cpn = coupons.find((c) => c.code === appliedCoupon);
      if (cpn) cpn.current_redemptions += 1;
      couponRedemptions.unshift({
        id: uid('cred'),
        tenant_id: params.tenantId,
        coupon_code: appliedCoupon,
        invoice_id: inv.id,
        discount_amount: discountTotal,
        currency,
        redeemed_at: issuedNow,
      });
    }

    dispatchNotification(params.tenantId, 'INVOICE_GENERATED', `inv:${inv.invoice_number}`, {
      invoice_number: inv.invoice_number,
      currency,
      total: inv.total_amount.toFixed(2),
    });
    addAudit(
      params.tenantId,
      params.actor,
      'INVOICE_GENERATED',
      'SUBSCRIPTION_INVOICE',
      inv.invoice_number,
      null,
      { invoice_number: inv.invoice_number, total: inv.total_amount, status: inv.status },
      params.notes
    );
    return inv;
  }

  function applyPaymentToInvoice(invoiceId: string, paidAmount: number) {
    const inv = invoices.find((i) => i.id === invoiceId);
    if (!inv) return;
    inv.amount_paid = roundMoney(inv.amount_paid + paidAmount);
    inv.amount_due = roundMoney(Math.max(0, inv.total_amount - inv.amount_paid));
    if (inv.amount_due <= 0) {
      inv.status = 'PAID';
      inv.paid_at = new Date().toISOString();
    } else if (inv.amount_paid > 0) {
      inv.status = 'PARTIALLY_PAID';
    }
  }

  function recordFailedRenewalAndScheduleDunning(
    tenantId: string,
    invoiceId: string,
    failureCategory: string,
    failureReason: string,
    actor: SubV2Actor | null
  ): DunningAttemptV2 {
    const existing = dunningAttempts.filter((d) => d.invoice_id === invoiceId);
    const nextNum = existing.length + 1;
    let intervals: number[] = [1, 3, 7];
    try {
      const parsed = JSON.parse(dunningPolicy.retry_intervals_days_json);
      if (Array.isArray(parsed) && parsed.length > 0) intervals = parsed.map(Number);
    } catch {
      intervals = [1, 3, 7];
    }
    const cat = (failureCategory || 'INSUFFICIENT_FUNDS').toUpperCase();
    const isPermanent = dunningPolicy.stop_on_permanent_failure && PERMANENT_FAILURE_CATEGORIES.has(cat);
    const exhausted = isPermanent || nextNum > dunningPolicy.max_retries;

    const attempt: DunningAttemptV2 = {
      id: uid('dun'),
      tenant_id: tenantId,
      invoice_id: invoiceId,
      attempt_number: nextNum,
      failure_category: cat,
      failure_reason: failureReason || 'Renewal payment declined',
      status: exhausted ? 'EXHAUSTED' : 'SCHEDULED',
      next_retry_at: exhausted ? null : plusDays(intervals[Math.min(nextNum - 1, intervals.length - 1)]),
      executed_at: null,
      communication_sent: true,
      created_at: new Date().toISOString(),
    };
    dunningAttempts.unshift(attempt);

    const sub = subscriptions.get(tenantId);
    if (sub) {
      if (exhausted) {
        const finalStatus =
          dunningPolicy.final_action === 'CANCEL'
            ? 'CANCELLED'
            : dunningPolicy.final_action === 'EXPIRE'
            ? 'EXPIRED'
            : 'SUSPENDED';
        const prev = sub.status;
        sub.status = finalStatus;
        sub.usable = false;
        addHistory(sub, prev, sub.plan_code, actor?.username ?? 'dunning-engine', `Dunning exhausted (${dunningPolicy.final_action})`);
        dispatchNotification(tenantId, 'SUBSCRIPTION_SUSPENDED', `dun_final:${invoiceId}`, {});
      } else if (sub.status === 'ACTIVE') {
        sub.status = 'PAST_DUE';
        addHistory(sub, 'ACTIVE', sub.plan_code, actor?.username ?? 'dunning-engine', `Payment failed (${cat})`);
      }
    }
    dispatchNotification(tenantId, 'RENEWAL_FAILED', `dun:${invoiceId}:${nextNum}`, { invoice_number: invoiceId });
    addAudit(tenantId, actor, 'DUNNING_SCHEDULED', 'SUBSCRIPTION_DUNNING', attempt.id, null, attempt, failureReason);
    return attempt;
  }

  function computeOverviewKpis(currencyFilter?: string | null, planFilter?: string | null, statusFilter?: string | null): OverviewKpiSnapshotV2 {
    const allSubs = Array.from(subscriptions.values())
      .filter((s) => !currencyFilter || s.currency.toUpperCase() === currencyFilter.toUpperCase())
      .filter((s) => !planFilter || s.plan_code.toUpperCase() === planFilter.toUpperCase())
      .filter((s) => !statusFilter || s.status.toUpperCase() === statusFilter.toUpperCase());

    const nowMs = Date.now();
    const in7d = nowMs + 7 * 86_400_000;
    const in30d = nowMs + 30 * 86_400_000;

    const activeSubs = allSubs.filter((s) => s.status === 'ACTIVE').length;
    const activeTrials = allSubs.filter((s) => s.status === 'TRIAL').length;
    const pastDue = allSubs.filter((s) => s.status === 'PAST_DUE').length;
    const suspended = allSubs.filter((s) => s.status === 'SUSPENDED').length;
    const cancelled = allSubs.filter((s) => s.status === 'CANCELLED').length;
    const expired = allSubs.filter((s) => s.status === 'EXPIRED').length;

    const renewals7d = allSubs.filter((s) => {
      if (s.status !== 'ACTIVE' || !s.renewal_date) return false;
      const t = new Date(s.renewal_date).getTime();
      return t >= nowMs && t <= in7d;
    }).length;
    const renewals30d = allSubs.filter((s) => {
      if (s.status !== 'ACTIVE' || !s.renewal_date) return false;
      const t = new Date(s.renewal_date).getTime();
      return t >= nowMs && t <= in30d;
    }).length;

    const filtInv = invoices.filter((i) => !currencyFilter || i.currency.toUpperCase() === currencyFilter.toUpperCase());
    const openInv = filtInv.filter((i) => ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(i.status)).length;
    const overdueInv = filtInv.filter(
      (i) => i.status === 'OVERDUE' || (['ISSUED', 'PARTIALLY_PAID'].includes(i.status) && new Date(i.due_date).getTime() < nowMs)
    ).length;

    const filtPay = payments.filter((p) => !currencyFilter || p.currency.toUpperCase() === currencyFilter.toUpperCase());
    const failedPay = filtPay.filter((p) => p.status === 'FAILED').length;

    const planDist: Record<string, number> = {};
    for (const s of allSubs) {
      planDist[s.plan_code] = (planDist[s.plan_code] ?? 0) + 1;
    }

    const currencies = Array.from(
      new Set([
        ...allSubs.map((s) => s.currency),
        ...filtInv.map((i) => i.currency),
      ])
    ).sort();
    if (currencies.length === 0) currencies.push(currencyFilter || 'AED');

    const metricsByCurrency: CurrencyMetricV2[] = currencies.map((cur) => {
      const cActive = allSubs.filter((s) => s.currency === cur && s.status === 'ACTIVE');
      const mrr = roundMoney(cActive.reduce((acc, s) => acc + normalizeToMonthlyMrr(s.price_amount, s.billing_cycle), 0));
      const arr = calculateArr(mrr);
      const arpu = cActive.length > 0 ? roundMoney(mrr / cActive.length) : 0;
      const collected = roundMoney(
        filtPay
          .filter((p) => p.currency === cur && ['CAPTURED', 'PARTIALLY_REFUNDED'].includes(p.status))
          .reduce((acc, p) => acc + p.amount, 0)
      );
      const outstanding = roundMoney(
        filtInv
          .filter((i) => i.currency === cur && ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE'].includes(i.status))
          .reduce((acc, i) => acc + i.amount_due, 0)
      );
      const overdue = roundMoney(
        filtInv
          .filter(
            (i) =>
              i.currency === cur &&
              (i.status === 'OVERDUE' || (['ISSUED', 'PARTIALLY_PAID'].includes(i.status) && new Date(i.due_date).getTime() < nowMs))
          )
          .reduce((acc, i) => acc + i.amount_due, 0)
      );
      const refundedAmt = roundMoney(
        refunds.filter((r) => r.currency === cur && r.status === 'COMPLETED').reduce((acc, r) => acc + r.amount, 0)
      );
      const churnedMrr = roundMoney(
        allSubs
          .filter((s) => s.currency === cur && ['CANCELLED', 'EXPIRED'].includes(s.status))
          .reduce((acc, s) => acc + normalizeToMonthlyMrr(s.price_amount, s.billing_cycle), 0)
      );
      return {
        currency: cur,
        mrr,
        arr,
        new_mrr: mrr,
        expansion_mrr: 0,
        contraction_mrr: 0,
        churned_mrr: churnedMrr,
        collected_revenue: collected,
        outstanding_receivables: outstanding,
        overdue_receivables: overdue,
        refunded_amount: refundedAmt,
        arpu,
      };
    });

    const convertedTrials = history.filter((h) => h.from_status === 'TRIAL' && h.to_status === 'ACTIVE').length;
    const expiredTrials = history.filter((h) => h.from_status === 'TRIAL' && h.to_status === 'EXPIRED').length;
    const primaryCur = metricsByCurrency[0]?.currency ?? 'AED';
    const primaryMrr = metricsByCurrency[0]?.mrr ?? 0;

    return {
      active_subscriptions: activeSubs,
      active_trials: activeTrials,
      past_due_subscriptions: pastDue,
      suspended_subscriptions: suspended,
      cancelled_subscriptions: cancelled,
      expired_subscriptions: expired,
      upcoming_renewals_7d: renewals7d,
      upcoming_renewals_30d: renewals30d,
      failed_payments_count: failedPay,
      open_invoices_count: openInv,
      overdue_invoices_count: overdueInv,
      trial_conversion_rate_pct: calculateTrialConversionRate(convertedTrials, activeTrials + convertedTrials + expiredTrials),
      churn_rate_pct: calculateChurnRate(cancelled + expired, activeSubs + cancelled + expired),
      plan_distribution: planDist,
      metrics_by_currency: metricsByCurrency,
      monthly_trend: [
        { month: 'M-2', currency: primaryCur, mrr: roundMoney(primaryMrr * 0.85), collected: roundMoney(primaryMrr * 0.85), churned: 0, new_subs: 1 },
        { month: 'M-1', currency: primaryCur, mrr: roundMoney(primaryMrr * 0.95), collected: roundMoney(primaryMrr * 0.95), churned: 0, new_subs: 1 },
        { month: 'Current', currency: primaryCur, mrr: primaryMrr, collected: metricsByCurrency[0]?.collected_revenue ?? 0, churned: metricsByCurrency[0]?.churned_mrr ?? 0, new_subs: activeSubs },
      ],
    };
  }

  function generateReportCsv(reportCode: string): string {
    const code = reportCode.trim().toUpperCase();
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v).replace(/"/g, '""');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s}"` : s;
    };
    const rows: string[] = [];
    if (['ACTIVE_SUBSCRIPTIONS', 'EXPIRING_SUBSCRIPTIONS', 'CHURNED_SUBSCRIPTIONS', 'TRIAL_PIPELINE', 'PLAN_PERFORMANCE'].includes(code)) {
      rows.push('tenant_id,plan_code,plan_version,status,billing_cycle,currency,price,renewal_date,trial_end');
      for (const s of Array.from(subscriptions.values())) {
        if (code === 'ACTIVE_SUBSCRIPTIONS' && s.status !== 'ACTIVE') continue;
        if (code === 'CHURNED_SUBSCRIPTIONS' && !['CANCELLED', 'EXPIRED'].includes(s.status)) continue;
        if (code === 'TRIAL_PIPELINE' && s.status !== 'TRIAL') continue;
        rows.push([s.tenant_id, s.plan_code, s.plan_version_number, s.status, s.billing_cycle, s.currency, s.price_amount, s.renewal_date, s.trial_end].map(esc).join(','));
      }
    } else if (['INVOICE_REGISTER', 'OUTSTANDING_OVERDUE_RECEIVABLES', 'TAX_COLLECTED_SUMMARY', 'CUSTOMER_BILLING_STATEMENT'].includes(code)) {
      rows.push('invoice_number,tenant_id,status,currency,subtotal,discount,tax_code,tax_total,total,paid,due,due_date');
      for (const i of invoices) {
        if (code === 'OUTSTANDING_OVERDUE_RECEIVABLES' && i.amount_due <= 0) continue;
        rows.push([i.invoice_number, i.tenant_id, i.status, i.currency, i.subtotal, i.discount_total, i.tax_code, i.tax_total, i.total_amount, i.amount_paid, i.amount_due, i.due_date].map(esc).join(','));
      }
    } else if (['PAYMENT_COLLECTION', 'FAILED_PAYMENTS_DUNNING'].includes(code)) {
      rows.push('payment_ref,tenant_id,gateway,source,status,currency,amount,refunded,failure_category,created_at');
      for (const p of payments) {
        if (code === 'FAILED_PAYMENTS_DUNNING' && p.status !== 'FAILED') continue;
        rows.push([p.payment_ref, p.tenant_id, p.gateway, p.payment_source, p.status, p.currency, p.amount, p.refunded_amount, p.failure_category, p.created_at].map(esc).join(','));
      }
    } else if (code === 'REFUNDS_CREDIT_NOTES') {
      rows.push('ref_number,type,tenant_id,currency,amount,status,reason,created_at');
      for (const r of refunds) rows.push([r.refund_ref, 'REFUND', r.tenant_id, r.currency, r.amount, r.status, r.reason, r.created_at].map(esc).join(','));
      for (const c of creditNotes) rows.push([c.credit_note_number, 'CREDIT_NOTE', c.tenant_id, c.currency, c.amount, c.status, c.reason, c.issued_at].map(esc).join(','));
    } else if (code === 'COUPON_DISCOUNT_USAGE') {
      rows.push('coupon_code,tenant_id,invoice_id,currency,discount_amount,redeemed_at');
      for (const r of couponRedemptions) rows.push([r.coupon_code, r.tenant_id, r.invoice_id, r.currency, r.discount_amount, r.redeemed_at].map(esc).join(','));
    } else if (code === 'USAGE_OVERAGE_REPORT') {
      rows.push('tenant_id,quota_code,total_usage,quota_limit,utilization_pct,enforcement_policy,overage_units,estimated_overage_charge');
      for (const tid of Array.from(subscriptions.keys())) {
        for (const u of computeUsageRows(tid)) {
          rows.push([tid, u.quota_code, u.total_usage, u.quota_limit ?? 'UNLIMITED', u.utilization_pct, u.enforcement_policy, u.overage_units, u.estimated_overage_charge].map(esc).join(','));
        }
      }
    } else if (code === 'UPGRADE_DOWNGRADE_MOVEMENT') {
      rows.push('tenant_id,from_plan,to_plan,from_status,to_status,actor,reason,created_at');
      for (const h of history) rows.push([h.tenant_id, h.from_plan_code, h.to_plan_code, h.from_status, h.to_status, h.changed_by_username, h.reason, h.created_at].map(esc).join(','));
    } else {
      const kpi = computeOverviewKpis();
      rows.push('currency,mrr,arr,collected_revenue,outstanding_receivables,overdue_receivables,refunded_amount,arpu');
      for (const m of kpi.metrics_by_currency) {
        rows.push([m.currency, m.mrr, m.arr, m.collected_revenue, m.outstanding_receivables, m.overdue_receivables, m.refunded_amount, m.arpu].map(esc).join(','));
      }
    }
    return rows.join('\n') + '\n';
  }

  function handleWebhook(providerRaw: string, rawPayload: string, sigHeader: string | undefined): SubV2Response {
    const provider = providerRaw.trim().toUpperCase();
    const gw = gateways.find((g) => g.provider === provider);
    if (!gw) return makeErr(404, 'UNKNOWN_GATEWAY', `Unknown payment gateway: ${provider}`);

    const secret =
      (gw.webhook_secret_env_var ? process.env[gw.webhook_secret_env_var] : undefined) ||
      sandboxSecrets[provider];
    const payloadHash = crypto.createHash('sha256').update(rawPayload).digest('hex');

    let parsed: Record<string, unknown> = {};
    try {
      parsed = JSON.parse(rawPayload || '{}') as Record<string, unknown>;
    } catch {
      parsed = {};
    }
    const externalEventId = String(parsed.id ?? `evt_${payloadHash.slice(0, 16)}`);
    const eventType = String(parsed.type ?? 'unknown');

    // Constant-time HMAC-SHA256 verification
    let verified = false;
    if (sigHeader && secret) {
      let provided = sigHeader.trim();
      let signedPayload = rawPayload;
      if (provided.includes('v1=')) {
        const parts = Object.fromEntries(
          provided.split(',').map((p) => {
            const idx = p.indexOf('=');
            return idx > 0 ? [p.slice(0, idx).trim(), p.slice(idx + 1).trim()] : ['', ''];
          })
        );
        if (parts.v1) {
          provided = parts.v1;
          if (parts.t) signedPayload = `${parts.t}.${rawPayload}`;
        }
      }
      const expected = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
      const a = Buffer.from(expected.toLowerCase(), 'utf8');
      const b = Buffer.from(provided.toLowerCase(), 'utf8');
      verified = a.length === b.length && crypto.timingSafeEqual(a, b);
    }

    if (!verified) {
      webhookEvents.unshift({
        id: uid('whe'),
        provider,
        external_event_id: `${externalEventId}:rejected:${crypto.randomUUID().slice(0, 6)}`,
        event_type: eventType,
        signature_verified: false,
        processing_status: 'REJECTED_SIGNATURE',
        payload_hash: payloadHash,
        error_message: 'HMAC-SHA256 signature verification failed',
        received_at: new Date().toISOString(),
        processed_at: null,
      });
      return makeErr(401, 'WEBHOOK_SIGNATURE_INVALID', 'Webhook HMAC-SHA256 signature verification failed');
    }

    const existing = webhookEvents.find((e) => e.provider === provider && e.external_event_id === externalEventId);
    if (existing) {
      return makeJson({
        provider,
        external_event_id: externalEventId,
        status: 'IGNORED_DUPLICATE',
        signature_verified: true,
        message: 'Duplicate webhook event suppressed safely',
      });
    }

    const whRecord: WebhookEventV2 = {
      id: uid('whe'),
      provider,
      external_event_id: externalEventId,
      event_type: eventType,
      signature_verified: true,
      processing_status: 'PROCESSED',
      payload_hash: payloadHash,
      error_message: null,
      received_at: new Date().toISOString(),
      processed_at: new Date().toISOString(),
    };
    webhookEvents.unshift(whRecord);

    const data = (parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed) as Record<string, unknown>;
    const tenantId = data.tenant_id ? String(data.tenant_id) : null;
    const invoiceId = data.invoice_id ? String(data.invoice_id) : null;
    const amount = roundMoney(Number(data.amount ?? 0));
    const currency = String(data.currency ?? 'AED').toUpperCase();
    const txRef = String(data.transaction_ref ?? `gw_${externalEventId}`);

    if (tenantId && (eventType === 'payment.succeeded' || eventType === 'invoice.paid')) {
      const payment: SubscriptionPaymentV2 = {
        id: uid('pay'),
        tenant_id: tenantId,
        invoice_id: invoiceId,
        payment_ref: `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        amount,
        refunded_amount: 0,
        currency,
        gateway: provider,
        payment_method: 'CARD',
        payment_source: 'GATEWAY_VERIFIED',
        gateway_tx_ref: txRef,
        status: 'CAPTURED',
        reconciliation_status: 'RECONCILED',
        failure_category: null,
        failure_reason: null,
        created_at: new Date().toISOString(),
      };
      payments.unshift(payment);
      if (invoiceId) applyPaymentToInvoice(invoiceId, amount);
      gatewayTransactions.unshift({
        id: uid('gwtx'),
        tenant_id: tenantId,
        provider,
        operation: 'WEBHOOK_CAPTURE',
        external_tx_id: txRef,
        session_id: data.session_id ? String(data.session_id) : null,
        invoice_id: invoiceId,
        amount,
        currency,
        status: 'SUCCEEDED',
        created_at: new Date().toISOString(),
      });
      const sub = subscriptions.get(tenantId);
      if (sub && ['PENDING_ACTIVATION', 'PAST_DUE', 'GRACE_PERIOD', 'TRIAL'].includes(sub.status)) {
        const prev = sub.status;
        sub.status = 'ACTIVE';
        sub.usable = true;
        addHistory(sub, prev, sub.plan_code, `webhook:${provider.toLowerCase()}`, `Activated via verified payment ${payment.payment_ref}`);
      }
      dispatchNotification(tenantId, 'PAYMENT_SUCCESSFUL', `pay:${payment.payment_ref}`, {
        payment_ref: payment.payment_ref,
        currency,
        amount: amount.toFixed(2),
      });
      addAudit(tenantId, null, 'GATEWAY_PAYMENT_VERIFIED', 'SUBSCRIPTION_PAYMENT', payment.payment_ref, null, payment, `Webhook ${externalEventId}`);
    } else if (tenantId && eventType === 'payment.failed') {
      const failureCat = String(data.failure_category ?? 'INSUFFICIENT_FUNDS').toUpperCase();
      const failureReason = String(data.failure_reason ?? 'Card declined by issuer');
      const failedPay: SubscriptionPaymentV2 = {
        id: uid('pay'),
        tenant_id: tenantId,
        invoice_id: invoiceId,
        payment_ref: `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        amount,
        refunded_amount: 0,
        currency,
        gateway: provider,
        payment_method: 'CARD',
        payment_source: 'GATEWAY_VERIFIED',
        gateway_tx_ref: txRef,
        status: 'FAILED',
        reconciliation_status: 'UNRECONCILED',
        failure_category: failureCat,
        failure_reason: failureReason,
        created_at: new Date().toISOString(),
      };
      payments.unshift(failedPay);
      if (invoiceId) {
        recordFailedRenewalAndScheduleDunning(tenantId, invoiceId, failureCat, failureReason, null);
      }
    }

    return makeJson({
      provider,
      external_event_id: externalEventId,
      status: 'PROCESSED',
      signature_verified: true,
      message: 'Webhook verified and reconciled',
    });
  }

  function requirePlatformAdmin(actor: SubV2Actor | null): SubV2Response | null {
    if (!actor) return makeErr(401, 'UNAUTHORIZED', 'Authentication required');
    if (!actor.isPlatform && !PLATFORM_ADMIN_ROLES.has(actor.effectiveRole)) {
      return makeErr(403, 'FORBIDDEN', 'Platform admin or billing role required');
    }
    return null;
  }

  function handle(req: SubV2Request): SubV2Response | null {
    const { method, pathname, searchParams, headers, body, actor } = req;

    // 1. Public signed webhook endpoint (before auth check!)
    const whMatch = pathname.match(/^\/api\/v1\/subscriptions\/webhooks\/([a-zA-Z0-9_-]+)$/);
    if (whMatch && method === 'POST') {
      const sig =
        getHeader(headers, 'stripe-signature') ??
        getHeader(headers, 'x-razorpay-signature') ??
        getHeader(headers, 'x-webhook-signature');
      const raw = req.rawBody ?? JSON.stringify(body ?? {});
      return handleWebhook(whMatch[1], raw, sig);
    }

    // Only handle /api/v1/subscriptions* and /api/v1/billing/portal*
    if (!pathname.startsWith('/api/v1/subscriptions') && !pathname.startsWith('/api/v1/billing/portal')) {
      return null;
    }

    if (!actor) {
      return makeErr(401, 'UNAUTHORIZED', 'Valid Bearer authentication token is required');
    }

    // =========================================================================
    // 2. CUSTOMER SELF-SERVICE BILLING PORTAL (/api/v1/billing/portal/**)
    // Strictly tenant-scoped to actor.tenant_id; denied for ordinary operators!
    // =========================================================================
    if (pathname.startsWith('/api/v1/billing/portal')) {
      if (!PORTAL_ALLOWED_ROLES.has(actor.effectiveRole)) {
        return makeErr(403, 'BILLING_PORTAL_FORBIDDEN', 'Billing portal access is restricted to Tenant Owner, Admin, or Finance roles');
      }
      // Enforce strict tenant isolation: never allow cross-tenant query/header spoofing
      const requestedTenantParam = searchParams.get('tenant_id') ?? searchParams.get('tenantId');
      if (!actor.isPlatform && requestedTenantParam && requestedTenantParam !== actor.tenant_id) {
        return makeErr(403, 'CROSS_TENANT_DENIED', 'Cross-tenant billing portal access denied');
      }
      const tenantId = actor.tenant_id;

      if (pathname === '/api/v1/billing/portal/summary' && method === 'GET') {
        return makeJson({
          subscription: subscriptions.get(tenantId) ?? null,
          entitlements: buildEntitlementSnapshot(tenantId),
          usage: computeUsageRows(tenantId),
          billing_profile: billingProfiles.get(tenantId) ?? null,
          public_plans: plans.filter((p) => p.status === 'ACTIVE' && p.publicly_visible),
          settings: {
            allow_tenant_self_upgrade: billingSettings.allow_tenant_self_upgrade,
            allow_tenant_self_downgrade: billingSettings.allow_tenant_self_downgrade,
            allow_tenant_self_cancel: billingSettings.allow_tenant_self_cancel,
          },
        });
      }

      if (pathname === '/api/v1/billing/portal/invoices' && method === 'GET') {
        return makeJson(invoices.filter((i) => i.tenant_id === tenantId));
      }

      const portalInvPdf = pathname.match(/^\/api\/v1\/billing\/portal\/invoices\/([^/]+)\/pdf$/);
      if (portalInvPdf && method === 'GET') {
        const inv = invoices.find((i) => i.id === portalInvPdf[1]);
        if (!inv || inv.tenant_id !== tenantId) {
          return makeErr(403, 'CROSS_TENANT_DENIED', 'Invoice not found for your workspace');
        }
        const pdf = buildMinimalPdf(`INVOICE ${inv.invoice_number}`, [
          `Status: ${inv.status}`,
          `Plan: ${inv.plan_code ?? 'N/A'} (v${inv.plan_version_number})`,
          `Subtotal: ${inv.currency} ${inv.subtotal.toFixed(2)}`,
          `Discount: -${inv.currency} ${inv.discount_total.toFixed(2)}`,
          `Tax (${inv.tax_code ?? 'NONE'}): ${inv.currency} ${inv.tax_total.toFixed(2)}`,
          `Total: ${inv.currency} ${inv.total_amount.toFixed(2)} | Paid: ${inv.amount_paid.toFixed(2)} | Due: ${inv.amount_due.toFixed(2)}`,
        ]);
        return {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${inv.invoice_number}.pdf"`,
          },
          body: pdf,
          rawBody: pdf,
        };
      }

      if (pathname === '/api/v1/billing/portal/payments' && method === 'GET') {
        return makeJson(payments.filter((p) => p.tenant_id === tenantId));
      }

      const portalPayMatch = pathname.match(/^\/api\/v1\/billing\/portal\/invoices\/([^/]+)\/pay$/);
      if (portalPayMatch && method === 'POST') {
        const inv = invoices.find((i) => i.id === portalPayMatch[1]);
        if (!inv || inv.tenant_id !== tenantId) {
          return makeErr(403, 'CROSS_TENANT_DENIED', 'Invoice does not belong to your tenant');
        }
        if (inv.amount_due <= 0) return makeErr(400, 'INVOICE_ALREADY_PAID', 'Invoice has no remaining balance due');
        const provider = String(body.provider ?? 'STRIPE').toUpperCase();
        const gw = gateways.find((g) => g.provider === provider && g.enabled);
        if (!gw) return makeErr(400, 'GATEWAY_DISABLED', `Payment gateway ${provider} is not enabled`);
        const sessionId = `${provider === 'STRIPE' ? 'cs_test_' : 'order_'}${crypto.randomUUID().slice(0, 12)}`;
        const extRef = `${provider === 'STRIPE' ? 'pi_' : 'pay_'}${crypto.randomUUID().slice(0, 12)}`;
        gatewayTransactions.unshift({
          id: uid('gwtx'),
          tenant_id: tenantId,
          provider,
          operation: 'CHECKOUT_SESSION',
          external_tx_id: extRef,
          session_id: sessionId,
          invoice_id: inv.id,
          amount: inv.amount_due,
          currency: inv.currency,
          status: 'REQUIRES_CONFIRMATION',
          created_at: new Date().toISOString(),
        });
        return makeJson({
          provider,
          session_id: sessionId,
          checkout_url: `https://checkout.${provider.toLowerCase()}.example/pay/${sessionId}`,
          status: 'REQUIRES_CONFIRMATION',
          external_reference: extRef,
        });
      }

      if (pathname === '/api/v1/billing/portal/proration' && method === 'GET') {
        const sub = subscriptions.get(tenantId);
        const target = findPlan(searchParams.get('planCode') ?? '');
        if (!sub || !target) return makeErr(404, 'NOT_FOUND', 'Subscription or target plan not found');
        const pr = calculateProration({
          currentPrice: sub.price_amount,
          targetPrice: target.price,
          periodStartIso: sub.billing_period_start,
          periodEndIso: sub.billing_period_end,
        });
        return makeJson({
          tenant_id: tenantId,
          current_plan_code: sub.plan_code,
          target_plan_code: target.plan_code,
          currency: target.currency,
          current_plan_price: sub.price_amount,
          target_plan_price: target.price,
          total_period_days: pr.totalDays,
          remaining_days: pr.remainingDays,
          unused_credit: pr.unusedCredit,
          prorated_charge: pr.proratedCharge,
          net_amount_due: pr.netAmountDue,
        });
      }

      if (pathname === '/api/v1/billing/portal/plan-change' && method === 'POST') {
        const sub = subscriptions.get(tenantId);
        const target = findPlan(String(body.plan_code ?? ''));
        if (!sub || !target) return makeErr(404, 'NOT_FOUND', 'Subscription or plan not found');
        const scheduleAtEnd = Boolean(body.schedule_at_period_end);
        if (scheduleAtEnd) {
          if (!billingSettings.allow_tenant_self_downgrade) return makeErr(403, 'POLICY_DENIED', 'Self-service downgrade disabled');
          sub.scheduled_plan_code = target.plan_code;
          sub.scheduled_change_at = sub.billing_period_end;
          addHistory(sub, sub.status, sub.plan_code, actor.username, `Scheduled change to ${target.plan_code} at period end`);
          return makeJson(sub);
        }
        if (!billingSettings.allow_tenant_self_upgrade) return makeErr(403, 'POLICY_DENIED', 'Self-service upgrade disabled');
        const pr = calculateProration({
          currentPrice: sub.price_amount,
          targetPrice: target.price,
          periodStartIso: sub.billing_period_start,
          periodEndIso: sub.billing_period_end,
        });
        const prevPlan = sub.plan_code;
        sub.plan_id = target.id;
        sub.plan_code = target.plan_code;
        sub.plan_name = target.name;
        sub.plan_version_id = target.versions[0]?.id ?? sub.plan_version_id;
        sub.plan_version_number = target.version;
        sub.price_amount = target.price;
        sub.currency = target.currency;
        sub.billing_cycle = target.billing_cycle;
        addHistory(sub, sub.status, prevPlan, actor.username, `Portal upgrade to ${target.plan_code}`);
        if (pr.netAmountDue > 0) {
          generateInvoiceInternal({
            tenantId,
            invoiceType: 'UPGRADE',
            planCode: target.plan_code,
            planVersionNumber: target.version,
            currency: target.currency,
            notes: `Prorated upgrade from ${prevPlan} to ${target.plan_code}`,
            lines: [
              { line_type: 'PRORATION_CREDIT', description: `Unused credit for ${prevPlan}`, quantity: 1, unit_price: -pr.unusedCredit },
              { line_type: 'PRORATION_CHARGE', description: `Prorated charge for ${target.plan_code}`, quantity: 1, unit_price: pr.proratedCharge },
            ],
            actor,
          });
        }
        return makeJson(sub);
      }

      if (pathname === '/api/v1/billing/portal/cancel' && method === 'POST') {
        if (!billingSettings.allow_tenant_self_cancel) return makeErr(403, 'POLICY_DENIED', 'Self-service cancellation disabled');
        const sub = subscriptions.get(tenantId);
        if (!sub) return makeErr(404, 'NOT_FOUND', 'Subscription not found');
        const immediate = Boolean(body.immediate);
        const reason = String(body.reason ?? 'Customer portal cancellation');
        if (immediate) {
          const prev = sub.status;
          sub.status = 'CANCELLED';
          sub.usable = false;
          sub.cancelled_at = new Date().toISOString();
          addHistory(sub, prev, sub.plan_code, actor.username, reason);
        } else {
          sub.cancel_at_period_end = true;
          sub.auto_renew = false;
          sub.change_reason = reason;
          addHistory(sub, sub.status, sub.plan_code, actor.username, `Scheduled cancellation at period end: ${reason}`);
        }
        return makeJson(sub);
      }

      if (pathname === '/api/v1/billing/portal/billing-profile' && method === 'PUT') {
        const existing = billingProfiles.get(tenantId);
        const updated: BillingProfileV2 = {
          id: existing?.id ?? uid('bp'),
          tenant_id: tenantId,
          legal_name: String(body.legal_name ?? existing?.legal_name ?? tenantId),
          billing_email: String(body.billing_email ?? existing?.billing_email ?? ''),
          billing_contact_name: body.billing_contact_name !== undefined ? String(body.billing_contact_name) : (existing?.billing_contact_name ?? null),
          billing_phone: body.billing_phone !== undefined ? String(body.billing_phone) : (existing?.billing_phone ?? null),
          address_line1: body.address_line1 !== undefined ? String(body.address_line1) : (existing?.address_line1 ?? null),
          address_line2: existing?.address_line2 ?? null,
          city: body.city !== undefined ? String(body.city) : (existing?.city ?? null),
          state_region: existing?.state_region ?? null,
          postal_code: existing?.postal_code ?? null,
          country_code: String(body.country_code ?? existing?.country_code ?? 'AE'),
          tax_id: body.tax_id !== undefined ? String(body.tax_id) : (existing?.tax_id ?? null),
          tax_exempt: existing?.tax_exempt ?? false,
          tax_exemption_reason: existing?.tax_exemption_reason ?? null,
          preferred_currency: String(body.preferred_currency ?? existing?.preferred_currency ?? 'AED'),
          invoice_delivery_pref: existing?.invoice_delivery_pref ?? 'EMAIL_PDF',
          payment_terms_days: existing?.payment_terms_days ?? 14,
          gateway_customer_ref: existing?.gateway_customer_ref ?? null,
          payment_method_brand: existing?.payment_method_brand ?? null,
          payment_method_last4: existing?.payment_method_last4 ?? null,
          payment_method_exp: existing?.payment_method_exp ?? null,
        };
        billingProfiles.set(tenantId, updated);
        return makeJson(updated);
      }

      return makeErr(404, 'NOT_FOUND', `Unknown billing portal endpoint: ${pathname}`);
    }

    // =========================================================================
    // 3. TENANT-FACING READS ON /api/v1/subscriptions/{current,entitlements,usage,plans,history,billing-history,proration}
    // =========================================================================
    if (pathname === '/api/v1/subscriptions/plans' && method === 'GET') {
      return makeJson(
        plans
          .filter((p) => p.status === 'ACTIVE')
          .map((p) => ({
            id: p.id,
            plan_code: p.plan_code,
            name: p.name,
            description: p.description,
            billing_cycle: p.billing_cycle,
            currency: p.currency,
            price: p.price,
            trial_eligible: p.trial_eligible,
            trial_days: p.trial_days,
            status: p.status,
            version: p.version,
          }))
      );
    }

    if (pathname === '/api/v1/subscriptions/current' && method === 'GET') {
      return makeJson(subscriptions.get(actor.tenant_id) ?? null);
    }
    if (pathname === '/api/v1/subscriptions/entitlements' && method === 'GET') {
      return makeJson(buildEntitlementSnapshot(actor.tenant_id));
    }
    if (pathname === '/api/v1/subscriptions/usage' && method === 'GET') {
      const snap = buildEntitlementSnapshot(actor.tenant_id);
      return makeJson({ tenant_id: actor.tenant_id, plan_code: snap.plan_code, quotas: snap.quotas });
    }
    if (pathname === '/api/v1/subscriptions/history' && method === 'GET') {
      return makeJson(history.filter((h) => h.tenant_id === actor.tenant_id));
    }

    // =========================================================================
    // 4. PLATFORM-ADMIN ENDPOINTS (/api/v1/subscriptions/**)
    // =========================================================================
    const denied = requirePlatformAdmin(actor);
    if (denied) return denied;

    // --- 4A. Overview & Analytics ---
    if (pathname === '/api/v1/subscriptions/analytics/overview' && method === 'GET') {
      return makeJson(
        computeOverviewKpis(searchParams.get('currency'), searchParams.get('planCode'), searchParams.get('status'))
      );
    }

    // --- 4B. Reports (17 Reports CSV / JSON preview) ---
    const reportExportMatch = pathname.match(/^\/api\/v1\/subscriptions\/reports\/([^/]+)\/export$/);
    if (reportExportMatch && method === 'GET') {
      const code = reportExportMatch[1].toUpperCase();
      const format = (searchParams.get('format') ?? 'csv').toLowerCase();
      const csv = generateReportCsv(code);
      if (format === 'pdf') {
        const pdf = buildMinimalPdf(`SUBSCRIPTION REPORT: ${code}`, csv.trim().split('\n').slice(0, 35));
        return {
          status: 200,
          headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${code.toLowerCase()}.pdf"` },
          body: pdf,
          rawBody: pdf,
        };
      }
      return {
        status: 200,
        headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${code.toLowerCase()}.csv"` },
        body: csv,
        rawBody: csv,
      };
    }

    // --- 4C. Plan Administration (Immutable Versioned Plans) ---
    if (pathname === '/api/v1/subscriptions/admin/plans' && method === 'GET') {
      const includeArchived = searchParams.get('includeArchived') !== 'false';
      return makeJson(
        plans
          .filter((p) => includeArchived || p.status !== 'ARCHIVED')
          .map((p) => ({
            ...p,
            active_subscriber_count: Array.from(subscriptions.values()).filter(
              (s) => s.plan_code === p.plan_code && ['ACTIVE', 'TRIAL', 'PAST_DUE'].includes(s.status)
            ).length,
          }))
      );
    }

    if (pathname === '/api/v1/subscriptions/admin/plans' && method === 'POST') {
      const code = String(body.plan_code ?? '').trim().toUpperCase();
      if (!code || !body.name) return makeErr(400, 'INVALID_PLAN', 'plan_code and name are required');
      if (findPlan(code)) return makeErr(409, 'DUPLICATE_PLAN', `Plan code ${code} already exists`);
      const plan: PlanDetailV2 = {
        id: uid('plan'),
        plan_code: code,
        name: String(body.name).trim(),
        description: body.description ? String(body.description) : null,
        tier: String(body.tier ?? 'STANDARD').toUpperCase(),
        pricing_model: (String(body.pricing_model ?? 'FLAT').toUpperCase() as PlanDetailV2['pricing_model']),
        billing_cycle: (String(body.billing_cycle ?? 'MONTHLY').toUpperCase() as PlanDetailV2['billing_cycle']),
        currency: String(body.currency ?? 'AED').toUpperCase(),
        price: roundMoney(Number(body.price ?? 0)),
        setup_fee: roundMoney(Number(body.setup_fee ?? 0)),
        intro_price: body.intro_price !== undefined && body.intro_price !== null ? roundMoney(Number(body.intro_price)) : null,
        intro_cycles: body.intro_cycles ? Number(body.intro_cycles) : null,
        overage_rate: Number(body.overage_rate ?? 0),
        tax_inclusive: Boolean(body.tax_inclusive),
        default_tax_code: body.default_tax_code ? String(body.default_tax_code) : 'AE-VAT-5',
        trial_eligible: body.trial_eligible !== false,
        trial_days: Number(body.trial_days ?? 14),
        publicly_visible: body.publicly_visible !== false,
        sort_order: Number(body.sort_order ?? plans.length + 1),
        status: 'DRAFT',
        version: 1,
        scheduled_price: body.scheduled_price ? roundMoney(Number(body.scheduled_price)) : null,
        scheduled_price_effective_at: body.scheduled_price_effective_at ? String(body.scheduled_price_effective_at) : null,
        feature_keys: Array.isArray(body.feature_keys) ? (body.feature_keys as string[]) : starterFeatures,
        quotas: Array.isArray(body.quotas) ? (body.quotas as PlanQuotaConfig[]) : defaultStarterQuotas,
        active_subscriber_count: 0,
        versions: [],
      };
      plans.push(plan);
      addAudit(null, actor, 'PLAN_CREATED', 'SUBSCRIPTION_PLAN', plan.plan_code, null, { plan_code: plan.plan_code, price: plan.price }, 'Created draft plan');
      return makeJson(plan, 201);
    }

    const planPublishMatch = pathname.match(/^\/api\/v1\/subscriptions\/admin\/plans\/([^/]+)\/publish$/);
    if (planPublishMatch && method === 'POST') {
      const plan = findPlan(planPublishMatch[1]);
      if (!plan) return makeErr(404, 'PLAN_NOT_FOUND', 'Plan not found');
      const nextVer = plan.versions.length > 0 ? Math.max(...plan.versions.map((v) => v.version_number)) + 1 : 1;
      const snap: PlanVersionSnapshot = {
        id: `pv-${plan.plan_code.toLowerCase()}-${nextVer}`,
        plan_id: plan.id,
        plan_code: plan.plan_code,
        version_number: nextVer,
        status: 'PUBLISHED',
        name: plan.name,
        description: plan.description,
        pricing_model: plan.pricing_model,
        billing_cycle: plan.billing_cycle,
        currency: plan.currency,
        price: plan.price,
        setup_fee: plan.setup_fee,
        intro_price: plan.intro_price,
        intro_cycles: plan.intro_cycles,
        overage_rate: plan.overage_rate,
        tax_inclusive: plan.tax_inclusive,
        trial_eligible: plan.trial_eligible,
        trial_days: plan.trial_days,
        features_json: JSON.stringify(plan.feature_keys),
        quotas_json: JSON.stringify(plan.quotas),
        effective_from: new Date().toISOString(),
        published_by_username: actor.username,
        change_summary: String(body.change_summary ?? `Published plan version v${nextVer}`),
        created_at: new Date().toISOString(),
      };
      plan.versions.unshift(snap);
      plan.version = nextVer;
      plan.status = 'ACTIVE';
      addAudit(null, actor, 'PLAN_PUBLISHED', 'SUBSCRIPTION_PLAN_VERSION', `${plan.plan_code}:v${nextVer}`, null, { version: nextVer, price: plan.price }, snap.change_summary);
      return makeJson(plan);
    }

    const planDupMatch = pathname.match(/^\/api\/v1\/subscriptions\/admin\/plans\/([^/]+)\/duplicate$/);
    if (planDupMatch && method === 'POST') {
      const src = findPlan(planDupMatch[1]);
      if (!src) return makeErr(404, 'PLAN_NOT_FOUND', 'Plan not found');
      const newCode = String(body.new_plan_code ?? `${src.plan_code}_COPY`).trim().toUpperCase();
      if (findPlan(newCode)) return makeErr(409, 'DUPLICATE_PLAN', `Plan ${newCode} already exists`);
      const copy: PlanDetailV2 = {
        ...JSON.parse(JSON.stringify(src)),
        id: uid('plan'),
        plan_code: newCode,
        name: String(body.new_name ?? `${src.name} (Copy)`),
        status: 'DRAFT',
        version: 1,
        publicly_visible: false,
        active_subscriber_count: 0,
        versions: [],
      };
      plans.push(copy);
      return makeJson(copy, 201);
    }

    const planStatusMatch = pathname.match(/^\/api\/v1\/subscriptions\/admin\/plans\/([^/]+)\/status$/);
    if (planStatusMatch && method === 'POST') {
      const plan = findPlan(planStatusMatch[1]);
      if (!plan) return makeErr(404, 'PLAN_NOT_FOUND', 'Plan not found');
      const prev = plan.status;
      const target = String(body.status ?? 'INACTIVE').toUpperCase() as PlanDetailV2['status'];
      plan.status = target;
      if (target === 'ARCHIVED' || target === 'INACTIVE') plan.publicly_visible = false;
      addAudit(null, actor, 'PLAN_STATUS_CHANGED', 'SUBSCRIPTION_PLAN', plan.plan_code, { status: prev }, { status: target }, String(body.reason ?? ''));
      return makeJson(plan);
    }

    const planImpactMatch = pathname.match(/^\/api\/v1\/subscriptions\/admin\/plans\/([^/]+)\/publish-impact$/);
    if (planImpactMatch && method === 'GET') {
      const plan = findPlan(planImpactMatch[1]);
      if (!plan) return makeErr(404, 'PLAN_NOT_FOUND', 'Plan not found');
      const nextVer = plan.versions.length > 0 ? Math.max(...plan.versions.map((v) => v.version_number)) + 1 : 1;
      const pinnedCount = Array.from(subscriptions.values()).filter(
        (s) => s.plan_code === plan.plan_code && ['ACTIVE', 'TRIAL', 'PAST_DUE'].includes(s.status)
      ).length;
      return makeJson({
        plan_code: plan.plan_code,
        current_version: plan.version,
        next_version: nextVer,
        active_subscribers_pinned_to_older_versions: pinnedCount,
        existing_subscribers_auto_migrated: false,
        summary:
          pinnedCount === 0
            ? `Publishing v${nextVer} takes effect immediately for new signups.`
            : `${pinnedCount} active subscriber(s) remain grandfathered on their pinned version snapshot; publishing v${nextVer} affects only new or explicitly migrated subscribers.`,
      });
    }

    const planCompareMatch = pathname.match(/^\/api\/v1\/subscriptions\/admin\/plans\/([^/]+)\/versions\/compare$/);
    if (planCompareMatch && method === 'GET') {
      const plan = findPlan(planCompareMatch[1]);
      if (!plan) return makeErr(404, 'PLAN_NOT_FOUND', 'Plan not found');
      const v1 = Number(searchParams.get('fromVersion') ?? 1);
      const v2 = Number(searchParams.get('toVersion') ?? plan.version);
      const s1 = plan.versions.find((v) => v.version_number === v1);
      const s2 = plan.versions.find((v) => v.version_number === v2);
      if (!s1 || !s2) return makeErr(404, 'VERSION_NOT_FOUND', 'Requested version snapshot not found');
      const f1 = new Set<string>(JSON.parse(s1.features_json || '[]'));
      const f2 = new Set<string>(JSON.parse(s2.features_json || '[]'));
      const q1 = Object.fromEntries((JSON.parse(s1.quotas_json || '[]') as PlanQuotaConfig[]).map((q) => [q.quota_code, q.quota_limit]));
      const q2 = Object.fromEntries((JSON.parse(s2.quotas_json || '[]') as PlanQuotaConfig[]).map((q) => [q.quota_code, q.quota_limit]));
      const changedQuotas: Record<string, string> = {};
      for (const k of Array.from(new Set([...Object.keys(q1), ...Object.keys(q2)]))) {
        if (q1[k] !== q2[k]) changedQuotas[k] = `${q1[k] ?? 'UNLIMITED'} -> ${q2[k] ?? 'UNLIMITED'}`;
      }
      return makeJson({
        plan_code: plan.plan_code,
        from_version: v1,
        to_version: v2,
        from_price: s1.price,
        to_price: s2.price,
        price_delta: roundMoney(s2.price - s1.price),
        added_features: Array.from(f2).filter((f) => !f1.has(f)),
        removed_features: Array.from(f1).filter((f) => !f2.has(f)),
        changed_quotas: changedQuotas,
      });
    }

    const planUpdateMatch = pathname.match(/^\/api\/v1\/subscriptions\/admin\/plans\/([^/]+)$/);
    if (planUpdateMatch && method === 'PUT') {
      const plan = findPlan(planUpdateMatch[1]);
      if (!plan) return makeErr(404, 'PLAN_NOT_FOUND', 'Plan not found');
      const before = { name: plan.name, price: plan.price, billing_cycle: plan.billing_cycle };
      if (body.name !== undefined) plan.name = String(body.name);
      if (body.description !== undefined) plan.description = body.description ? String(body.description) : null;
      if (body.tier !== undefined) plan.tier = String(body.tier).toUpperCase();
      if (body.pricing_model !== undefined) plan.pricing_model = String(body.pricing_model).toUpperCase() as PlanDetailV2['pricing_model'];
      if (body.billing_cycle !== undefined) plan.billing_cycle = String(body.billing_cycle).toUpperCase() as PlanDetailV2['billing_cycle'];
      if (body.currency !== undefined) plan.currency = String(body.currency).toUpperCase();
      if (body.price !== undefined) plan.price = roundMoney(Number(body.price));
      if (body.setup_fee !== undefined) plan.setup_fee = roundMoney(Number(body.setup_fee));
      if (body.trial_eligible !== undefined) plan.trial_eligible = Boolean(body.trial_eligible);
      if (body.trial_days !== undefined) plan.trial_days = Number(body.trial_days);
      if (body.publicly_visible !== undefined) plan.publicly_visible = Boolean(body.publicly_visible);
      if (body.tax_inclusive !== undefined) plan.tax_inclusive = Boolean(body.tax_inclusive);
      if (body.scheduled_price !== undefined) plan.scheduled_price = body.scheduled_price !== null ? roundMoney(Number(body.scheduled_price)) : null;
      if (body.scheduled_price_effective_at !== undefined) plan.scheduled_price_effective_at = body.scheduled_price_effective_at ? String(body.scheduled_price_effective_at) : null;
      if (Array.isArray(body.feature_keys)) plan.feature_keys = body.feature_keys as string[];
      if (Array.isArray(body.quotas)) plan.quotas = body.quotas as PlanQuotaConfig[];
      addAudit(null, actor, 'PLAN_UPDATED', 'SUBSCRIPTION_PLAN', plan.plan_code, before, { name: plan.name, price: plan.price }, 'Updated draft plan metadata (existing subscribers unaffected)');
      return makeJson(plan);
    }

    // --- 4D. Invoices & Credit Notes ---
    if (pathname === '/api/v1/subscriptions/invoices' && method === 'GET') {
      const tid = searchParams.get('tenantId');
      return makeJson(tid ? invoices.filter((i) => i.tenant_id === tid) : invoices);
    }

    if (pathname === '/api/v1/subscriptions/invoices' && method === 'POST') {
      try {
        const inv = generateInvoiceInternal({
          tenantId: String(body.tenant_id ?? ''),
          invoiceType: body.invoice_type ? String(body.invoice_type) : 'RECURRING',
          planCode: body.plan_code ? String(body.plan_code) : null,
          currency: body.currency ? String(body.currency) : undefined,
          couponCode: body.coupon_code ? String(body.coupon_code) : null,
          taxCode: body.tax_code ? String(body.tax_code) : null,
          idempotencyKey: body.idempotency_key ? String(body.idempotency_key) : null,
          autoFinalize: body.auto_finalize !== undefined ? Boolean(body.auto_finalize) : true,
          notes: body.notes ? String(body.notes) : null,
          lines: Array.isArray(body.lines) ? (body.lines as Array<{ line_type?: string; description: string; quantity: number; unit_price: number }>) : undefined,
          actor,
        });
        return makeJson({ invoice: inv, lines: inv.lines ?? [], credit_notes: [] }, 201);
      } catch (err) {
        return makeErr(400, 'INVOICE_ERROR', err instanceof Error ? err.message : 'Failed to generate invoice');
      }
    }

    const invFinalize = pathname.match(/^\/api\/v1\/subscriptions\/invoices\/([^/]+)\/finalize$/);
    if (invFinalize && method === 'POST') {
      const inv = invoices.find((i) => i.id === invFinalize[1]);
      if (!inv) return makeErr(404, 'NOT_FOUND', 'Invoice not found');
      if (inv.status !== 'DRAFT') return makeErr(400, 'IMMUTABLE_INVOICE', 'Only DRAFT invoices can be finalized');
      inv.status = 'ISSUED';
      inv.finalized_at = new Date().toISOString();
      addAudit(inv.tenant_id, actor, 'INVOICE_FINALIZED', 'SUBSCRIPTION_INVOICE', inv.invoice_number, { status: 'DRAFT' }, { status: 'ISSUED' });
      return makeJson(inv);
    }

    const invVoid = pathname.match(/^\/api\/v1\/subscriptions\/invoices\/([^/]+)\/void$/);
    if (invVoid && method === 'POST') {
      const inv = invoices.find((i) => i.id === invVoid[1]);
      if (!inv) return makeErr(404, 'NOT_FOUND', 'Invoice not found');
      if (inv.status === 'PAID') return makeErr(400, 'IMMUTABLE_INVOICE', 'Paid invoices are immutable — issue a credit note or refund instead');
      const prev = inv.status;
      inv.status = 'VOID';
      inv.voided_at = new Date().toISOString();
      inv.amount_due = 0;
      addAudit(inv.tenant_id, actor, 'INVOICE_VOIDED', 'SUBSCRIPTION_INVOICE', inv.invoice_number, { status: prev }, { status: 'VOID' }, String(body.reason ?? ''));
      return makeJson(inv);
    }

    const invCn = pathname.match(/^\/api\/v1\/subscriptions\/invoices\/([^/]+)\/credit-notes$/);
    if (invCn && method === 'POST') {
      const inv = invoices.find((i) => i.id === invCn[1]);
      if (!inv) return makeErr(404, 'NOT_FOUND', 'Invoice not found');
      const amt = roundMoney(Number(body.amount ?? 0));
      if (amt <= 0 || amt > inv.total_amount) return makeErr(400, 'INVALID_CREDIT', 'Credit note amount must be > 0 and <= invoice total');
      const cn: SubscriptionCreditNoteV2 = {
        id: uid('cn'),
        tenant_id: inv.tenant_id,
        invoice_id: inv.id,
        credit_note_number: `${billingSettings.credit_note_prefix}-${new Date().getUTCFullYear()}-${String(creditNoteSeq++).padStart(6, '0')}`,
        amount: amt,
        currency: inv.currency,
        reason: String(body.reason ?? 'Invoice adjustment credit note'),
        status: 'APPLIED',
        issued_by_username: actor.username,
        issued_at: new Date().toISOString(),
      };
      creditNotes.unshift(cn);
      inv.amount_due = roundMoney(Math.max(0, inv.amount_due - amt));
      if (inv.amount_due === 0 && inv.status !== 'PAID') {
        inv.status = 'PAID';
        inv.paid_at = new Date().toISOString();
      }
      addAudit(inv.tenant_id, actor, 'CREDIT_NOTE_ISSUED', 'SUBSCRIPTION_CREDIT_NOTE', cn.credit_note_number, null, cn, cn.reason);
      return makeJson(cn, 201);
    }

    const invPdf = pathname.match(/^\/api\/v1\/subscriptions\/invoices\/([^/]+)\/pdf$/);
    if (invPdf && method === 'GET') {
      const inv = invoices.find((i) => i.id === invPdf[1]);
      if (!inv) return makeErr(404, 'NOT_FOUND', 'Invoice not found');
      const pdf = buildMinimalPdf(`TAX INVOICE ${inv.invoice_number}`, [
        `Seller: ${billingSettings.legal_entity_name} (${billingSettings.legal_tax_id})`,
        `Tenant: ${inv.tenant_id} | Status: ${inv.status}`,
        `Plan: ${inv.plan_code ?? 'N/A'} v${inv.plan_version_number}`,
        `Subtotal: ${inv.currency} ${inv.subtotal.toFixed(2)} | Discount: -${inv.discount_total.toFixed(2)}`,
        `Tax (${inv.tax_code ?? 'NONE'}): ${inv.currency} ${inv.tax_total.toFixed(2)}`,
        `Total: ${inv.currency} ${inv.total_amount.toFixed(2)} | Paid: ${inv.amount_paid.toFixed(2)} | Balance Due: ${inv.amount_due.toFixed(2)}`,
      ]);
      return {
        status: 200,
        headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${inv.invoice_number}.pdf"` },
        body: pdf,
        rawBody: pdf,
      };
    }

    if (pathname === '/api/v1/subscriptions/credit-notes' && method === 'GET') {
      return makeJson(creditNotes);
    }

    // --- 4E. Payments, Refunds, Gateways, Webhooks ---
    if (pathname === '/api/v1/subscriptions/payments' && method === 'GET') {
      const tid = searchParams.get('tenantId');
      return makeJson(tid ? payments.filter((p) => p.tenant_id === tid) : payments);
    }

    if (pathname === '/api/v1/subscriptions/refunds' && method === 'GET') {
      const tid = searchParams.get('tenantId');
      return makeJson(tid ? refunds.filter((r) => r.tenant_id === tid) : refunds);
    }

    if (pathname === '/api/v1/subscriptions/refunds' && method === 'POST') {
      const tenantId = String(body.tenant_id ?? '');
      const paymentId = String(body.payment_id ?? '');
      const payment = payments.find((p) => p.id === paymentId && p.tenant_id === tenantId);
      if (!payment) return makeErr(404, 'NOT_FOUND', 'Payment not found');
      const reqAmt = body.amount !== undefined && body.amount !== null ? Number(body.amount) : payment.amount - payment.refunded_amount;
      const check = validateRefundAmount(payment.amount, payment.refunded_amount, reqAmt);
      if (!check.valid) return makeErr(400, 'INVALID_REFUND', check.error ?? 'Invalid refund amount');

      payment.refunded_amount = check.newTotalRefunded;
      payment.status = check.nextStatus;
      const refund: SubscriptionRefundV2 = {
        id: uid('rfnd'),
        tenant_id: tenantId,
        payment_id: payment.id,
        invoice_id: payment.invoice_id ?? null,
        refund_ref: `RFND-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        gateway: payment.gateway,
        gateway_refund_ref: `re_${crypto.randomUUID().slice(0, 12)}`,
        amount: roundMoney(reqAmt),
        currency: payment.currency,
        status: 'COMPLETED',
        reason: String(body.reason ?? 'Refund issued'),
        initiated_by_username: actor.username,
        created_at: new Date().toISOString(),
      };
      refunds.unshift(refund);
      dispatchNotification(tenantId, 'REFUND_PROCESSED', `rfnd:${refund.refund_ref}`, {
        refund_ref: refund.refund_ref,
        currency: refund.currency,
        amount: refund.amount.toFixed(2),
      });
      addAudit(tenantId, actor, 'PAYMENT_REFUNDED', 'SUBSCRIPTION_REFUND', refund.refund_ref, { payment_ref: payment.payment_ref }, refund, refund.reason);
      return makeJson(refund, 201);
    }

    if (pathname === '/api/v1/subscriptions/gateways' && method === 'GET') {
      return makeJson(gateways);
    }

    const gwTestMatch = pathname.match(/^\/api\/v1\/subscriptions\/gateways\/([^/]+)\/test$/);
    if (gwTestMatch && method === 'POST') {
      const gw = gateways.find((g) => g.provider === gwTestMatch[1].toUpperCase());
      if (!gw) return makeErr(404, 'NOT_FOUND', 'Gateway not found');
      gw.last_tested_at = new Date().toISOString();
      const ok = gw.mode === 'SANDBOX' || (gw.secret_configured && gw.webhook_secret_configured);
      gw.last_test_status = ok ? 'OK' : 'MISSING_SECRETS';
      return makeJson({
        provider: gw.provider,
        mode: gw.mode,
        secret_configured: gw.secret_configured,
        webhook_secret_configured: gw.webhook_secret_configured,
        reachable: ok,
        message: ok
          ? `${gw.display_name} (${gw.mode}) verified and ready.`
          : `Set ${gw.secret_env_var} and ${gw.webhook_secret_env_var} before using PRODUCTION mode.`,
      });
    }

    const gwUpdateMatch = pathname.match(/^\/api\/v1\/subscriptions\/gateways\/([^/]+)$/);
    if (gwUpdateMatch && method === 'PUT') {
      const gw = gateways.find((g) => g.provider === gwUpdateMatch[1].toUpperCase());
      if (!gw) return makeErr(404, 'NOT_FOUND', 'Gateway not found');
      const prev = { mode: gw.mode, enabled: gw.enabled };
      if (body.mode === 'SANDBOX' || body.mode === 'PRODUCTION') gw.mode = body.mode;
      if (body.enabled !== undefined) gw.enabled = Boolean(body.enabled);
      if (typeof body.public_key_hint === 'string' && body.public_key_hint.trim()) {
        const s = body.public_key_hint.trim();
        gw.public_key_hint = s.length > 8 ? `${s.slice(0, 6)}****${s.slice(-4)}` : '****';
      }
      addAudit(null, actor, 'GATEWAY_CONFIG_UPDATED', 'PAYMENT_GATEWAY', gw.provider, prev, { mode: gw.mode, enabled: gw.enabled });
      return makeJson(gw);
    }

    if (pathname === '/api/v1/subscriptions/gateways/sessions' && method === 'POST') {
      const tenantId = String(body.tenant_id ?? '');
      const invoiceId = String(body.invoice_id ?? '');
      const provider = String(body.provider ?? 'STRIPE').toUpperCase();
      const inv = invoices.find((i) => i.id === invoiceId && i.tenant_id === tenantId);
      if (!inv) return makeErr(404, 'NOT_FOUND', 'Invoice not found');
      const sessionId = `${provider === 'STRIPE' ? 'cs_test_' : 'order_'}${crypto.randomUUID().slice(0, 12)}`;
      const extRef = `${provider === 'STRIPE' ? 'pi_' : 'pay_'}${crypto.randomUUID().slice(0, 12)}`;
      gatewayTransactions.unshift({
        id: uid('gwtx'),
        tenant_id: tenantId,
        provider,
        operation: 'CHECKOUT_SESSION',
        external_tx_id: extRef,
        session_id: sessionId,
        invoice_id: inv.id,
        amount: inv.amount_due,
        currency: inv.currency,
        status: 'REQUIRES_CONFIRMATION',
        created_at: new Date().toISOString(),
      });
      return makeJson({
        provider,
        session_id: sessionId,
        checkout_url: `https://checkout.${provider.toLowerCase()}.example/pay/${sessionId}`,
        status: 'REQUIRES_CONFIRMATION',
        external_reference: extRef,
      }, 201);
    }

    if (pathname === '/api/v1/subscriptions/gateways/transactions' && method === 'GET') {
      return makeJson(gatewayTransactions);
    }
    if (pathname === '/api/v1/subscriptions/webhooks/events' && method === 'GET') {
      return makeJson(webhookEvents);
    }

    // Helper for admin sandbox webhook verification test (signs payload server-side with sandbox secret)
    if (pathname === '/api/v1/subscriptions/gateways/sandbox-simulate-webhook' && method === 'POST') {
      const provider = String(body.provider ?? 'STRIPE').toUpperCase();
      const secret = (provider === 'STRIPE' ? process.env.STRIPE_WEBHOOK_SECRET : process.env.RAZORPAY_WEBHOOK_SECRET) || sandboxSecrets[provider];
      const payloadObj = {
        id: String(body.event_id ?? `evt_sbx_${crypto.randomUUID().slice(0, 10)}`),
        type: String(body.event_type ?? 'payment.succeeded'),
        data: {
          tenant_id: body.tenant_id,
          invoice_id: body.invoice_id,
          amount: body.amount,
          currency: body.currency ?? 'AED',
          transaction_ref: `tx_${crypto.randomUUID().slice(0, 10)}`,
          failure_category: body.failure_category,
          failure_reason: body.failure_reason,
        },
      };
      const raw = JSON.stringify(payloadObj);
      const sig = signWebhookPayload(raw, secret, provider === 'STRIPE' ? 'stripe' : 'raw');
      return handleWebhook(provider, raw, sig);
    }

    // --- 4F. Dunning & Recurring Billing ---
    if (pathname === '/api/v1/subscriptions/dunning/policy' && method === 'GET') {
      return makeJson(dunningPolicy);
    }
    if (pathname === '/api/v1/subscriptions/dunning/policy' && method === 'PUT') {
      dunningPolicy = {
        ...dunningPolicy,
        retry_intervals_days_json: String(body.retry_intervals_days_json ?? dunningPolicy.retry_intervals_days_json),
        max_retries: Math.max(1, Number(body.max_retries ?? dunningPolicy.max_retries)),
        grace_period_days: Math.max(0, Number(body.grace_period_days ?? dunningPolicy.grace_period_days)),
        final_action: (String(body.final_action ?? dunningPolicy.final_action).toUpperCase() as DunningPolicyV2['final_action']),
        stop_on_permanent_failure: body.stop_on_permanent_failure !== false,
      };
      addAudit(null, actor, 'DUNNING_POLICY_UPDATED', 'SUBSCRIPTION_DUNNING_POLICY', 'DEFAULT', null, dunningPolicy);
      return makeJson(dunningPolicy);
    }
    if (pathname === '/api/v1/subscriptions/dunning/attempts' && method === 'GET') {
      return makeJson(dunningAttempts);
    }
    const dunRetry = pathname.match(/^\/api\/v1\/subscriptions\/dunning\/attempts\/([^/]+)\/retry$/);
    if (dunRetry && method === 'POST') {
      const attempt = dunningAttempts.find((d) => d.id === dunRetry[1]);
      if (!attempt) return makeErr(404, 'NOT_FOUND', 'Dunning attempt not found');
      if (attempt.status !== 'SCHEDULED') return makeErr(400, 'INVALID_STATE', 'Only SCHEDULED attempts can be retried');
      attempt.executed_at = new Date().toISOString();
      const succeed = body.succeed !== false;
      if (succeed) {
        attempt.status = 'RETRIED_SUCCESS';
        attempt.next_retry_at = null;
        const inv = invoices.find((i) => i.id === attempt.invoice_id);
        if (inv && inv.amount_due > 0) {
          const amt = inv.amount_due;
          payments.unshift({
            id: uid('pay'),
            tenant_id: attempt.tenant_id,
            invoice_id: inv.id,
            payment_ref: `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            amount: amt,
            refunded_amount: 0,
            currency: inv.currency,
            gateway: 'STRIPE',
            payment_method: 'CARD',
            payment_source: 'GATEWAY_VERIFIED',
            gateway_tx_ref: `pi_rec_${crypto.randomUUID().slice(0, 8)}`,
            status: 'CAPTURED',
            reconciliation_status: 'RECONCILED',
            failure_category: null,
            failure_reason: null,
            created_at: new Date().toISOString(),
          });
          applyPaymentToInvoice(inv.id, amt);
        }
        const sub = subscriptions.get(attempt.tenant_id);
        if (sub && ['PAST_DUE', 'SUSPENDED'].includes(sub.status)) {
          const prev = sub.status;
          sub.status = 'ACTIVE';
          sub.usable = true;
          addHistory(sub, prev, sub.plan_code, actor.username, `Recovered via dunning retry #${attempt.attempt_number}`);
        }
        dispatchNotification(attempt.tenant_id, 'SUBSCRIPTION_REACTIVATED', `rec:${attempt.id}`, {});
        return makeJson(attempt);
      } else {
        attempt.status = 'RETRIED_FAILED';
        const next = recordFailedRenewalAndScheduleDunning(
          attempt.tenant_id,
          attempt.invoice_id,
          attempt.failure_category,
          `Retry #${attempt.attempt_number} declined`,
          actor
        );
        return makeJson(next);
      }
    }
    const dunCancel = pathname.match(/^\/api\/v1\/subscriptions\/dunning\/attempts\/([^/]+)\/cancel$/);
    if (dunCancel && method === 'POST') {
      const attempt = dunningAttempts.find((d) => d.id === dunCancel[1]);
      if (!attempt) return makeErr(404, 'NOT_FOUND', 'Dunning attempt not found');
      attempt.status = 'CANCELLED';
      attempt.next_retry_at = null;
      return makeJson(attempt);
    }

    // Idempotent Recurring Billing Sweep (clock-controllable for E2E testing!)
    if (pathname === '/api/v1/subscriptions/recurring/run' && method === 'POST') {
      const evalTime = body.evaluation_time ? new Date(String(body.evaluation_time)) : new Date();
      const evalMs = evalTime.getTime();
      let renewalsProcessed = 0;
      let skippedIdempotent = 0;
      let scheduledChangesApplied = 0;
      let cancellationsCompleted = 0;
      let trialsExpired = 0;

      for (const sub of Array.from(subscriptions.values())) {
        // 1. End-of-term cancellation
        if (sub.cancel_at_period_end && new Date(sub.billing_period_end).getTime() <= evalMs && ['ACTIVE', 'TRIAL', 'PAST_DUE'].includes(sub.status)) {
          const prev = sub.status;
          sub.status = 'CANCELLED';
          sub.usable = false;
          sub.cancel_at_period_end = false;
          sub.cancelled_at = evalTime.toISOString();
          addHistory(sub, prev, sub.plan_code, 'recurring-scheduler', 'End-of-term cancellation completed');
          dispatchNotification(sub.tenant_id, 'SUBSCRIPTION_CANCELLED', `eot:${sub.tenant_id}:${evalTime.toISOString().slice(0, 10)}`, {});
          cancellationsCompleted++;
          continue;
        }

        // 2. Trial expiry
        if (sub.status === 'TRIAL' && sub.trial_end && new Date(sub.trial_end).getTime() <= evalMs) {
          if (billingSettings.trial_expiry_policy === 'CONVERT_IF_AUTHORIZED' && sub.auto_renew) {
            sub.status = 'ACTIVE';
            sub.billing_period_start = evalTime.toISOString();
            sub.billing_period_end = advanceBillingPeriod(sub.billing_period_start, sub.billing_cycle);
            sub.renewal_date = sub.billing_period_end;
            sub.valid_until = sub.billing_period_end;
            addHistory(sub, 'TRIAL', sub.plan_code, 'recurring-scheduler', 'Auto-converted trial');
            renewalsProcessed++;
          } else {
            const nextStatus = billingSettings.trial_expiry_policy === 'SUSPEND' ? 'SUSPENDED' : 'EXPIRED';
            sub.status = nextStatus;
            sub.usable = false;
            addHistory(sub, 'TRIAL', sub.plan_code, 'recurring-scheduler', `Trial ended (${billingSettings.trial_expiry_policy})`);
            dispatchNotification(sub.tenant_id, 'TRIAL_EXPIRED', `texp:${sub.tenant_id}`, {});
            trialsExpired++;
          }
          continue;
        }

        // 3. Scheduled plan change
        if (sub.scheduled_plan_code && sub.scheduled_change_at && new Date(sub.scheduled_change_at).getTime() <= evalMs && sub.status === 'ACTIVE') {
          const target = findPlan(sub.scheduled_plan_code);
          if (target) {
            const prevPlan = sub.plan_code;
            sub.plan_id = target.id;
            sub.plan_code = target.plan_code;
            sub.plan_name = target.name;
            sub.plan_version_id = target.versions[0]?.id ?? sub.plan_version_id;
            sub.plan_version_number = target.version;
            sub.price_amount = target.price;
            sub.billing_cycle = target.billing_cycle;
            sub.currency = target.currency;
            sub.scheduled_plan_code = null;
            sub.scheduled_change_at = null;
            addHistory(sub, 'ACTIVE', prevPlan, 'recurring-scheduler', `Scheduled plan change to ${target.plan_code}`);
            scheduledChangesApplied++;
          }
        }

        // 4. Recurring renewal (strictly idempotent per billing_period_key)
        if (sub.status === 'ACTIVE' && sub.auto_renew && new Date(sub.billing_period_end).getTime() <= evalMs) {
          const periodKey = `${sub.plan_code}:${sub.billing_period_end.slice(0, 10)}`;
          if (billingAttempts.some((a) => a.tenant_id === sub.tenant_id && a.billing_period_key === periodKey && a.status === 'SUCCEEDED')) {
            skippedIdempotent++;
            continue;
          }
          const nextStart = sub.billing_period_end;
          const nextEnd = advanceBillingPeriod(nextStart, sub.billing_cycle);
          const inv = generateInvoiceInternal({
            tenantId: sub.tenant_id,
            invoiceType: 'RENEWAL',
            planCode: sub.plan_code,
            planVersionNumber: sub.plan_version_number,
            billingPeriodStart: nextStart,
            billingPeriodEnd: nextEnd,
            currency: sub.currency,
            idempotencyKey: `renew:${sub.tenant_id}:${periodKey}`,
            autoFinalize: true,
            notes: `Automated recurring renewal (${periodKey})`,
            actor,
          });
          billingAttempts.unshift({
            id: uid('ba'),
            tenant_id: sub.tenant_id,
            billing_period_key: periodKey,
            invoice_id: inv.id,
            attempt_number: 1,
            status: 'SUCCEEDED',
            executed_at: evalTime.toISOString(),
          });
          sub.billing_period_start = nextStart;
          sub.billing_period_end = nextEnd;
          sub.renewal_date = nextEnd;
          sub.valid_until = nextEnd;
          addHistory(sub, 'ACTIVE', sub.plan_code, 'recurring-scheduler', `Renewed cycle ${periodKey}`);
          dispatchNotification(sub.tenant_id, 'RENEWAL_SUCCESSFUL', `ren:${sub.tenant_id}:${periodKey}`, {});
          renewalsProcessed++;
        }
      }

      return makeJson({
        evaluated_at: evalTime.toISOString(),
        renewals_processed: renewalsProcessed,
        renewals_skipped_idempotent: skippedIdempotent,
        scheduled_changes_applied: scheduledChangesApplied,
        cancellations_completed: cancellationsCompleted,
        trials_expired: trialsExpired,
        dunning_retries_executed: 0,
      });
    }

    // --- 4G. Coupons & Tax ---
    if (pathname === '/api/v1/subscriptions/coupons' && method === 'GET') return makeJson(coupons);
    if (pathname === '/api/v1/subscriptions/coupons' && method === 'POST') {
      const code = String(body.code ?? '').trim().toUpperCase();
      if (!code) return makeErr(400, 'INVALID_COUPON', 'Coupon code is required');
      const existing = coupons.find((c) => c.code === code);
      const record: CouponV2 = {
        id: existing?.id ?? uid('cpn'),
        code,
        name: String(body.name ?? code),
        description: body.description ? String(body.description) : null,
        discount_type: body.discount_type === 'FIXED_AMOUNT' ? 'FIXED_AMOUNT' : 'PERCENTAGE',
        discount_value: roundMoney(Number(body.discount_value ?? 10)),
        currency: body.currency ? String(body.currency).toUpperCase() : null,
        applies_to: (String(body.applies_to ?? 'FIRST_INVOICE').toUpperCase() as CouponV2['applies_to']),
        duration_months: body.duration_months ? Number(body.duration_months) : null,
        applicable_plan_codes_json: String(body.applicable_plan_codes_json ?? '[]'),
        restricted_tenant_id: body.restricted_tenant_id ? String(body.restricted_tenant_id) : null,
        max_redemptions: body.max_redemptions ? Number(body.max_redemptions) : null,
        current_redemptions: existing?.current_redemptions ?? 0,
        min_purchase_amount: roundMoney(Number(body.min_purchase_amount ?? 0)),
        stackable: Boolean(body.stackable),
        valid_from: body.valid_from ? String(body.valid_from) : nowIso,
        valid_until: body.valid_until ? String(body.valid_until) : null,
        status: (String(body.status ?? 'ACTIVE').toUpperCase() as CouponV2['status']),
      };
      if (existing) Object.assign(existing, record);
      else coupons.unshift(record);
      addAudit(null, actor, 'COUPON_SAVED', 'SUBSCRIPTION_COUPON', record.code, null, record);
      return makeJson(record, 201);
    }
    if (pathname === '/api/v1/subscriptions/coupons/validate' && method === 'POST') {
      const code = String(body.code ?? '').trim().toUpperCase();
      const cpn = coupons.find((c) => c.code === code) ?? null;
      return makeJson({
        coupon_code: code,
        ...evaluateCoupon({
          coupon: cpn,
          subtotal: Number(body.subtotal ?? 0),
          currency: String(body.currency ?? 'AED'),
          planCode: body.plan_code ? String(body.plan_code) : null,
          tenantId: body.tenant_id ? String(body.tenant_id) : null,
          alreadyHasDiscount: Boolean(body.already_has_discount),
        }),
      });
    }
    if (pathname === '/api/v1/subscriptions/coupons/redemptions' && method === 'GET') {
      return makeJson(couponRedemptions);
    }

    if (pathname === '/api/v1/subscriptions/tax/configs' && method === 'GET') return makeJson(taxConfigs);
    if (pathname === '/api/v1/subscriptions/tax/configs' && method === 'POST') {
      const taxCode = String(body.tax_code ?? '').trim().toUpperCase();
      if (!taxCode) return makeErr(400, 'INVALID_TAX', 'tax_code is required');
      const existing = taxConfigs.find((t) => t.tax_code === taxCode);
      const rec: TaxConfigV2 = {
        id: existing?.id ?? uid('tax'),
        tax_code: taxCode,
        name: String(body.name ?? taxCode),
        jurisdiction_country: String(body.jurisdiction_country ?? 'AE').toUpperCase(),
        jurisdiction_region: body.jurisdiction_region ? String(body.jurisdiction_region) : null,
        category: String(body.category ?? 'SAAS_SUBSCRIPTION'),
        rate_pct: Number(body.rate_pct ?? 0),
        inclusive: Boolean(body.inclusive),
        components_json: String(body.components_json ?? '[]'),
        registration_number: body.registration_number ? String(body.registration_number) : null,
        active: body.active !== false,
      };
      if (existing) Object.assign(existing, rec);
      else taxConfigs.push(rec);
      addAudit(null, actor, 'TAX_CONFIG_SAVED', 'SUBSCRIPTION_TAX_CONFIG', rec.tax_code, null, rec);
      return makeJson(rec, 201);
    }
    if (pathname === '/api/v1/subscriptions/tax/calculate' && method === 'POST') {
      const tc = body.tax_code ? taxConfigs.find((t) => t.tax_code.toUpperCase() === String(body.tax_code).toUpperCase()) ?? null : null;
      const prof = body.tenant_id ? billingProfiles.get(String(body.tenant_id)) : undefined;
      return makeJson(
        calculateTaxAmount({
          amount: Number(body.amount ?? 0),
          taxConfig: tc ?? taxConfigs[0],
          taxExempt: prof?.tax_exempt ?? false,
          overrideInclusive: typeof body.inclusive === 'boolean' ? body.inclusive : undefined,
        })
      );
    }

    // --- 4H. Billing Profiles, Usage, Notifications, Settings, Audit ---
    if (pathname === '/api/v1/subscriptions/billing-profiles' && method === 'GET') {
      return makeJson(Array.from(billingProfiles.values()));
    }
    const bpMatch = pathname.match(/^\/api\/v1\/subscriptions\/billing-profiles\/([^/]+)$/);
    if (bpMatch && method === 'PUT') {
      const tid = bpMatch[1];
      const existing = billingProfiles.get(tid);
      const updated: BillingProfileV2 = {
        id: existing?.id ?? uid('bp'),
        tenant_id: tid,
        legal_name: String(body.legal_name ?? existing?.legal_name ?? tid),
        billing_email: String(body.billing_email ?? existing?.billing_email ?? `billing@${tid}.example`),
        billing_contact_name: body.billing_contact_name !== undefined ? String(body.billing_contact_name) : (existing?.billing_contact_name ?? null),
        billing_phone: body.billing_phone !== undefined ? String(body.billing_phone) : (existing?.billing_phone ?? null),
        address_line1: body.address_line1 !== undefined ? String(body.address_line1) : (existing?.address_line1 ?? null),
        address_line2: body.address_line2 !== undefined ? String(body.address_line2) : (existing?.address_line2 ?? null),
        city: body.city !== undefined ? String(body.city) : (existing?.city ?? null),
        state_region: body.state_region !== undefined ? String(body.state_region) : (existing?.state_region ?? null),
        postal_code: body.postal_code !== undefined ? String(body.postal_code) : (existing?.postal_code ?? null),
        country_code: String(body.country_code ?? existing?.country_code ?? 'AE').toUpperCase(),
        tax_id: body.tax_id !== undefined ? String(body.tax_id) : (existing?.tax_id ?? null),
        tax_exempt: Boolean(body.tax_exempt),
        tax_exemption_reason: body.tax_exemption_reason ? String(body.tax_exemption_reason) : null,
        preferred_currency: String(body.preferred_currency ?? existing?.preferred_currency ?? 'AED').toUpperCase(),
        invoice_delivery_pref: String(body.invoice_delivery_pref ?? existing?.invoice_delivery_pref ?? 'EMAIL_PDF'),
        payment_terms_days: Math.max(1, Number(body.payment_terms_days ?? existing?.payment_terms_days ?? 14)),
        gateway_customer_ref: existing?.gateway_customer_ref ?? null,
        payment_method_brand: existing?.payment_method_brand ?? null,
        payment_method_last4: existing?.payment_method_last4 ?? null,
        payment_method_exp: existing?.payment_method_exp ?? null,
      };
      billingProfiles.set(tid, updated);
      addAudit(tid, actor, 'BILLING_PROFILE_UPDATED', 'BILLING_PROFILE', tid, existing ?? null, updated);
      return makeJson(updated);
    }

    const usageBreakMatch = pathname.match(/^\/api\/v1\/subscriptions\/usage\/([^/]+)\/breakdown$/);
    if (usageBreakMatch && method === 'GET') {
      return makeJson(computeUsageRows(usageBreakMatch[1], searchParams.get('periodKey')));
    }
    const usageEventMatch = pathname.match(/^\/api\/v1\/subscriptions\/usage\/([^/]+)\/events$/);
    if (usageEventMatch && method === 'POST') {
      const tid = usageEventMatch[1];
      const quotaCode = String(body.quota_code ?? '').trim().toUpperCase();
      const qty = Number(body.quantity ?? 0);
      if (!quotaCode || qty <= 0) return makeErr(400, 'INVALID_USAGE', 'quota_code and positive quantity required');
      const pKey = String(body.period_key ?? new Date().toISOString().slice(0, 7));
      const idem = String(body.idempotency_key ?? uid('idem'));
      const existing = usageEvents.find((e) => e.tenant_id === tid && e.idempotency_key === idem);
      if (existing) return makeJson(existing);
      const ev: UsageEventRecord = {
        id: uid('uev'),
        tenant_id: tid,
        quota_code: quotaCode,
        quantity: qty,
        period_key: pKey,
        idempotency_key: idem,
        source_module: String(body.source_module ?? 'ERP'),
        recorded_at: new Date().toISOString(),
      };
      usageEvents.unshift(ev);
      return makeJson(ev, 201);
    }

    if (pathname === '/api/v1/subscriptions/notifications/configs' && method === 'GET') return makeJson(notificationConfigs);
    const notifCfgMatch = pathname.match(/^\/api\/v1\/subscriptions\/notifications\/configs\/([^/]+)$/);
    if (notifCfgMatch && method === 'PUT') {
      const cfg = notificationConfigs.find((n) => n.event_code === notifCfgMatch[1].toUpperCase());
      if (!cfg) return makeErr(404, 'NOT_FOUND', 'Notification event not found');
      cfg.enabled = body.enabled !== false;
      if (body.recipient_rule) cfg.recipient_rule = String(body.recipient_rule);
      if (body.reminder_offset_days !== undefined) cfg.reminder_offset_days = Math.max(0, Number(body.reminder_offset_days));
      if (body.subject_template) cfg.subject_template = String(body.subject_template);
      if (body.body_template) cfg.body_template = String(body.body_template);
      return makeJson(cfg);
    }
    if (pathname === '/api/v1/subscriptions/notifications/logs' && method === 'GET') return makeJson(notificationLogs);
    const notifRetryMatch = pathname.match(/^\/api\/v1\/subscriptions\/notifications\/logs\/([^/]+)\/retry$/);
    if (notifRetryMatch && method === 'POST') {
      const log = notificationLogs.find((l) => l.id === notifRetryMatch[1]);
      if (!log) return makeErr(404, 'NOT_FOUND', 'Notification log not found');
      log.attempt_count += 1;
      log.status = 'RETRIED';
      log.error_message = null;
      return makeJson(log);
    }

    if (pathname === '/api/v1/subscriptions/settings' && method === 'GET') return makeJson(billingSettings);
    if (pathname === '/api/v1/subscriptions/settings' && method === 'PUT') {
      const prev = { ...billingSettings };
      billingSettings = { ...billingSettings, ...(body as Partial<BillingSettingsV2>), id: 'DEFAULT' };
      addAudit(null, actor, 'BILLING_SETTINGS_UPDATED', 'BILLING_SETTINGS', 'DEFAULT', prev, billingSettings);
      return makeJson(billingSettings);
    }

    if (pathname === '/api/v1/subscriptions/audit' && method === 'GET') {
      const tid = searchParams.get('tenantId');
      const op = searchParams.get('operation');
      return makeJson(
        auditEvents.filter(
          (a) => (!tid || a.tenant_id === tid) && (!op || a.operation.toUpperCase().includes(op.toUpperCase()))
        )
      );
    }

    // --- 4I. Core Tenant Subscription Management (preserves 100% of V1 paths + V2 actions) ---
    if (pathname === '/api/v1/subscriptions' && method === 'GET') {
      return makeJson(Array.from(subscriptions.values()));
    }

    const tenantSubMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)$/);
    if (tenantSubMatch && method === 'GET') {
      const sub = subscriptions.get(tenantSubMatch[1]);
      return sub ? makeJson(sub) : makeErr(404, 'SUBSCRIPTION_NOT_FOUND', 'No subscription assigned');
    }

    const tenantEntMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/entitlements$/);
    if (tenantEntMatch && method === 'GET') {
      return makeJson(buildEntitlementSnapshot(tenantEntMatch[1]));
    }
    const tenantEntOverride = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/entitlements\/override$/);
    if (tenantEntOverride && method === 'PUT') {
      const sub = subscriptions.get(tenantEntOverride[1]);
      if (!sub) return makeErr(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription not found');
      const fk = String(body.feature_key ?? '').trim().toUpperCase();
      if (!fk) return makeErr(400, 'INVALID_FEATURE', 'feature_key required');
      sub.feature_overrides[fk] = {
        enabled: Boolean(body.enabled),
        expires_at: body.expires_at ? String(body.expires_at) : null,
      };
      addAudit(sub.tenant_id, actor, 'ENTITLEMENT_OVERRIDE_UPDATED', 'TENANT_ENTITLEMENT', `${sub.tenant_id}:${fk}`, null, sub.feature_overrides[fk]);
      return makeJson(buildEntitlementSnapshot(sub.tenant_id));
    }

    const tenantUsageMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/usage$/);
    if (tenantUsageMatch && method === 'GET') {
      const snap = buildEntitlementSnapshot(tenantUsageMatch[1]);
      return makeJson({ tenant_id: tenantUsageMatch[1], plan_code: snap.plan_code, quotas: snap.quotas });
    }

    const tenantHistMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/history$/);
    if (tenantHistMatch && method === 'GET') {
      return makeJson(history.filter((h) => h.tenant_id === tenantHistMatch[1]));
    }

    const tenantBillHistMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/billing-history$/);
    if (tenantBillHistMatch && method === 'GET') {
      const tid = tenantBillHistMatch[1];
      return makeJson(
        history
          .filter((h) => h.tenant_id === tid)
          .map((h) => {
            const p = h.to_plan_code ? findPlan(h.to_plan_code) : undefined;
            return {
              id: h.id,
              tenant_id: tid,
              event_type: h.from_plan_code && h.to_plan_code && h.from_plan_code !== h.to_plan_code ? 'PLAN_CHANGE' : (h.from_status ? h.to_status : 'PROVISION'),
              plan_code: h.to_plan_code,
              status: h.to_status,
              amount: ['SUSPENDED', 'CANCELLED', 'EXPIRED'].includes(h.to_status) ? 0 : (p?.price ?? 0),
              currency: p?.currency ?? 'AED',
              billing_cycle: p?.billing_cycle ?? 'MONTHLY',
              reason: h.reason,
              recorded_at: h.created_at,
            };
          })
      );
    }

    const tenantProrMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/proration$/);
    if (tenantProrMatch && method === 'GET') {
      const sub = subscriptions.get(tenantProrMatch[1]);
      const target = findPlan(searchParams.get('planCode') ?? '');
      if (!sub || !target) return makeErr(404, 'NOT_FOUND', 'Subscription or plan not found');
      const pr = calculateProration({
        currentPrice: sub.price_amount,
        targetPrice: target.price,
        periodStartIso: sub.billing_period_start,
        periodEndIso: sub.billing_period_end,
      });
      return makeJson({
        tenant_id: sub.tenant_id,
        current_plan_code: sub.plan_code,
        target_plan_code: target.plan_code,
        currency: target.currency,
        current_plan_price: sub.price_amount,
        target_plan_price: target.price,
        total_period_days: pr.totalDays,
        remaining_days: pr.remainingDays,
        unused_credit: pr.unusedCredit,
        prorated_charge: pr.proratedCharge,
        net_amount_due: pr.netAmountDue,
      });
    }

    const tenantPayListMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/payments$/);
    if (tenantPayListMatch && method === 'GET') {
      return makeJson(payments.filter((p) => p.tenant_id === tenantPayListMatch[1]));
    }
    if (tenantPayListMatch && method === 'POST') {
      const tid = tenantPayListMatch[1];
      const amt = roundMoney(Number(body.amount ?? 0));
      if (amt <= 0) return makeErr(400, 'INVALID_AMOUNT', 'Payment amount must be positive');
      const p: SubscriptionPaymentV2 = {
        id: uid('pay'),
        tenant_id: tid,
        invoice_id: body.invoice_id ? String(body.invoice_id) : null,
        payment_ref: `PAY-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        amount: amt,
        refunded_amount: 0,
        currency: String(body.currency ?? 'AED').toUpperCase(),
        gateway: String(body.gateway ?? 'MANUAL').toUpperCase(),
        payment_method: String(body.payment_method ?? 'BANK_TRANSFER').toUpperCase(),
        payment_source: 'MANUAL_RECORDED',
        gateway_tx_ref: null,
        status: 'CAPTURED',
        reconciliation_status: 'RECONCILED',
        failure_category: null,
        failure_reason: null,
        created_at: new Date().toISOString(),
      };
      payments.unshift(p);
      if (p.invoice_id) applyPaymentToInvoice(p.invoice_id, amt);
      addAudit(tid, actor, 'MANUAL_PAYMENT_RECORDED', 'SUBSCRIPTION_PAYMENT', p.payment_ref, null, p);
      return makeJson(p, 201);
    }

    const tenantRefundMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/payments\/([^/]+)\/refund$/);
    if (tenantRefundMatch && method === 'POST') {
      const [, tid, pid] = tenantRefundMatch;
      const payment = payments.find((p) => p.id === pid && p.tenant_id === tid);
      if (!payment) return makeErr(404, 'NOT_FOUND', 'Payment not found');
      const reqAmt = body.refund_amount !== undefined && body.refund_amount !== null ? Number(body.refund_amount) : payment.amount - payment.refunded_amount;
      const check = validateRefundAmount(payment.amount, payment.refunded_amount, reqAmt);
      if (!check.valid) return makeErr(400, 'INVALID_REFUND', check.error ?? 'Invalid refund');
      payment.refunded_amount = check.newTotalRefunded;
      payment.status = check.nextStatus;
      const rf: SubscriptionRefundV2 = {
        id: uid('rfnd'),
        tenant_id: tid,
        payment_id: payment.id,
        invoice_id: payment.invoice_id ?? null,
        refund_ref: `RFND-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
        gateway: payment.gateway,
        gateway_refund_ref: null,
        amount: roundMoney(reqAmt),
        currency: payment.currency,
        status: 'COMPLETED',
        reason: String(body.reason ?? 'Refund'),
        initiated_by_username: actor.username,
        created_at: new Date().toISOString(),
      };
      refunds.unshift(rf);
      addAudit(tid, actor, 'PAYMENT_REFUNDED', 'SUBSCRIPTION_REFUND', rf.refund_ref, null, rf, rf.reason);
      return makeJson(payment);
    }

    // Lifecycle actions
    const lifecycleMatch = pathname.match(/^\/api\/v1\/subscriptions\/([^/]+)\/lifecycle$/);
    if (lifecycleMatch && method === 'POST') {
      const tid = lifecycleMatch[1];
      const action = String(body.action ?? '').trim().toUpperCase();
      const reason = body.reason ? String(body.reason) : null;

      if (action === 'PROVISION' || action === 'PROVISION_TRIAL') {
        const plan = findPlan(String(body.plan_code ?? 'STANDARD'));
        if (!plan || plan.status !== 'ACTIVE') return makeErr(400, 'INVALID_PLAN', 'Active published plan required');
        const isTrial = action === 'PROVISION_TRIAL' || Boolean(body.start_trial);
        const existingSub = subscriptions.get(tid);
        if (isTrial && billingSettings.prevent_repeat_trials && existingSub?.had_trial) {
          return makeErr(400, 'REPEAT_TRIAL_BLOCKED', 'Tenant has already consumed a trial period');
        }
        const startIso = new Date().toISOString();
        const trialEnd = isTrial ? plusDays(plan.trial_days || billingSettings.default_trial_days) : null;
        const periodEnd = isTrial && trialEnd ? trialEnd : advanceBillingPeriod(startIso, plan.billing_cycle);
        const latestVer = plan.versions[0];
        const sub: TenantSubRecord = {
          tenant_id: tid,
          plan_id: plan.id,
          plan_code: plan.plan_code,
          plan_name: plan.name,
          plan_version_id: latestVer?.id ?? `pv-${plan.plan_code.toLowerCase()}-1`,
          plan_version_number: latestVer?.version_number ?? plan.version,
          status: isTrial ? 'TRIAL' : 'ACTIVE',
          start_date: startIso,
          trial_end: trialEnd,
          billing_period_start: startIso,
          billing_period_end: periodEnd,
          renewal_date: periodEnd,
          auto_renew: body.auto_renew !== undefined ? Boolean(body.auto_renew) : !isTrial,
          cancel_at_period_end: false,
          scheduled_plan_code: null,
          scheduled_change_at: null,
          billing_cycle: plan.billing_cycle,
          currency: plan.currency,
          price_amount: latestVer?.price ?? plan.price,
          max_users: plan.quotas.find((q) => q.quota_code === 'USERS')?.quota_limit ?? 0,
          valid_until: periodEnd,
          usable: true,
          cancelled_at: null,
          change_reason: reason ?? (isTrial ? 'Trial provisioned' : 'Commercial subscription provisioned'),
          coupon_code: body.coupon_code ? String(body.coupon_code) : null,
          had_trial: isTrial || Boolean(existingSub?.had_trial),
          feature_overrides: {},
        };
        subscriptions.set(tid, sub);
        addHistory(sub, null, null, actor.username, sub.change_reason);
        addAudit(tid, actor, isTrial ? 'TRIAL_PROVISIONED' : 'SUBSCRIPTION_PROVISIONED', 'TENANT_SUBSCRIPTION', tid, null, sub, sub.change_reason);
        dispatchNotification(tid, isTrial ? 'TRIAL_STARTED' : 'SUBSCRIPTION_PROVISIONED', `prov:${tid}:${startIso.slice(0, 10)}`, {
          plan_name: plan.name,
          trial_end: trialEnd ?? '',
        });

        let generatedInvoice: SubscriptionInvoiceV2 | null = null;
        if (!isTrial && body.generate_invoice !== false) {
          generatedInvoice = generateInvoiceInternal({
            tenantId: tid,
            invoiceType: 'INITIAL',
            planCode: plan.plan_code,
            planVersionNumber: sub.plan_version_number,
            billingPeriodStart: startIso,
            billingPeriodEnd: periodEnd,
            currency: plan.currency,
            couponCode: body.coupon_code ? String(body.coupon_code) : null,
            autoFinalize: true,
            notes: `Initial invoice for ${plan.name}`,
            actor,
          });
        }
        return makeJson({ ...sub, initial_invoice: generatedInvoice }, 201);
      }

      const sub = subscriptions.get(tid);
      if (!sub) return makeErr(404, 'SUBSCRIPTION_NOT_FOUND', 'Subscription not found');

      if (action === 'EXTEND_TRIAL') {
        if (sub.status !== 'TRIAL') return makeErr(400, 'INVALID_STATE', 'Only TRIAL subscriptions can be extended');
        const extraDays = Math.max(1, Math.min(90, Number(body.extra_days ?? 7)));
        const base = sub.trial_end ? new Date(sub.trial_end) : new Date();
        const nextEnd = plusDays(extraDays, base);
        sub.trial_end = nextEnd;
        sub.billing_period_end = nextEnd;
        sub.valid_until = nextEnd;
        sub.change_reason = reason ?? `Trial extended by ${extraDays} days`;
        addHistory(sub, 'TRIAL', sub.plan_code, actor.username, sub.change_reason);
        return makeJson(sub);
      }

      if (action === 'CONVERT_TRIAL') {
        if (sub.status !== 'TRIAL') return makeErr(400, 'INVALID_STATE', 'Only TRIAL subscriptions can be converted');
        const targetPlan = body.plan_code ? findPlan(String(body.plan_code)) : findPlan(sub.plan_code);
        if (!targetPlan) return makeErr(404, 'PLAN_NOT_FOUND', 'Plan not found');
        const prevPlan = sub.plan_code;
        const startIso = new Date().toISOString();
        const endIso = advanceBillingPeriod(startIso, targetPlan.billing_cycle);
        sub.plan_id = targetPlan.id;
        sub.plan_code = targetPlan.plan_code;
        sub.plan_name = targetPlan.name;
        sub.plan_version_id = targetPlan.versions[0]?.id ?? sub.plan_version_id;
        sub.plan_version_number = targetPlan.version;
        sub.price_amount = targetPlan.price;
        sub.currency = targetPlan.currency;
        sub.status = 'ACTIVE';
        sub.auto_renew = true;
        sub.billing_period_start = startIso;
        sub.billing_period_end = endIso;
        sub.renewal_date = endIso;
        sub.valid_until = endIso;
        sub.usable = true;
        addHistory(sub, 'TRIAL', prevPlan, actor.username, reason ?? 'Converted trial to paid');
        const inv = generateInvoiceInternal({
          tenantId: tid,
          invoiceType: 'INITIAL',
          planCode: targetPlan.plan_code,
          planVersionNumber: sub.plan_version_number,
          currency: targetPlan.currency,
          couponCode: body.coupon_code ? String(body.coupon_code) : null,
          autoFinalize: true,
          notes: `Trial conversion invoice for ${targetPlan.name}`,
          actor,
        });
        return makeJson({ ...sub, conversion_invoice: inv });
      }

      if (action === 'CHANGE_PLAN') {
        const target = findPlan(String(body.plan_code ?? ''));
        if (!target || target.status !== 'ACTIVE') return makeErr(400, 'INVALID_PLAN', 'Active plan required');
        if (target.plan_code === sub.plan_code) return makeErr(400, 'SAME_PLAN', 'Already on target plan');
        const pr = calculateProration({
          currentPrice: sub.price_amount,
          targetPrice: target.price,
          periodStartIso: sub.billing_period_start,
          periodEndIso: sub.billing_period_end,
        });
        const prevPlan = sub.plan_code;
        const prevPrice = sub.price_amount;
        sub.plan_id = target.id;
        sub.plan_code = target.plan_code;
        sub.plan_name = target.name;
        sub.plan_version_id = target.versions[0]?.id ?? sub.plan_version_id;
        sub.plan_version_number = target.version;
        sub.price_amount = target.price;
        sub.currency = target.currency;
        sub.billing_cycle = target.billing_cycle;
        sub.max_users = target.quotas.find((q) => q.quota_code === 'USERS')?.quota_limit ?? 0;
        addHistory(sub, sub.status, prevPlan, actor.username, reason ?? `Plan changed ${prevPlan} -> ${target.plan_code}`);
        addAudit(tid, actor, 'PLAN_CHANGED', 'TENANT_SUBSCRIPTION', tid, { plan_code: prevPlan, price: prevPrice }, { plan_code: target.plan_code, price: target.price }, reason);

        let prorationInvoice: SubscriptionInvoiceV2 | null = null;
        if (pr.netAmountDue > 0) {
          prorationInvoice = generateInvoiceInternal({
            tenantId: tid,
            invoiceType: 'UPGRADE',
            planCode: target.plan_code,
            planVersionNumber: sub.plan_version_number,
            currency: target.currency,
            autoFinalize: true,
            notes: `Prorated upgrade ${prevPlan} -> ${target.plan_code} (${pr.remainingDays}/${pr.totalDays} days)`,
            lines: [
              { line_type: 'PRORATION_CREDIT', description: `Unused credit for ${prevPlan}`, quantity: 1, unit_price: -pr.unusedCredit },
              { line_type: 'PRORATION_CHARGE', description: `Prorated charge for ${target.plan_code}`, quantity: 1, unit_price: pr.proratedCharge },
            ],
            actor,
          });
        }
        dispatchNotification(tid, target.price >= prevPrice ? 'SUBSCRIPTION_UPGRADED' : 'SUBSCRIPTION_DOWNGRADED', `pc:${tid}:${Date.now()}`, {
          plan_name: target.name,
        });
        return makeJson({ ...sub, proration_invoice: prorationInvoice });
      }

      if (action === 'SCHEDULE_PLAN_CHANGE') {
        const target = findPlan(String(body.plan_code ?? ''));
        if (!target) return makeErr(404, 'PLAN_NOT_FOUND', 'Target plan not found');
        sub.scheduled_plan_code = target.plan_code;
        sub.scheduled_change_at = sub.billing_period_end;
        sub.change_reason = reason ?? `Scheduled plan change to ${target.plan_code} at period end`;
        addHistory(sub, sub.status, sub.plan_code, actor.username, sub.change_reason);
        return makeJson(sub);
      }

      if (action === 'CANCEL_AT_PERIOD_END') {
        sub.cancel_at_period_end = true;
        sub.auto_renew = false;
        sub.change_reason = reason ?? 'Scheduled end-of-term cancellation';
        addHistory(sub, sub.status, sub.plan_code, actor.username, sub.change_reason);
        return makeJson(sub);
      }

      if (action === 'RENEW') {
        const prev = sub.status;
        const nextStart = new Date(sub.billing_period_end).getTime() > Date.now() ? sub.billing_period_end : new Date().toISOString();
        const nextEnd = advanceBillingPeriod(nextStart, sub.billing_cycle);
        sub.status = 'ACTIVE';
        sub.usable = true;
        sub.billing_period_start = nextStart;
        sub.billing_period_end = nextEnd;
        sub.renewal_date = nextEnd;
        sub.valid_until = nextEnd;
        sub.cancelled_at = null;
        sub.cancel_at_period_end = false;
        addHistory(sub, prev, sub.plan_code, actor.username, reason ?? 'Renewed subscription');
        return makeJson(sub);
      }

      const actionMap: Record<string, string> = {
        SUSPEND: 'SUSPENDED',
        REACTIVATE: 'ACTIVE',
        MARK_PAST_DUE: 'PAST_DUE',
        EXPIRE: 'EXPIRED',
        CANCEL: 'CANCELLED',
      };
      const targetStatus = actionMap[action];
      if (!targetStatus) return makeErr(400, 'INVALID_ACTION', `Unknown lifecycle action: ${action}`);
      const allowed = LIFECYCLE_TRANSITIONS[sub.status] ?? new Set<string>();
      if (!allowed.has(targetStatus)) {
        return makeErr(400, 'INVALID_TRANSITION', `Invalid transition: ${sub.status} -> ${targetStatus}`);
      }
      const prev = sub.status;
      sub.status = targetStatus;
      sub.usable = targetStatus === 'ACTIVE' || targetStatus === 'TRIAL';
      if (targetStatus === 'CANCELLED') sub.cancelled_at = new Date().toISOString();
      if (targetStatus === 'ACTIVE') {
        sub.cancelled_at = null;
        sub.cancel_at_period_end = false;
      }
      sub.change_reason = reason;
      addHistory(sub, prev, sub.plan_code, actor.username, reason);
      addAudit(tid, actor, `SUBSCRIPTION_${targetStatus}`, 'TENANT_SUBSCRIPTION', tid, { status: prev }, { status: targetStatus }, reason);
      return makeJson(sub);
    }

    return makeErr(404, 'NOT_FOUND', `Unhandled subscription endpoint: ${method} ${pathname}`);
  }

  return {
    handle,
    sandboxSecrets,
    state: {
      plans,
      subscriptions,
      billingProfiles,
      invoices,
      creditNotes,
      payments,
      refunds,
      gateways,
      gatewayTransactions,
      webhookEvents,
      dunningAttempts,
      coupons,
      taxConfigs,
      notificationConfigs,
      notificationLogs,
      auditEvents,
    },
  };
}
