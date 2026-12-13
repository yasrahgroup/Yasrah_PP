import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Gauge,
  Layers,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { subscriptionV2Api } from '../../platform-admin/components/subscriptions/api';
import {
  generateTemplatedDownload,
  TemplatedExportControl,
  TemplateUnavailableError,
} from '../../../shared/templates';
import type {
  BillingProfileV2,
  PlanDetailV2,
  SubscriptionInvoiceV2,
  SubscriptionPaymentV2,
  UsageMeterRowV2,
} from '../../platform-admin/components/subscriptions/types';

type PortalTab = 'overview' | 'plans' | 'invoices' | 'payments' | 'profile';

interface PortalSubscription {
  tenant_id?: string;
  plan_code?: string;
  plan_name?: string;
  plan_version_number?: number;
  status?: string;
  billing_cycle?: string;
  currency?: string;
  price_amount?: number;
  max_users?: number;
  start_date?: string;
  trial_end?: string | null;
  billing_period_start?: string;
  billing_period_end?: string;
  renewal_date?: string;
  auto_renew?: boolean;
  cancel_at_period_end?: boolean;
  scheduled_plan_code?: string | null;
  scheduled_change_at?: string | null;
  usable?: boolean;
}

interface ProrationPreview {
  current_plan_code: string;
  target_plan_code: string;
  currency: string;
  unused_credit: number;
  prorated_charge: number;
  net_amount_due: number;
  remaining_days: number;
  total_period_days: number;
}

const STATUS_BADGE: Record<string, string> = {
  ACTIVE: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  TRIAL: 'bg-blue-50 text-blue-700 border-blue-200',
  PAST_DUE: 'bg-amber-50 text-amber-800 border-amber-200',
  GRACE_PERIOD: 'bg-amber-50 text-amber-800 border-amber-200',
  SUSPENDED: 'bg-rose-50 text-rose-700 border-rose-200',
  CANCELLED: 'bg-slate-100 text-slate-600 border-slate-200',
  EXPIRED: 'bg-slate-100 text-slate-600 border-slate-200',
  PAID: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  ISSUED: 'bg-blue-50 text-blue-700 border-blue-200',
  PARTIALLY_PAID: 'bg-amber-50 text-amber-800 border-amber-200',
  OVERDUE: 'bg-rose-50 text-rose-700 border-rose-200',
  VOID: 'bg-slate-100 text-slate-500 border-slate-200',
  CAPTURED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  PARTIALLY_REFUNDED: 'bg-amber-50 text-amber-800 border-amber-200',
  REFUNDED: 'bg-slate-100 text-slate-600 border-slate-200',
  FAILED: 'bg-rose-50 text-rose-700 border-rose-200',
};

function fmtMoney(amount: number | undefined | null, currency = 'AED'): string {
  const value = typeof amount === 'number' && Number.isFinite(amount) ? amount : 0;
  return `${currency} ${value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
}

export function BillingPortalPage() {
  const [activeTab, setActiveTab] = useState<PortalTab>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [subscription, setSubscription] = useState<PortalSubscription | null>(null);
  const [entitlements, setEntitlements] = useState<Record<string, unknown>>({});
  const [usage, setUsage] = useState<UsageMeterRowV2[]>([]);
  const [publicPlans, setPublicPlans] = useState<PlanDetailV2[]>([]);
  const [invoices, setInvoices] = useState<SubscriptionInvoiceV2[]>([]);
  const [payments, setPayments] = useState<SubscriptionPaymentV2[]>([]);
  const [settings, setSettings] = useState({
    allow_tenant_self_upgrade: true,
    allow_tenant_self_downgrade: true,
    allow_tenant_self_cancel: true,
  });

  // Billing profile form state
  const [profileForm, setProfileForm] = useState<Partial<BillingProfileV2>>({
    legal_name: '',
    billing_email: '',
    billing_phone: '',
    tax_id: '',
    country_code: 'AE',
    address_line1: '',
    city: '',
    postal_code: '',
    preferred_currency: 'AED',
  });
  const [savingProfile, setSavingProfile] = useState(false);

  // Plan change & proration preview state
  const [selectedPlanCode, setSelectedPlanCode] = useState<string | null>(null);
  const [proration, setProration] = useState<ProrationPreview | null>(null);
  const [loadingProration, setLoadingProration] = useState(false);
  const [changingPlan, setChangingPlan] = useState(false);

  // Gateway payment checkout session state
  const [payProvider, setPayProvider] = useState<'STRIPE' | 'RAZORPAY'>('STRIPE');
  const [checkoutBanner, setCheckoutBanner] = useState<{
    invoice_number: string;
    session_id: string;
    checkout_url: string;
    status: string;
  } | null>(null);

  // Cancellation modal/panel state
  const [showCancelPanel, setShowCancelPanel] = useState(false);
  const [cancelImmediate, setCancelImmediate] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [submittingCancel, setSubmittingCancel] = useState(false);

  const loadPortalData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [summaryRes, invRes, payRes] = await Promise.all([
        subscriptionV2Api.portalSummary(),
        subscriptionV2Api.portalInvoices(),
        subscriptionV2Api.portalPayments(),
      ]);

      setSubscription((summaryRes.subscription as PortalSubscription | null) ?? null);
      setEntitlements(summaryRes.entitlements ?? {});
      setUsage(summaryRes.usage ?? []);
      setPublicPlans(summaryRes.public_plans ?? []);
      if (summaryRes.settings) {
        setSettings(summaryRes.settings);
      }
      if (summaryRes.billing_profile) {
        setProfileForm({
          legal_name: summaryRes.billing_profile.legal_name ?? '',
          billing_email: summaryRes.billing_profile.billing_email ?? '',
          billing_phone: summaryRes.billing_profile.billing_phone ?? '',
          tax_id: summaryRes.billing_profile.tax_id ?? '',
          country_code: summaryRes.billing_profile.country_code ?? 'AE',
          address_line1: summaryRes.billing_profile.address_line1 ?? '',
          city: summaryRes.billing_profile.city ?? '',
          postal_code: summaryRes.billing_profile.postal_code ?? '',
          preferred_currency: summaryRes.billing_profile.preferred_currency ?? 'AED',
        });
      }
      setInvoices(invRes ?? []);
      setPayments(payRes ?? []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to load tenant billing portal';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  const handlePreviewProration = async (planCode: string) => {
    setSelectedPlanCode(planCode);
    setLoadingProration(true);
    setError(null);
    try {
      const res = await subscriptionV2Api.portalProration(planCode);
      setProration(res);
    } catch (err) {
      setProration(null);
      setError(err instanceof Error ? err.message : 'Failed to calculate proration preview');
    } finally {
      setLoadingProration(false);
    }
  };

  const handlePlanChange = async (planCode: string, scheduleAtPeriodEnd: boolean) => {
    setChangingPlan(true);
    setError(null);
    setNotice(null);
    try {
      await subscriptionV2Api.portalChangePlan(planCode, scheduleAtPeriodEnd);
      setNotice(
        scheduleAtPeriodEnd
          ? `Plan change to ${planCode} scheduled for end of current billing period.`
          : `Subscription updated immediately to ${planCode}.`
      );
      setSelectedPlanCode(null);
      setProration(null);
      await loadPortalData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to change plan');
    } finally {
      setChangingPlan(false);
    }
  };

  const handlePayInvoice = async (inv: SubscriptionInvoiceV2) => {
    setError(null);
    setNotice(null);
    try {
      const session = await subscriptionV2Api.portalInitiatePayment(inv.id, payProvider);
      setCheckoutBanner({
        invoice_number: inv.invoice_number,
        session_id: session.session_id,
        checkout_url: session.checkout_url,
        status: session.status,
      });
      setNotice(`Checkout session ${session.session_id} created via ${payProvider} for invoice ${inv.invoice_number}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to initiate gateway payment session');
    }
  };

  const handleDownloadPdf = (inv: SubscriptionInvoiceV2) => {
    setError(null);
    setNotice(null);
    try {
      const addressParts = [profileForm.address_line1, profileForm.city, profileForm.country_code].filter(Boolean);
      const { template, filename } = generateTemplatedDownload({
        category: 'SUBSCRIPTION_BILL',
        format: 'PDF',
        payload: {
          filenameBase: `subscription-invoice-${inv.invoice_number}`,
          title: `Subscription Tax Invoice ${inv.invoice_number}`,
          subtitle: `${subscription?.plan_name ?? subscription?.plan_code ?? 'ERP Subscription'} · ${inv.invoice_type}`,
          documentNumber: inv.invoice_number,
          issueDate: inv.issue_date,
          dueDate: inv.due_date ?? undefined,
          currency: inv.currency,
          party: {
            label: 'Bill To',
            name: profileForm.legal_name || 'Subscribed Company',
            trn: profileForm.tax_id || undefined,
            email: profileForm.billing_email || undefined,
            phone: profileForm.billing_phone || undefined,
            address: addressParts.length > 0 ? addressParts.join(', ') : undefined,
          },
          metadata: [
            { label: 'Invoice Type', value: String(inv.invoice_type) },
            { label: 'Status', value: String(inv.status) },
            { label: 'Billing Period', value: `${fmtDate(inv.billing_period_start)} – ${fmtDate(inv.billing_period_end)}` },
            { label: 'Plan', value: String(subscription?.plan_name ?? subscription?.plan_code ?? 'Commercial Plan') },
          ],
          columns: [
            { key: 'description', label: 'Description' },
            { key: 'type', label: 'Type' },
            { key: 'qty', label: 'Qty', align: 'right' },
            { key: 'unit_price', label: `Unit Price (${inv.currency})`, align: 'right' },
            { key: 'amount', label: `Line Total (${inv.currency})`, align: 'right' },
          ],
          rows:
            inv.lines && inv.lines.length > 0
              ? inv.lines.map((ln) => ({
                  description: ln.description,
                  type: ln.line_type,
                  qty: ln.quantity,
                  unit_price: ln.unit_price.toFixed(2),
                  amount: ln.line_total.toFixed(2),
                }))
              : [
                  {
                    description: `${subscription?.plan_name ?? 'Subscription'} (${inv.invoice_type})`,
                    type: 'SUBSCRIPTION',
                    qty: 1,
                    unit_price: inv.subtotal.toFixed(2),
                    amount: inv.subtotal.toFixed(2),
                  },
                ],
          totals: {
            subtotal: inv.subtotal,
            discountAmount: inv.discount_total > 0 ? inv.discount_total : undefined,
            taxAmount: inv.tax_total,
            totalAmount: inv.total_amount,
            paidAmount: inv.amount_paid > 0 ? inv.amount_paid : undefined,
            balanceDue: inv.amount_due,
          },
          notes: inv.notes ?? undefined,
        },
      });
      setNotice(`Generated ${filename} using template "${template.name}".`);
    } catch (err) {
      if (err instanceof TemplateUnavailableError) {
        setError(err.reason);
      } else {
        setError(err instanceof Error ? err.message : 'Failed to download invoice PDF');
      }
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setError(null);
    setNotice(null);
    try {
      await subscriptionV2Api.portalUpdateProfile(profileForm);
      setNotice('Billing profile and tax registration updated.');
      await loadPortalData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save billing profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleCancelSubscription = async () => {
    if (!cancelReason.trim()) {
      setError('Please enter a cancellation reason before confirming.');
      return;
    }
    setSubmittingCancel(true);
    setError(null);
    setNotice(null);
    try {
      await subscriptionV2Api.portalCancel(cancelImmediate, cancelReason.trim());
      setNotice(
        cancelImmediate
          ? 'Subscription cancelled immediately.'
          : 'Subscription scheduled to cancel at the end of the current billing period.'
      );
      setShowCancelPanel(false);
      setCancelReason('');
      await loadPortalData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process cancellation request');
    } finally {
      setSubmittingCancel(false);
    }
  };

  const featureMap = ((entitlements?.features ?? entitlements?.enabled_features ?? {}) as Record<string, boolean>);
  const enabledFeatureKeys = Object.entries(featureMap)
    .filter(([, enabled]) => Boolean(enabled))
    .map(([key]) => key);

  const openInvoicesCount = invoices.filter((i) => ['ISSUED', 'OVERDUE', 'PARTIALLY_PAID'].includes(i.status)).length;
  const openBalanceTotal = invoices
    .filter((i) => ['ISSUED', 'OVERDUE', 'PARTIALLY_PAID'].includes(i.status))
    .reduce((acc, i) => acc + (i.amount_due ?? 0), 0);

  const statusTone = STATUS_BADGE[subscription?.status ?? ''] ?? 'bg-slate-100 text-slate-700 border-slate-200';
  const currency = subscription?.currency ?? 'AED';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-xl font-semibold text-slate-900 tracking-tight">Subscription & Billing Portal</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage your company subscription, plan upgrades, metered usage, invoices, and billing tax profile.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void loadPortalData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-md border border-rose-200 bg-rose-50 text-rose-800 text-sm">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-md border border-emerald-200 bg-emerald-50 text-emerald-800 text-sm">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {checkoutBanner && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-md border border-blue-200 bg-blue-50 text-blue-900 text-sm">
          <div>
            <div className="font-medium">Hosted Gateway Checkout Ready — {checkoutBanner.invoice_number}</div>
            <div className="text-xs text-blue-700 font-mono mt-0.5">
              Session: {checkoutBanner.session_id} · Status: {checkoutBanner.status} · URL: {checkoutBanner.checkout_url}
            </div>
            <div className="text-xs text-blue-700 mt-1">
              Payment confirmation is finalized strictly via server-verified payment gateway webhooks.
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCheckoutBanner(null)}
            className="px-2.5 py-1 text-xs font-medium text-blue-800 bg-white border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Current Plan</div>
          <div className="mt-1.5 flex items-center justify-between gap-2">
            <span className="text-lg font-semibold text-slate-900">
              {subscription?.plan_name ?? subscription?.plan_code ?? 'Unassigned'}
            </span>
            {subscription?.status && (
              <span className={`px-2 py-0.5 text-xs font-medium border rounded ${statusTone}`}>
                {subscription.status}
              </span>
            )}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            {subscription?.plan_code ? `${subscription.plan_code} · v${subscription.plan_version_number ?? 1}` : 'No active subscription'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Recurring Price</div>
          <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
            {fmtMoney(subscription?.price_amount, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Cycle: {subscription?.billing_cycle ?? 'MONTHLY'} · Auto-renew {subscription?.auto_renew ? 'On' : 'Off'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">
            {subscription?.status === 'TRIAL' ? 'Trial Ends' : 'Next Renewal'}
          </div>
          <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
            {fmtDate(subscription?.status === 'TRIAL' ? subscription.trial_end : subscription?.renewal_date)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {subscription?.cancel_at_period_end
              ? 'Scheduled to cancel at period end'
              : subscription?.scheduled_plan_code
              ? `Scheduled change: ${subscription.scheduled_plan_code}`
              : `Period ends ${fmtDate(subscription?.billing_period_end)}`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">Open Balance</div>
          <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-slate-900">
            {fmtMoney(openBalanceTotal, currency)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {openInvoicesCount} open {openInvoicesCount === 1 ? 'invoice' : 'invoices'} · {payments.length} recorded payments
          </div>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 overflow-x-auto">
        {(
          [
            { id: 'overview', label: 'Overview & Usage', icon: Gauge },
            { id: 'plans', label: 'Plans & Upgrades', icon: Layers },
            { id: 'invoices', label: `Invoices (${invoices.length})`, icon: FileText },
            { id: 'payments', label: `Payments (${payments.length})`, icon: CreditCard },
            { id: 'profile', label: 'Billing Profile', icon: Building2 },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'border-slate-900 text-slate-900'
                  : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading && !subscription ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-sm text-slate-500">
          Loading subscription and billing details...
        </div>
      ) : (
        <>
          {/* TAB 1: OVERVIEW & USAGE */}
          {activeTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                {/* Usage & Quotas */}
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">Quota Utilization & Metered Usage</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Real-time usage measured against your active plan version limits.
                      </p>
                    </div>
                  </div>
                  {usage.length === 0 ? (
                    <div className="text-sm text-slate-500 py-4">No quota meters configured for this plan.</div>
                  ) : (
                    <div className="space-y-4">
                      {usage.map((row) => {
                        const pct = Math.min(100, Math.max(0, row.utilization_pct ?? 0));
                        const barColor =
                          row.overage_units > 0
                            ? 'bg-rose-600'
                            : pct >= 85
                            ? 'bg-amber-500'
                            : 'bg-slate-900';
                        return (
                          <div key={row.quota_code} className="space-y-1.5">
                            <div className="flex items-center justify-between text-sm">
                              <span className="font-medium text-slate-800">{row.quota_code}</span>
                              <span className="font-mono tabular-nums text-xs text-slate-600">
                                {row.total_usage.toLocaleString()} / {row.quota_limit !== null ? row.quota_limit.toLocaleString() : 'Unlimited'} ({pct.toFixed(1)}%)
                              </span>
                            </div>
                            <div className="w-full h-2 bg-slate-100 rounded overflow-hidden">
                              <div className={`h-full ${barColor}`} style={{ width: `${pct}%` }} />
                            </div>
                            <div className="flex items-center justify-between text-xs text-slate-500">
                              <span>Policy: {row.enforcement_policy}</span>
                              {row.overage_units > 0 ? (
                                <span className="text-rose-700 font-mono tabular-nums">
                                  Overage: {row.overage_units} units ({fmtMoney(row.estimated_overage_charge, currency)})
                                </span>
                              ) : (
                                <span>Within included allowance</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Included Entitlements */}
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <div className="flex items-center gap-2 mb-3">
                    <ShieldCheck className="w-4 h-4 text-slate-700" />
                    <h2 className="text-sm font-semibold text-slate-900">Active Module Entitlements</h2>
                  </div>
                  {enabledFeatureKeys.length === 0 ? (
                    <div className="text-sm text-slate-500">No active module entitlements detected.</div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {enabledFeatureKeys.map((key) => (
                        <div
                          key={key}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded border border-slate-200 bg-slate-50 text-xs font-medium text-slate-700"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span className="truncate">{key}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Subscription Lifecycle Controls */}
              <div className="space-y-6">
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <h2 className="text-sm font-semibold text-slate-900">Subscription Actions</h2>
                  <p className="text-xs text-slate-500">
                    Self-service plan changes apply server-calculated proration. Cancellations follow your billing agreement.
                  </p>
                  <div className="flex flex-col gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('plans')}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap"
                    >
                      <ArrowUpRight className="w-4 h-4" />
                      Compare & Change Plan
                    </button>
                    {settings.allow_tenant_self_cancel &&
                      subscription?.status &&
                      !['CANCELLED', 'EXPIRED'].includes(subscription.status) && (
                        <button
                          type="button"
                          onClick={() => setShowCancelPanel((v) => !v)}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-medium text-rose-700 bg-white border border-rose-200 rounded-md hover:bg-rose-50 whitespace-nowrap"
                        >
                          <XCircle className="w-4 h-4" />
                          Cancel Subscription
                        </button>
                      )}
                  </div>

                  {showCancelPanel && (
                    <div className="pt-3 border-t border-slate-200 space-y-3">
                      <div className="text-xs font-medium text-slate-800">Cancellation Timing</div>
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="radio"
                          name="cancelMode"
                          checked={!cancelImmediate}
                          onChange={() => setCancelImmediate(false)}
                        />
                        End of current billing period ({fmtDate(subscription?.billing_period_end)})
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                          type="radio"
                          name="cancelMode"
                          checked={cancelImmediate}
                          onChange={() => setCancelImmediate(true)}
                        />
                        Immediate cancellation (revokes access now)
                      </label>
                      <div>
                        <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
                        <input
                          type="text"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value)}
                          placeholder="e.g. Consolidating plant operations"
                          className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
                        />
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={submittingCancel}
                          onClick={() => void handleCancelSubscription()}
                          className="px-3 py-1.5 text-xs font-medium text-white bg-rose-600 rounded hover:bg-rose-700 whitespace-nowrap shrink-0"
                        >
                          {submittingCancel ? 'Processing...' : 'Confirm Cancellation'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCancelPanel(false)}
                          className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
                        >
                          Keep Plan
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: PLANS & UPGRADES */}
          {activeTab === 'plans' && (
            <div className="space-y-6">
              {proration && selectedPlanCode && (
                <div className="bg-white border border-slate-300 rounded-lg p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Proration Preview: {proration.current_plan_code} → {proration.target_plan_code}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {proration.remaining_days} of {proration.total_period_days} billing days remaining in current period.
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs text-slate-500">Net Prorated Adjustment</div>
                      <div className="text-base font-semibold text-slate-900">
                        {fmtMoney(proration.net_amount_due, proration.currency)}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded p-3">
                    <div>Unused Credit: {fmtMoney(proration.unused_credit, proration.currency)}</div>
                    <div>Prorated New Charge: {fmtMoney(proration.prorated_charge, proration.currency)}</div>
                    <div>Net Due Today: {fmtMoney(proration.net_amount_due, proration.currency)}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {settings.allow_tenant_self_upgrade && (
                      <button
                        type="button"
                        disabled={changingPlan}
                        onClick={() => void handlePlanChange(selectedPlanCode, false)}
                        className="px-3.5 py-2 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        {changingPlan ? 'Applying...' : 'Apply Immediately with Proration'}
                      </button>
                    )}
                    {settings.allow_tenant_self_downgrade && (
                      <button
                        type="button"
                        disabled={changingPlan}
                        onClick={() => void handlePlanChange(selectedPlanCode, true)}
                        className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
                      >
                        Schedule for Period End
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlanCode(null);
                        setProration(null);
                      }}
                      className="px-3 py-2 text-xs font-medium text-slate-500 hover:text-slate-700 whitespace-nowrap shrink-0"
                    >
                      Close Preview
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {publicPlans.map((plan) => {
                  const isCurrent = subscription?.plan_code === plan.plan_code;
                  return (
                    <div
                      key={plan.plan_code}
                      className={`bg-white rounded-lg p-5 flex flex-col justify-between border ${
                        isCurrent ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-base font-semibold text-slate-900">{plan.name}</h3>
                          {isCurrent && (
                            <span className="px-2 py-0.5 text-xs font-medium bg-slate-900 text-white rounded">
                              Current
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500 mt-1">{plan.description ?? plan.plan_code}</p>
                        <div className="mt-4 pb-4 border-b border-slate-100">
                          <span className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                            {fmtMoney(plan.price, plan.currency)}
                          </span>
                          <span className="text-xs text-slate-500"> / {plan.billing_cycle.toLowerCase()}</span>
                        </div>
                        <ul className="mt-4 space-y-2 text-xs text-slate-700">
                          <li>
                            Seats limit: {plan.quotas?.find((q) => q.quota_code === 'USERS')?.quota_limit ?? 'Unlimited'} · Tier: {plan.tier}
                          </li>
                          <li>Trial eligible: {plan.trial_days > 0 ? `${plan.trial_days} days` : 'Direct paid'}</li>
                          <li>Features: {(plan.feature_keys ?? []).slice(0, 6).join(', ') || 'Core ERP'}</li>
                        </ul>
                      </div>
                      <div className="mt-5 pt-4 border-t border-slate-100">
                        {isCurrent ? (
                          <div className="text-xs font-medium text-slate-500 text-center py-1.5">
                            Active on version v{subscription?.plan_version_number ?? plan.version}
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={loadingProration}
                            onClick={() => void handlePreviewProration(plan.plan_code)}
                            className="w-full px-3 py-2 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap"
                          >
                            {loadingProration && selectedPlanCode === plan.plan_code
                              ? 'Calculating Proration...'
                              : 'Preview Switch & Proration'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: INVOICES */}
          {activeTab === 'invoices' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Subscription Invoices</h2>
                  <p className="text-xs text-slate-500">Download official tax PDFs or pay open balances via hosted checkout.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <TemplatedExportControl
                    category="SUBSCRIPTION_BILL"
                    formats={['XLSX', 'CSV']}
                    compact
                    disabled={invoices.length === 0}
                    getPayload={() => ({
                      filenameBase: 'subscription-invoices-statement',
                      title: 'Subscription Invoices Statement',
                      subtitle: profileForm.legal_name || 'Tenant Billing Portal',
                      currency,
                      metadata: [
                        { label: 'Plan', value: String(subscription?.plan_name ?? subscription?.plan_code ?? 'Unassigned') },
                        { label: 'Invoice Count', value: String(invoices.length) },
                        { label: 'Open Balance', value: fmtMoney(openBalanceTotal, currency) },
                      ],
                      columns: [
                        { key: 'invoice_number', label: 'Invoice #' },
                        { key: 'invoice_type', label: 'Type' },
                        { key: 'status', label: 'Status' },
                        { key: 'currency', label: 'Currency' },
                        { key: 'subtotal', label: 'Subtotal', align: 'right' },
                        { key: 'tax_total', label: 'Tax', align: 'right' },
                        { key: 'total_amount', label: 'Total', align: 'right' },
                        { key: 'amount_due', label: 'Amount Due', align: 'right' },
                        { key: 'due_date', label: 'Due Date' },
                      ],
                      rows: invoices.map((inv) => ({
                        invoice_number: inv.invoice_number,
                        invoice_type: inv.invoice_type,
                        status: inv.status,
                        currency: inv.currency,
                        subtotal: inv.subtotal,
                        tax_total: inv.tax_total,
                        total_amount: inv.total_amount,
                        amount_due: inv.amount_due,
                        due_date: inv.due_date ?? '',
                      })),
                      totals: {
                        subtotal: invoices.reduce((acc, i) => acc + (i.subtotal ?? 0), 0),
                        taxAmount: invoices.reduce((acc, i) => acc + (i.tax_total ?? 0), 0),
                        totalAmount: invoices.reduce((acc, i) => acc + (i.total_amount ?? 0), 0),
                        balanceDue: openBalanceTotal,
                      },
                    })}
                  />
                  <span className="text-slate-500">Gateway:</span>
                  <select
                    aria-label="Payment Gateway Provider"
                    value={payProvider}
                    onChange={(e) => setPayProvider(e.target.value as 'STRIPE' | 'RAZORPAY')}
                    className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                  >
                    <option value="STRIPE">Stripe</option>
                    <option value="RAZORPAY">Razorpay</option>
                  </select>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 uppercase">
                      <th className="py-2.5 px-4">Invoice #</th>
                      <th className="py-2.5 px-4">Type</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Total</th>
                      <th className="py-2.5 px-4 text-right">Amount Due</th>
                      <th className="py-2.5 px-4">Due Date</th>
                      <th className="py-2.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {invoices.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-500 text-sm">
                          No subscription invoices issued yet.
                        </td>
                      </tr>
                    ) : (
                      invoices.map((inv) => {
                        const payable = ['ISSUED', 'OVERDUE', 'PARTIALLY_PAID'].includes(inv.status) && inv.amount_due > 0;
                        return (
                          <tr key={inv.id} className="hover:bg-slate-50/70">
                            <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900">{inv.invoice_number}</td>
                            <td className="py-3 px-4 text-xs text-slate-600">{inv.invoice_type}</td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-block px-2 py-0.5 text-xs font-medium border rounded ${
                                  STATUS_BADGE[inv.status] ?? 'bg-slate-100 text-slate-700 border-slate-200'
                                }`}
                              >
                                {inv.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-900">
                              {fmtMoney(inv.total_amount, inv.currency)}
                            </td>
                            <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-900">
                              {fmtMoney(inv.amount_due, inv.currency)}
                            </td>
                            <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">
                              {fmtDate(inv.due_date)}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadPdf(inv)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded hover:bg-slate-50 whitespace-nowrap shrink-0"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  PDF
                                </button>
                                {payable && (
                                  <button
                                    type="button"
                                    onClick={() => void handlePayInvoice(inv)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-white bg-slate-900 rounded hover:bg-slate-800 whitespace-nowrap shrink-0"
                                  >
                                    <CreditCard className="w-3.5 h-3.5" />
                                    Pay Now
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: PAYMENTS */}
          {activeTab === 'payments' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200">
                <h2 className="text-sm font-semibold text-slate-900">Payment History</h2>
                <p className="text-xs text-slate-500">Verified payment transactions, gateway references, and refunds.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500 uppercase">
                      <th className="py-2.5 px-4">Reference</th>
                      <th className="py-2.5 px-4">Method / Provider</th>
                      <th className="py-2.5 px-4">Status</th>
                      <th className="py-2.5 px-4 text-right">Amount</th>
                      <th className="py-2.5 px-4 text-right">Refunded</th>
                      <th className="py-2.5 px-4">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {payments.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                          No payments recorded yet.
                        </td>
                      </tr>
                    ) : (
                      payments.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono text-xs text-slate-900">{p.payment_ref}</td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {p.payment_method} {p.gateway ? `(${p.gateway})` : ''}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`inline-block px-2 py-0.5 text-xs font-medium border rounded ${
                                STATUS_BADGE[p.status] ?? 'bg-slate-100 text-slate-700 border-slate-200'
                              }`}
                            >
                              {p.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-900">
                            {fmtMoney(p.amount, p.currency)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-600">
                            {p.refunded_amount > 0 ? fmtMoney(p.refunded_amount, p.currency) : '—'}
                          </td>
                          <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-600">
                            {fmtDate(p.created_at)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 5: BILLING PROFILE */}
          {activeTab === 'profile' && (
            <form onSubmit={(e) => void handleSaveProfile(e)} className="bg-white border border-slate-200 rounded-lg p-6 space-y-5 max-w-3xl">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Company Billing & Tax Profile</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Appears on all newly generated tax invoices. Finalized historical invoices remain immutable.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Legal Entity Name</label>
                  <input
                    type="text"
                    required
                    value={profileForm.legal_name ?? ''}
                    onChange={(e) => setProfileForm((p) => ({ ...p, legal_name: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Billing Email</label>
                  <input
                    type="email"
                    required
                    value={profileForm.billing_email ?? ''}
                    onChange={(e) => setProfileForm((p) => ({ ...p, billing_email: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Billing Phone</label>
                  <input
                    type="text"
                    value={profileForm.billing_phone ?? ''}
                    onChange={(e) => setProfileForm((p) => ({ ...p, billing_phone: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tax Registration ID (TRN / VAT / GST)</label>
                  <input
                    type="text"
                    value={profileForm.tax_id ?? ''}
                    onChange={(e) => setProfileForm((p) => ({ ...p, tax_id: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Billing Street Address</label>
                  <input
                    type="text"
                    value={profileForm.address_line1 ?? ''}
                    onChange={(e) => setProfileForm((p) => ({ ...p, address_line1: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">City</label>
                  <input
                    type="text"
                    value={profileForm.city ?? ''}
                    onChange={(e) => setProfileForm((p) => ({ ...p, city: e.target.value }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Country Code</label>
                  <input
                    type="text"
                    maxLength={2}
                    value={profileForm.country_code ?? 'AE'}
                    onChange={(e) => setProfileForm((p) => ({ ...p, country_code: e.target.value.toUpperCase() }))}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono uppercase"
                  />
                </div>
              </div>
              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {savingProfile ? 'Saving...' : 'Save Billing Profile'}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
