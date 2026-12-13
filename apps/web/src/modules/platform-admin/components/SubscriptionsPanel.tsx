import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CreditCard,
  History,
  Receipt,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  subscriptionsApi,
  type CompanySummary,
  type SubscriptionLifecycleAction,
} from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import type { SubscriptionWorkspaceSection } from './subscriptions/types';
import {
  AnalyticsSection,
  OverviewSection,
  ReportsExportsSection,
} from './subscriptions/OverviewAndAnalyticsSections';
import { PlansPricingSection } from './subscriptions/PlansPricingSection';
import {
  InvoicesSection,
  PaymentsSection,
  TrialsSection,
} from './subscriptions/TrialsInvoicesPaymentsSections';
import {
  DunningSection,
  GatewaysSection,
} from './subscriptions/GatewaysDunningSections';
import {
  CouponsSection,
  EntitlementsSection,
  UsageQuotasSection,
} from './subscriptions/EntitlementsUsageCouponsSections';
import {
  AuditHistorySection,
  BillingSettingsSection,
  CustomersProfilesSection,
  NotificationsSection,
  TaxComplianceSection,
} from './subscriptions/CustomersTaxNotificationsSettingsAuditSections';

const WORKSPACE_SECTIONS: Array<{
  id: SubscriptionWorkspaceSection;
  label: string;
  group: 'Operations' | 'Billing' | 'Growth & Enforcement' | 'Governance';
}> = [
  { id: 'overview', label: 'Overview', group: 'Operations' },
  { id: 'plans', label: 'Plans & Pricing', group: 'Operations' },
  { id: 'subscriptions', label: 'Subscriptions', group: 'Operations' },
  { id: 'trials', label: 'Trials', group: 'Operations' },
  { id: 'invoices', label: 'Invoices', group: 'Billing' },
  { id: 'payments', label: 'Payments', group: 'Billing' },
  { id: 'gateways', label: 'Payment Gateways', group: 'Billing' },
  { id: 'dunning', label: 'Dunning & Recovery', group: 'Billing' },
  { id: 'customers', label: 'Customers & Billing Profiles', group: 'Billing' },
  { id: 'entitlements', label: 'Entitlements', group: 'Growth & Enforcement' },
  { id: 'usage', label: 'Usage & Quotas', group: 'Growth & Enforcement' },
  { id: 'coupons', label: 'Coupons & Discounts', group: 'Growth & Enforcement' },
  { id: 'analytics', label: 'Subscription Analytics', group: 'Growth & Enforcement' },
  { id: 'reports', label: 'Reports & Exports', group: 'Growth & Enforcement' },
  { id: 'notifications', label: 'Notifications', group: 'Governance' },
  { id: 'tax', label: 'Tax & Compliance', group: 'Governance' },
  { id: 'settings', label: 'Billing Settings', group: 'Governance' },
  { id: 'audit', label: 'Audit History', group: 'Governance' },
];

interface SubscriptionsPanelProps {
  companies: CompanySummary[];
  initialSection?: SubscriptionWorkspaceSection;
}

export function SubscriptionsPanel({ companies, initialSection = 'subscriptions' }: SubscriptionsPanelProps) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [activeSection, setActiveSection] = useState<SubscriptionWorkspaceSection>(initialSection);

  const [selectedTenantId, setSelectedTenantId] = useState<string>(companies[0]?.id ?? '');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [targetPlanCode, setTargetPlanCode] = useState<string>('');
  const [actionReason, setActionReason] = useState<string>('');
  const [paymentAmount, setPaymentAmount] = useState<string>('');
  const [paymentGateway, setPaymentGateway] = useState<string>('BANK_TRANSFER');

  const { data: allSubscriptions = [], isLoading: loadingAll } = useQuery({
    queryKey: ['platform', 'subscriptions', 'all'],
    queryFn: () => subscriptionsApi.listAll(),
  });

  const { data: plans = [] } = useQuery({
    queryKey: ['platform', 'subscriptions', 'plans'],
    queryFn: () => subscriptionsApi.listPlans(),
  });

  const subByTenant = useMemo(() => {
    const map = new Map<string, (typeof allSubscriptions)[number]>();
    for (const s of allSubscriptions) {
      map.set(s.tenant_id, s);
    }
    return map;
  }, [allSubscriptions]);

  const filteredCompanies = useMemo(() => {
    return companies.filter((c) => {
      if (statusFilter === 'ALL') return true;
      const sub = subByTenant.get(c.id);
      return (sub?.status ?? 'NONE') === statusFilter;
    });
  }, [companies, statusFilter, subByTenant]);

  const activeTenantId = selectedTenantId || filteredCompanies[0]?.id || '';
  const selectedCompany = companies.find((c) => c.id === activeTenantId);
  const selectedSub = activeTenantId ? subByTenant.get(activeTenantId) : undefined;

  const { data: entitlements } = useQuery({
    queryKey: ['platform', 'subscriptions', activeTenantId, 'entitlements'],
    queryFn: () => subscriptionsApi.getEntitlementsForTenant(activeTenantId),
    enabled: Boolean(activeTenantId && selectedSub),
  });

  const { data: usage } = useQuery({
    queryKey: ['platform', 'subscriptions', activeTenantId, 'usage'],
    queryFn: () => subscriptionsApi.getUsageForTenant(activeTenantId),
    enabled: Boolean(activeTenantId && selectedSub),
  });

  const { data: billingHistory = [] } = useQuery({
    queryKey: ['platform', 'subscriptions', activeTenantId, 'billing-history'],
    queryFn: () => subscriptionsApi.getBillingHistoryForTenant(activeTenantId),
    enabled: Boolean(activeTenantId && selectedSub),
  });

  const { data: payments = [] } = useQuery({
    queryKey: ['platform', 'subscriptions', activeTenantId, 'payments'],
    queryFn: () => subscriptionsApi.listPaymentsForTenant(activeTenantId),
    enabled: Boolean(activeTenantId && selectedSub),
  });

  const { data: proration } = useQuery({
    queryKey: ['platform', 'subscriptions', activeTenantId, 'proration', targetPlanCode],
    queryFn: () =>
      subscriptionsApi.previewProrationForTenant(activeTenantId, targetPlanCode),
    enabled: Boolean(
      activeTenantId &&
        selectedSub &&
        targetPlanCode &&
        targetPlanCode !== selectedSub.plan_code
    ),
  });

  const lifecycleMutation = useMutation({
    mutationFn: (payload: {
      tenantId: string;
      action: SubscriptionLifecycleAction;
      plan_code?: string;
      reason?: string;
    }) =>
      subscriptionsApi.lifecycle(payload.tenantId, {
        action: payload.action,
        plan_code: payload.plan_code,
        reason: payload.reason,
      }),
    onSuccess: (_, vars) => {
      toast.success(`Subscription action ${vars.action} completed`);
      setActionReason('');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] });
      void queryClient.invalidateQueries({ queryKey: ['platform-companies'] });
      void queryClient.invalidateQueries({ queryKey: ['platform-company-features', vars.tenantId] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to update subscription'));
    },
  });

  const capturePaymentMutation = useMutation({
    mutationFn: () => {
      const amountNum = Number(paymentAmount);
      return subscriptionsApi.capturePaymentForTenant(activeTenantId, {
        amount: amountNum,
        currency: selectedSub?.currency ?? 'AED',
        gateway: paymentGateway,
      });
    },
    onSuccess: (p) => {
      toast.success(`Payment ${p.payment_ref} captured`);
      setPaymentAmount('');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions', activeTenantId, 'payments'] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to capture payment'));
    },
  });

  const refundPaymentMutation = useMutation({
    mutationFn: ({ paymentId, amount }: { paymentId: string; amount: number }) =>
      subscriptionsApi.refundPaymentForTenant(activeTenantId, paymentId, {
        refund_amount: amount,
        reason: actionReason.trim() || 'Admin refund',
      }),
    onSuccess: (p) => {
      toast.success(`Refund processed for ${p.payment_ref}`);
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions', activeTenantId, 'payments'] });
    },
    onError: (err) => {
      toast.error(getApiErrorMessage(err, 'Failed to process refund'));
    },
  });

  const triggerLifecycle = (action: SubscriptionLifecycleAction, planCode?: string) => {
    if (!activeTenantId) return;
    lifecycleMutation.mutate({
      tenantId: activeTenantId,
      action,
      plan_code: planCode,
      reason: actionReason.trim() || undefined,
    });
  };

  return (
    <div className="space-y-5">
      {/* 18-Module Subscription Management V2 Workspace Navigation */}
      <nav aria-label="Subscription Management Modules" className="rounded-xl border border-slate-200 bg-white p-3">
        <div className="flex flex-wrap gap-1.5">
          {WORKSPACE_SECTIONS.map((sec) => {
            const active = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-50 text-slate-700 hover:bg-slate-100 border border-slate-200'
                }`}
              >
                {sec.label}
              </button>
            );
          })}
        </div>
      </nav>

      {activeSection === 'overview' && <OverviewSection onNavigate={setActiveSection} />}
      {activeSection === 'plans' && <PlansPricingSection />}
      {activeSection === 'trials' && <TrialsSection companies={companies} />}
      {activeSection === 'invoices' && <InvoicesSection companies={companies} />}
      {activeSection === 'payments' && <PaymentsSection companies={companies} />}
      {activeSection === 'gateways' && <GatewaysSection />}
      {activeSection === 'entitlements' && <EntitlementsSection companies={companies} />}
      {activeSection === 'usage' && <UsageQuotasSection companies={companies} />}
      {activeSection === 'coupons' && <CouponsSection />}
      {activeSection === 'dunning' && <DunningSection />}
      {activeSection === 'customers' && <CustomersProfilesSection companies={companies} />}
      {activeSection === 'analytics' && <AnalyticsSection />}
      {activeSection === 'reports' && <ReportsExportsSection />}
      {activeSection === 'notifications' && <NotificationsSection />}
      {activeSection === 'tax' && <TaxComplianceSection />}
      {activeSection === 'settings' && <BillingSettingsSection />}
      {activeSection === 'audit' && <AuditHistorySection />}

      {activeSection === 'subscriptions' && (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Tenant Subscription Directory */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-blue-600" />
            Tenant Subscriptions
          </h3>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="text-xs border border-slate-300 rounded-md px-2 py-1 bg-white"
            aria-label="Filter subscriptions by status"
          >
            <option value="ALL">All Statuses</option>
            <option value="TRIAL">Trial</option>
            <option value="ACTIVE">Active</option>
            <option value="PAST_DUE">Past Due</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="EXPIRED">Expired</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="NONE">Unprovisioned</option>
          </select>
        </div>

        {loadingAll ? (
          <div className="text-xs text-slate-500 py-4">Loading subscriptions...</div>
        ) : (
          <div className="space-y-2 max-h-[560px] overflow-y-auto">
            {filteredCompanies.map((company) => {
              const sub = subByTenant.get(company.id);
              const isSelected = company.id === activeTenantId;
              return (
                <button
                  key={company.id}
                  type="button"
                  onClick={() => {
                    setSelectedTenantId(company.id);
                    setTargetPlanCode('');
                  }}
                  className={`w-full text-left p-3 rounded-lg border transition-colors ${
                    isSelected
                      ? 'border-blue-500 bg-blue-50/70'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-slate-900 truncate">
                      {company.name}
                    </span>
                    <StatusBadge status={sub?.status ?? 'NONE'} />
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                    <span>{sub?.plan_code ?? 'No plan'}</span>
                    <span>
                      {sub ? `${sub.currency ?? 'AED'} ${sub.monthly_price}` : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Selected Tenant Details, Plan Change, Quotas & Billing History */}
      <div className="lg:col-span-8 space-y-6">
        {!selectedCompany ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-500">
            Select a tenant to manage its subscription and entitlements.
          </div>
        ) : (
          <>
            {/* Summary & Lifecycle Actions */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    {selectedCompany.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Slug: {selectedCompany.slug} · Plan:{' '}
                    <span className="font-medium text-slate-800">
                      {selectedSub?.plan_code ?? 'UNPROVISIONED'}
                    </span>
                  </p>
                </div>
                <StatusBadge status={selectedSub?.status ?? 'NONE'} />
              </div>

              {selectedSub ? (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500 block">Billing Cycle</span>
                    <span className="font-medium text-slate-900">
                      {selectedSub.billing_cycle ?? 'MONTHLY'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Price</span>
                    <span className="font-medium text-slate-900">
                      {selectedSub.currency ?? 'AED'} {selectedSub.monthly_price}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Max Users</span>
                    <span className="font-medium text-slate-900">{selectedSub.max_users}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Valid Until</span>
                    <span className="font-medium text-slate-900">
                      {selectedSub.valid_until
                        ? new Date(selectedSub.valid_until).toLocaleDateString()
                        : '—'}
                    </span>
                  </div>
                </div>
              ) : null}

              <div className="pt-3 border-t border-slate-100 space-y-3">
                <input
                  type="text"
                  value={actionReason}
                  onChange={(e) => setActionReason(e.target.value)}
                  placeholder="Optional reason for audit trail (e.g., Customer upgraded to Enterprise)"
                  className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
                />

                {!selectedSub ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={targetPlanCode || plans[0]?.plan_code || ''}
                      onChange={(e) => setTargetPlanCode(e.target.value)}
                      className="text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white"
                    >
                      {plans.map((p) => (
                        <option key={p.id} value={p.plan_code}>
                          {p.name} ({p.plan_code} - {p.currency} {p.price})
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      disabled={lifecycleMutation.isPending || plans.length === 0}
                      onClick={() =>
                        triggerLifecycle('PROVISION', targetPlanCode || plans[0]?.plan_code)
                      }
                    >
                      Provision Subscription
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={lifecycleMutation.isPending}
                      onClick={() => triggerLifecycle('RENEW')}
                    >
                      <RefreshCw className="w-3.5 h-3.5 mr-1" />
                      Renew
                    </Button>
                    {selectedSub.status !== 'SUSPENDED' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={lifecycleMutation.isPending}
                        onClick={() => triggerLifecycle('SUSPEND')}
                      >
                        Suspend
                      </Button>
                    )}
                    {selectedSub.status === 'SUSPENDED' ||
                    selectedSub.status === 'EXPIRED' ||
                    selectedSub.status === 'CANCELLED' ||
                    selectedSub.status === 'PAST_DUE' ? (
                      <Button
                        size="sm"
                        disabled={lifecycleMutation.isPending}
                        onClick={() => triggerLifecycle('REACTIVATE')}
                      >
                        Reactivate
                      </Button>
                    ) : null}
                    {selectedSub.status === 'ACTIVE' && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={lifecycleMutation.isPending}
                        onClick={() => triggerLifecycle('MARK_PAST_DUE')}
                      >
                        Mark Past Due
                      </Button>
                    )}
                    {selectedSub.status !== 'CANCELLED' && (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={lifecycleMutation.isPending}
                        onClick={() => triggerLifecycle('CANCEL')}
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Plan Change & Proration Preview */}
            {selectedSub && plans.length > 0 && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  Plan Upgrade / Downgrade & Proration
                </h4>
                <div className="flex flex-wrap items-center gap-3">
                  <select
                    value={targetPlanCode}
                    onChange={(e) => setTargetPlanCode(e.target.value)}
                    className="text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white min-w-[240px]"
                    aria-label="Select target subscription plan"
                  >
                    <option value="">Select target plan...</option>
                    {plans.map((p) => (
                      <option
                        key={p.id}
                        value={p.plan_code}
                        disabled={p.plan_code === selectedSub.plan_code}
                      >
                        {p.name} ({p.plan_code}) — {p.currency} {p.price}/{p.billing_cycle}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    disabled={
                      !targetPlanCode ||
                      targetPlanCode === selectedSub.plan_code ||
                      lifecycleMutation.isPending
                    }
                    onClick={() => triggerLifecycle('CHANGE_PLAN', targetPlanCode)}
                  >
                    Apply Plan Change
                  </Button>
                </div>

                {proration && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div>
                      <span className="text-slate-500 block">Remaining Days</span>
                      <span className="font-medium text-slate-900">
                        {proration.remaining_days} / {proration.total_period_days}d
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Unused Credit</span>
                      <span className="font-medium text-emerald-700">
                        -{proration.currency} {proration.unused_credit}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Prorated Charge</span>
                      <span className="font-medium text-slate-900">
                        {proration.currency} {proration.prorated_charge}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Net Amount Due</span>
                      <span className="font-semibold text-blue-700">
                        {proration.currency} {proration.net_amount_due}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quota Usage & Entitled Features */}
            {selectedSub && (usage || entitlements) && (() => {
              const usageQuotas = Array.isArray(usage?.quotas) ? usage.quotas : [];
              const rawEntitlements = entitlements as
                | { entitled_features?: string[]; features?: string[] }
                | undefined;
              const entitledFeatures = Array.isArray(rawEntitlements?.entitled_features)
                ? rawEntitlements.entitled_features
                : Array.isArray(rawEntitlements?.features)
                  ? rawEntitlements.features
                  : [];

              return (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Entitlements & Quota Metering
                </h4>
                {usageQuotas.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {usageQuotas.map((q) => {
                      const pct =
                        !q.unlimited && q.limit && q.limit > 0
                          ? Math.min(100, Math.round((q.used / q.limit) * 100))
                          : 0;
                      return (
                        <div
                          key={q.quota_code}
                          className="border border-slate-200 rounded-lg p-3 space-y-1.5"
                        >
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-slate-700">{q.quota_code}</span>
                            <span className="text-slate-600">
                              {q.used} / {q.unlimited ? 'Unlimited' : q.limit ?? 0}
                            </span>
                          </div>
                          {!q.unlimited && (
                            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full ${
                                  pct >= 90 ? 'bg-rose-500' : 'bg-blue-600'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                {entitlements && (
                  <div>
                    <span className="text-xs font-medium text-slate-600 block mb-2">
                      Entitled Features ({entitledFeatures.length})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {entitledFeatures.map((f) => (
                        <span
                          key={f}
                          className="px-2 py-0.5 text-[11px] bg-slate-100 text-slate-700 rounded-md border border-slate-200"
                        >
                          {f}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              );
            })()}

            {/* Subscription Payments Capture & Refunds */}
            {selectedSub && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                    <Receipt className="w-4 h-4 text-emerald-600" />
                    Subscription Payments & Refunds
                  </h4>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="number"
                      min={0.01}
                      step="0.01"
                      placeholder={`Amount (${selectedSub.currency ?? 'AED'})`}
                      value={paymentAmount}
                      onChange={(e) => setPaymentAmount(e.target.value)}
                      aria-label="Payment amount"
                      className="w-36 text-xs border border-slate-300 rounded-lg px-2.5 py-1.5"
                    />
                    <select
                      value={paymentGateway}
                      onChange={(e) => setPaymentGateway(e.target.value)}
                      aria-label="Payment method"
                      className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                    >
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="STRIPE">Stripe</option>
                      <option value="CHEQUE">Cheque</option>
                      <option value="MANUAL">Manual Invoice</option>
                    </select>
                    <Button
                      size="sm"
                      disabled={
                        !paymentAmount ||
                        Number(paymentAmount) <= 0 ||
                        capturePaymentMutation.isPending
                      }
                      onClick={() => capturePaymentMutation.mutate()}
                    >
                      Record Payment
                    </Button>
                  </div>
                </div>

                {payments.length === 0 ? (
                  <p className="text-xs text-slate-500">No subscription payments recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2 pr-3">Reference</th>
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Gateway</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2 pr-3">Refunded</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {payments.map((p) => {
                          const refundable = Math.max(0, Number(p.amount) - Number(p.refunded_amount ?? 0));
                          return (
                            <tr key={p.id}>
                              <td className="py-2 pr-3 font-mono font-semibold text-slate-800">{p.payment_ref}</td>
                              <td className="py-2 pr-3 text-slate-600">{new Date(p.created_at).toLocaleString()}</td>
                              <td className="py-2 pr-3 text-slate-700">{p.gateway}</td>
                              <td className="py-2 pr-3 font-medium text-slate-900">
                                {p.currency} {Number(p.amount).toFixed(2)}
                              </td>
                              <td className="py-2 pr-3 text-slate-600">
                                {p.currency} {Number(p.refunded_amount ?? 0).toFixed(2)}
                              </td>
                              <td className="py-2 pr-3">
                                <StatusBadge status={p.status} />
                              </td>
                              <td className="py-2 text-right">
                                {refundable > 0 && p.status !== 'REFUNDED' && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    disabled={refundPaymentMutation.isPending}
                                    onClick={() =>
                                      refundPaymentMutation.mutate({ paymentId: p.id, amount: refundable })
                                    }
                                  >
                                    <RotateCcw className="w-3 h-3 mr-1" />
                                    Refund
                                  </Button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Billing & Audit History */}
            {selectedSub && (
              <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                <h4 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-600" />
                  Billing & Subscription Audit History
                </h4>
                {billingHistory.length === 0 ? (
                  <p className="text-xs text-slate-500">No subscription history recorded yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-2 pr-3">Date</th>
                          <th className="py-2 pr-3">Event</th>
                          <th className="py-2 pr-3">Plan</th>
                          <th className="py-2 pr-3">Status</th>
                          <th className="py-2 pr-3">Amount</th>
                          <th className="py-2">Reason</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {billingHistory.map((item) => (
                          <tr key={item.id}>
                            <td className="py-2 pr-3 text-slate-600">
                              {new Date(item.recorded_at).toLocaleString()}
                            </td>
                            <td className="py-2 pr-3 font-medium text-slate-800">
                              {item.event_type}
                            </td>
                            <td className="py-2 pr-3">{item.plan_code ?? '—'}</td>
                            <td className="py-2 pr-3">
                              <StatusBadge status={item.status} />
                            </td>
                            <td className="py-2 pr-3">
                              {item.currency} {item.amount}
                            </td>
                            <td className="py-2 text-slate-600">{item.reason ?? '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
      )}
    </div>
  );
}
