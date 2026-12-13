/**
 * Shared TypeScript types for Subscription Management V2 (18 Admin Modules + Customer Portal).
 */

export type BillingCycle = 'MONTHLY' | 'QUARTERLY' | 'HALF_YEARLY' | 'ANNUAL' | 'CUSTOM';
export type PricingModel = 'FLAT' | 'PER_SEAT' | 'TIERED' | 'USAGE_BASED' | 'HYBRID';
export type SubscriptionLifecycleStatus =
  | 'DRAFT'
  | 'PENDING_ACTIVATION'
  | 'TRIAL'
  | 'ACTIVE'
  | 'PAST_DUE'
  | 'GRACE_PERIOD'
  | 'SUSPENDED'
  | 'CANCELLED'
  | 'EXPIRED';

export interface PlanQuotaConfig {
  quota_code: string;
  quota_limit: number | null;
  reset_period: string;
  soft_warning_pct: number;
  enforcement_policy: 'HARD_BLOCK' | 'SOFT_WARN' | 'OVERAGE_BILL';
  overage_unit_price: number;
}

export interface PlanVersionSnapshot {
  id: string;
  plan_id: string;
  plan_code: string;
  version_number: number;
  status: string;
  name: string;
  description: string | null;
  pricing_model: PricingModel;
  billing_cycle: BillingCycle;
  currency: string;
  price: number;
  setup_fee: number;
  intro_price: number | null;
  intro_cycles: number | null;
  overage_rate: number;
  tax_inclusive: boolean;
  trial_eligible: boolean;
  trial_days: number;
  features_json: string;
  quotas_json: string;
  effective_from: string;
  published_by_username: string;
  change_summary: string | null;
  created_at: string;
}

export interface PlanDetailV2 {
  id: string;
  plan_code: string;
  name: string;
  description: string | null;
  tier: string;
  pricing_model: PricingModel;
  billing_cycle: BillingCycle;
  currency: string;
  price: number;
  setup_fee: number;
  intro_price: number | null;
  intro_cycles: number | null;
  overage_rate: number;
  tax_inclusive: boolean;
  default_tax_code: string | null;
  trial_eligible: boolean;
  trial_days: number;
  publicly_visible: boolean;
  sort_order: number;
  status: 'DRAFT' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  version: number;
  scheduled_price: number | null;
  scheduled_price_effective_at: string | null;
  feature_keys: string[];
  quotas: PlanQuotaConfig[];
  active_subscriber_count: number;
  versions: PlanVersionSnapshot[];
}

export interface PlanVersionComparison {
  plan_code: string;
  from_version: number;
  to_version: number;
  from_price: number;
  to_price: number;
  price_delta: number;
  added_features: string[];
  removed_features: string[];
  changed_quotas: Record<string, string>;
}

export interface PlanPublishImpact {
  plan_code: string;
  current_version: number;
  next_version: number;
  active_subscribers_pinned_to_older_versions: number;
  existing_subscribers_auto_migrated: boolean;
  summary: string;
}

export interface SubscriptionInvoiceLine {
  id: string;
  invoice_id: string;
  line_type: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount_amount: number;
  tax_amount: number;
  line_total: number;
  period_start?: string | null;
  period_end?: string | null;
}

export interface SubscriptionInvoiceV2 {
  id: string;
  tenant_id: string;
  invoice_number: string;
  invoice_type: string;
  status: 'DRAFT' | 'FINALIZED' | 'ISSUED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'VOID' | 'UNCOLLECTIBLE';
  plan_code: string | null;
  plan_version_number: number;
  billing_period_start: string | null;
  billing_period_end: string | null;
  issue_date: string;
  due_date: string;
  finalized_at: string | null;
  paid_at: string | null;
  voided_at: string | null;
  currency: string;
  subtotal: number;
  discount_total: number;
  tax_total: number;
  total_amount: number;
  amount_paid: number;
  amount_due: number;
  coupon_code: string | null;
  tax_code: string | null;
  tax_breakdown_json: string;
  billing_snapshot_json: string;
  idempotency_key: string | null;
  notes: string | null;
  lines?: SubscriptionInvoiceLine[];
}

export interface SubscriptionCreditNoteV2 {
  id: string;
  tenant_id: string;
  invoice_id: string;
  credit_note_number: string;
  amount: number;
  currency: string;
  reason: string;
  status: string;
  issued_by_username: string;
  issued_at: string;
}

export interface SubscriptionPaymentV2 {
  id: string;
  tenant_id: string;
  invoice_id?: string | null;
  payment_ref: string;
  amount: number;
  refunded_amount: number;
  currency: string;
  gateway: string;
  payment_method: string;
  payment_source: 'MANUAL_RECORDED' | 'GATEWAY_VERIFIED';
  gateway_tx_ref?: string | null;
  status: 'CAPTURED' | 'FAILED' | 'PARTIALLY_REFUNDED' | 'REFUNDED' | 'PENDING';
  reconciliation_status: 'PENDING' | 'RECONCILED' | 'UNRECONCILED';
  failure_category?: string | null;
  failure_reason?: string | null;
  created_at: string;
}

export interface SubscriptionRefundV2 {
  id: string;
  tenant_id: string;
  payment_id: string;
  invoice_id: string | null;
  refund_ref: string;
  gateway: string;
  gateway_refund_ref: string | null;
  amount: number;
  currency: string;
  status: string;
  reason: string;
  initiated_by_username: string;
  created_at: string;
}

export interface PaymentGatewayConfigV2 {
  id: string;
  provider: string;
  display_name: string;
  mode: 'SANDBOX' | 'PRODUCTION';
  enabled: boolean;
  supported_currencies_json: string;
  supported_intervals_json: string;
  public_key_hint: string;
  secret_env_var: string;
  secret_configured: boolean;
  webhook_secret_env_var: string;
  webhook_secret_configured: boolean;
  webhook_endpoint_path: string;
  last_tested_at: string | null;
  last_test_status: string | null;
}

export interface GatewayTransactionV2 {
  id: string;
  tenant_id: string;
  provider: string;
  operation: string;
  external_tx_id: string | null;
  session_id: string | null;
  invoice_id: string | null;
  amount: number;
  currency: string;
  status: string;
  created_at: string;
}

export interface WebhookEventV2 {
  id: string;
  provider: string;
  external_event_id: string;
  event_type: string;
  signature_verified: boolean;
  processing_status: string;
  payload_hash: string;
  error_message: string | null;
  received_at: string;
  processed_at: string | null;
}

export interface UsageMeterRowV2 {
  quota_code: string;
  live_usage: number;
  metered_events_usage: number;
  total_usage: number;
  quota_limit: number | null;
  utilization_pct: number;
  soft_warning_pct: number;
  enforcement_policy: string;
  overage_units: number;
  overage_unit_price: number;
  estimated_overage_charge: number;
  alert_state: 'OK' | 'WARNING' | 'EXCEEDED' | 'UNLIMITED';
}

export interface CouponV2 {
  id: string;
  code: string;
  name: string;
  description: string | null;
  discount_type: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discount_value: number;
  currency: string | null;
  applies_to: 'FIRST_INVOICE' | 'RECURRING' | 'TIME_LIMITED' | 'RENEWAL';
  duration_months: number | null;
  applicable_plan_codes_json: string;
  restricted_tenant_id: string | null;
  max_redemptions: number | null;
  current_redemptions: number;
  min_purchase_amount: number;
  stackable: boolean;
  valid_from: string;
  valid_until: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
}

export interface CouponRedemptionV2 {
  id: string;
  tenant_id: string;
  coupon_code: string;
  invoice_id: string | null;
  discount_amount: number;
  currency: string;
  redeemed_at: string;
}

export interface DunningPolicyV2 {
  id: string;
  policy_code: string;
  name: string;
  retry_intervals_days_json: string;
  max_retries: number;
  grace_period_days: number;
  final_action: 'SUSPEND' | 'CANCEL' | 'EXPIRE';
  stop_on_permanent_failure: boolean;
  active: boolean;
}

export interface DunningAttemptV2 {
  id: string;
  tenant_id: string;
  invoice_id: string;
  attempt_number: number;
  failure_category: string;
  failure_reason: string | null;
  status: 'SCHEDULED' | 'RETRIED_SUCCESS' | 'RETRIED_FAILED' | 'CANCELLED' | 'EXHAUSTED';
  next_retry_at: string | null;
  executed_at: string | null;
  communication_sent: boolean;
  created_at: string;
}

export interface BillingProfileV2 {
  id: string;
  tenant_id: string;
  legal_name: string;
  billing_email: string;
  billing_contact_name: string | null;
  billing_phone: string | null;
  address_line1: string | null;
  address_line2: string | null;
  city: string | null;
  state_region: string | null;
  postal_code: string | null;
  country_code: string;
  tax_id: string | null;
  tax_exempt: boolean;
  tax_exemption_reason: string | null;
  preferred_currency: string;
  invoice_delivery_pref: string;
  payment_terms_days: number;
  gateway_customer_ref: string | null;
  payment_method_brand: string | null;
  payment_method_last4: string | null;
  payment_method_exp: string | null;
}

export interface TaxConfigV2 {
  id: string;
  tax_code: string;
  name: string;
  jurisdiction_country: string;
  jurisdiction_region: string | null;
  category: string;
  rate_pct: number;
  inclusive: boolean;
  components_json: string;
  registration_number: string | null;
  active: boolean;
}

export interface NotificationConfigV2 {
  id: string;
  event_code: string;
  name: string;
  enabled: boolean;
  recipient_rule: string;
  reminder_offset_days: number;
  subject_template: string;
  body_template: string;
}

export interface NotificationLogV2 {
  id: string;
  tenant_id: string;
  event_code: string;
  dedup_key: string;
  recipient_email: string;
  subject: string;
  status: string;
  attempt_count: number;
  error_message: string | null;
  created_at: string;
}

export interface BillingSettingsV2 {
  id: string;
  invoice_prefix: string;
  credit_note_prefix: string;
  default_currency: string;
  default_payment_terms_days: number;
  default_trial_days: number;
  trial_expiry_policy: 'CONVERT_IF_AUTHORIZED' | 'EXPIRE' | 'SUSPEND' | 'GRACE_PERIOD';
  prevent_repeat_trials: boolean;
  billing_grace_days: number;
  billing_timezone: string;
  auto_finalize_invoices: boolean;
  allow_tenant_self_upgrade: boolean;
  allow_tenant_self_downgrade: boolean;
  allow_tenant_self_cancel: boolean;
  legal_entity_name: string;
  legal_entity_address: string;
  legal_tax_id: string;
}

export interface AuditEventV2 {
  id: string;
  tenant_id: string | null;
  actor_username: string;
  actor_role: string | null;
  operation: string;
  entity_type: string;
  entity_id: string | null;
  before_json: string | null;
  after_json: string | null;
  reason: string | null;
  created_at: string;
}

export interface CurrencyMetricV2 {
  currency: string;
  mrr: number;
  arr: number;
  new_mrr: number;
  expansion_mrr: number;
  contraction_mrr: number;
  churned_mrr: number;
  collected_revenue: number;
  outstanding_receivables: number;
  overdue_receivables: number;
  refunded_amount: number;
  arpu: number;
}

export interface OverviewKpiSnapshotV2 {
  active_subscriptions: number;
  active_trials: number;
  past_due_subscriptions: number;
  suspended_subscriptions: number;
  cancelled_subscriptions: number;
  expired_subscriptions: number;
  upcoming_renewals_7d: number;
  upcoming_renewals_30d: number;
  failed_payments_count: number;
  open_invoices_count: number;
  overdue_invoices_count: number;
  trial_conversion_rate_pct: number;
  churn_rate_pct: number;
  plan_distribution: Record<string, number>;
  metrics_by_currency: CurrencyMetricV2[];
  monthly_trend: Array<{
    month: string;
    currency: string;
    mrr: number;
    collected: number;
    churned: number;
    new_subs: number;
  }>;
}

export type SubscriptionWorkspaceSection =
  | 'overview'
  | 'plans'
  | 'subscriptions'
  | 'trials'
  | 'invoices'
  | 'payments'
  | 'gateways'
  | 'entitlements'
  | 'usage'
  | 'coupons'
  | 'dunning'
  | 'customers'
  | 'analytics'
  | 'reports'
  | 'notifications'
  | 'tax'
  | 'settings'
  | 'audit';

export const SUBSCRIPTION_REPORT_CATALOG: Array<{
  code: string;
  title: string;
  category: 'Revenue' | 'Subscriptions' | 'Billing & AR' | 'Risk & Compliance';
  description: string;
}> = [
  { code: 'ACTIVE_SUBSCRIPTIONS', title: 'Active Subscriptions Report', category: 'Subscriptions', description: 'All active subscriber contracts with plan version, cycle, and renewal date.' },
  { code: 'EXPIRING_SUBSCRIPTIONS', title: 'Expiring Subscriptions Report', category: 'Subscriptions', description: 'Active contracts renewing or expiring within the upcoming 30-day window.' },
  { code: 'CHURNED_SUBSCRIPTIONS', title: 'Churned / Cancelled Subscriptions', category: 'Subscriptions', description: 'Cancelled and expired tenants with reason and termination timestamp.' },
  { code: 'TRIAL_PIPELINE', title: 'Trial Pipeline & Conversion Report', category: 'Subscriptions', description: 'Active trials, days remaining, conversion outcomes, and expiry statuses.' },
  { code: 'PLAN_PERFORMANCE', title: 'Plan Performance & Adoption', category: 'Subscriptions', description: 'Subscriber counts, currency-separated MRR, and share by plan tier.' },
  { code: 'MRR_ARR_SUMMARY', title: 'MRR / ARR Revenue Summary', category: 'Revenue', description: 'Monthly and Annual Recurring Revenue strictly grouped by currency.' },
  { code: 'REVENUE_BY_PERIOD', title: 'Revenue by Period & Currency', category: 'Revenue', description: 'Periodic MRR, collected revenue, and churn breakdown.' },
  { code: 'INVOICE_REGISTER', title: 'Invoice Register', category: 'Billing & AR', description: 'Full immutable register of issued, paid, overdue, and voided invoices.' },
  { code: 'OUTSTANDING_OVERDUE_RECEIVABLES', title: 'Outstanding & Overdue Receivables', category: 'Billing & AR', description: 'Open accounts receivable balances and overdue aging details.' },
  { code: 'PAYMENT_COLLECTION', title: 'Payment Collection Report', category: 'Billing & AR', description: 'All captured manual and gateway-verified payments with reconciliation state.' },
  { code: 'FAILED_PAYMENTS_DUNNING', title: 'Failed Payments & Dunning Recovery', category: 'Risk & Compliance', description: 'Declined renewals, failure categories, retry attempts, and recovery rate.' },
  { code: 'REFUNDS_CREDIT_NOTES', title: 'Refunds & Credit Notes Report', category: 'Billing & AR', description: 'Partial/full refunds and invoice credit note adjustments.' },
  { code: 'COUPON_DISCOUNT_USAGE', title: 'Coupon & Discount Usage Report', category: 'Revenue', description: 'Redemption counts, revenue impact, and active campaign performance.' },
  { code: 'TAX_COLLECTED_SUMMARY', title: 'Tax Collected Summary', category: 'Risk & Compliance', description: 'Jurisdiction tax breakdown (VAT/GST/Exempt) across finalized invoices.' },
  { code: 'USAGE_OVERAGE_REPORT', title: 'Usage & Overage Consumption', category: 'Billing & AR', description: 'Live ERP/MES quota utilization, threshold breaches, and billable overages.' },
  { code: 'UPGRADE_DOWNGRADE_MOVEMENT', title: 'Upgrade / Downgrade Movement', category: 'Revenue', description: 'Plan expansion and contraction history with proration impact.' },
  { code: 'CUSTOMER_BILLING_STATEMENT', title: 'Customer Billing Statement', category: 'Billing & AR', description: 'Consolidated tenant statement of invoices, payments, refunds, and credits.' },
];
