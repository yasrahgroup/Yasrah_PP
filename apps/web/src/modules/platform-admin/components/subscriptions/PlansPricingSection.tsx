import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, GitCompare, Plus, Rocket } from 'lucide-react';
import { subscriptionV2Api } from './api';
import { formatMoney } from './calculations';
import type { PlanDetailV2, PlanQuotaConfig } from './types';
import { Button } from '../../../../shared/components/ui/Button';
import { StatusBadge } from '../../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../../App';
import { getApiErrorMessage } from '../../../../shared/utilities/errors';

const ALL_ERP_FEATURES = [
  'CRM', 'SALES', 'INVENTORY', 'PRODUCTION', 'SHOP_FLOOR_QR', 'REPORTS',
  'PROCUREMENT', 'FINANCE', 'QUALITY', 'MAINTENANCE', 'WORKFLOW_AUTOMATION',
  'GLASS_3D_STUDIO', 'API_WEBHOOKS', 'MULTI_PLANT', 'ADVANCED_ANALYTICS',
];

export function PlansPricingSection() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: plans = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'admin-plans'],
    queryFn: () => subscriptionV2Api.listAdminPlans(true),
  });

  const [selectedCode, setSelectedCode] = useState<string>('');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({
    plan_code: '',
    name: '',
    description: '',
    tier: 'STANDARD',
    pricing_model: 'FLAT',
    billing_cycle: 'MONTHLY',
    currency: 'AED',
    price: '2490',
    setup_fee: '0',
    trial_eligible: true,
    trial_days: '14',
    publicly_visible: true,
    tax_inclusive: false,
    feature_keys: ['CRM', 'SALES', 'INVENTORY', 'PRODUCTION', 'SHOP_FLOOR_QR'],
  });
  const [publishSummary, setPublishSummary] = useState('');
  const [compareFrom, setCompareFrom] = useState('1');
  const [compareTo, setCompareTo] = useState('2');

  const activePlan: PlanDetailV2 | undefined =
    plans.find((p) => p.plan_code === selectedCode) ?? plans[0];

  const { data: publishImpact } = useQuery({
    queryKey: ['subscriptions-v2', 'publish-impact', activePlan?.plan_code],
    queryFn: () => subscriptionV2Api.previewPublishImpact(activePlan!.plan_code),
    enabled: Boolean(activePlan?.plan_code),
  });

  const { data: comparison } = useQuery({
    queryKey: ['subscriptions-v2', 'compare', activePlan?.plan_code, compareFrom, compareTo],
    queryFn: () =>
      subscriptionV2Api.comparePlanVersions(activePlan!.plan_code, Number(compareFrom), Number(compareTo)),
    enabled: Boolean(
      activePlan &&
        activePlan.versions.length >= 2 &&
        Number(compareFrom) !== Number(compareTo)
    ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.createPlan({
        plan_code: form.plan_code,
        name: form.name,
        description: form.description,
        tier: form.tier,
        pricing_model: form.pricing_model,
        billing_cycle: form.billing_cycle,
        currency: form.currency,
        price: Number(form.price),
        setup_fee: Number(form.setup_fee),
        trial_eligible: form.trial_eligible,
        trial_days: Number(form.trial_days),
        publicly_visible: form.publicly_visible,
        tax_inclusive: form.tax_inclusive,
        feature_keys: form.feature_keys,
        quotas: [
          { quota_code: 'USERS', quota_limit: 25, reset_period: 'NONE', soft_warning_pct: 80, enforcement_policy: 'HARD_BLOCK', overage_unit_price: 0 },
          { quota_code: 'SALES_ORDERS', quota_limit: 500, reset_period: 'MONTHLY', soft_warning_pct: 85, enforcement_policy: 'OVERAGE_BILL', overage_unit_price: 2 },
        ],
      }),
    onSuccess: (created) => {
      toast.success(`Draft plan ${created.plan_code} created`);
      setCreating(false);
      setSelectedCode(created.plan_code);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to create plan')),
  });

  const updatePriceMutation = useMutation({
    mutationFn: (payload: { planCode: string; price: number; quotas: PlanQuotaConfig[]; feature_keys: string[] }) =>
      subscriptionV2Api.updatePlan(payload.planCode, {
        price: payload.price,
        quotas: payload.quotas,
        feature_keys: payload.feature_keys,
      }),
    onSuccess: () => {
      toast.success('Draft plan changes saved. Publish to create an immutable version.');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update plan')),
  });

  const publishMutation = useMutation({
    mutationFn: (planCode: string) =>
      subscriptionV2Api.publishPlan(planCode, publishSummary || 'Published commercial plan update'),
    onSuccess: (updated) => {
      toast.success(`Published immutable version ${updated.plan_code} v${updated.version}`);
      setPublishSummary('');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions', 'plans'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Publish failed')),
  });

  const duplicateMutation = useMutation({
    mutationFn: (plan: PlanDetailV2) =>
      subscriptionV2Api.duplicatePlan(plan.plan_code, `${plan.plan_code}_V${plan.version + 1}`, `${plan.name} (Clone)`),
    onSuccess: (copy) => {
      toast.success(`Duplicated plan as ${copy.plan_code}`);
      setSelectedCode(copy.plan_code);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Duplicate failed')),
  });

  const statusMutation = useMutation({
    mutationFn: ({ planCode, status }: { planCode: string; status: string }) =>
      subscriptionV2Api.changePlanStatus(planCode, status, `Status updated to ${status}`),
    onSuccess: () => {
      toast.success('Plan status updated');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to change plan status')),
  });

  const [editPrice, setEditPrice] = useState<string>('');

  if (isLoading) return <div className="p-8 text-sm text-slate-500">Loading commercial plans catalog...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Plans & Pricing Catalog</h2>
          <p className="text-xs text-slate-500">
            Immutable published plan versions guarantee active subscribers retain their contracted pricing and entitlements.
          </p>
        </div>
        <Button size="sm" onClick={() => setCreating((v) => !v)} className="whitespace-nowrap shrink-0">
          <Plus className="h-3.5 w-3.5 mr-1" /> {creating ? 'Close Form' : 'New Commercial Plan'}
        </Button>
      </div>

      {creating && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Create Draft Commercial Plan</h3>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              aria-label="New plan code"
              placeholder="Plan Code (e.g. PRO_ANNUAL)"
              value={form.plan_code}
              onChange={(e) => setForm({ ...form, plan_code: e.target.value.toUpperCase() })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs"
            />
            <input
              aria-label="New plan name"
              placeholder="Display Name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs"
            />
            <select
              aria-label="Pricing model"
              value={form.pricing_model}
              onChange={(e) => setForm({ ...form, pricing_model: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs bg-white"
            >
              <option value="FLAT">Flat Rate</option>
              <option value="PER_SEAT">Per-Seat</option>
              <option value="TIERED">Tiered</option>
              <option value="USAGE_BASED">Usage-Based</option>
              <option value="HYBRID">Hybrid</option>
            </select>
            <select
              aria-label="Billing interval"
              value={form.billing_cycle}
              onChange={(e) => setForm({ ...form, billing_cycle: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs bg-white"
            >
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="HALF_YEARLY">Half-Yearly</option>
              <option value="ANNUAL">Annual</option>
            </select>
            <input
              aria-label="Plan price"
              type="number"
              step="0.01"
              placeholder="Price"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono"
            />
            <select
              aria-label="Plan currency"
              value={form.currency}
              onChange={(e) => setForm({ ...form, currency: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs bg-white"
            >
              <option value="AED">AED</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="SAR">SAR</option>
              <option value="INR">INR</option>
            </select>
            <input
              aria-label="Trial days"
              type="number"
              placeholder="Trial Days"
              value={form.trial_days}
              onChange={(e) => setForm({ ...form, trial_days: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono"
            />
            <input
              aria-label="Setup fee"
              type="number"
              step="0.01"
              placeholder="Setup Fee"
              value={form.setup_fee}
              onChange={(e) => setForm({ ...form, setup_fee: e.target.value })}
              className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-mono"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {ALL_ERP_FEATURES.map((fk) => {
              const checked = form.feature_keys.includes(fk);
              return (
                <label key={fk} className="inline-flex items-center gap-1.5 rounded border border-slate-200 px-2 py-1 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setForm({
                        ...form,
                        feature_keys: checked
                          ? form.feature_keys.filter((x) => x !== fk)
                          : [...form.feature_keys, fk],
                      })
                    }
                  />
                  <span>{fk}</span>
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="secondary" onClick={() => setCreating(false)}>Cancel</Button>
            <Button size="sm" onClick={() => createMutation.mutate()} disabled={!form.plan_code || !form.name || createMutation.isPending}>
              Create Draft Plan
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Plans Directory */}
        <div className="lg:col-span-4 space-y-2.5">
          {plans.map((p) => {
            const selected = activePlan?.plan_code === p.plan_code;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setSelectedCode(p.plan_code);
                  setEditPrice(String(p.price));
                }}
                className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                  selected ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white hover:bg-slate-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-slate-900">{p.name}</span>
                  <StatusBadge status={p.status} />
                </div>
                <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono">{p.plan_code} · v{p.version}</span>
                  <span className="font-mono tabular-nums font-medium text-slate-900">
                    {formatMoney(p.price, p.currency)}/{p.billing_cycle.toLowerCase()}
                  </span>
                </div>
                <div className="mt-1.5 text-[11px] text-slate-500">
                  {p.active_subscriber_count} active subscriber(s) · {p.feature_keys.length} features · {p.versions.length} published snapshot(s)
                </div>
              </button>
            );
          })}
        </div>

        {/* Selected Plan Inspector & Versioning Workbench */}
        {activePlan && (
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-semibold text-slate-900">{activePlan.name}</h3>
                    <span className="text-xs font-mono text-slate-500">{activePlan.plan_code} · v{activePlan.version}</span>
                    <StatusBadge status={activePlan.status} />
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{activePlan.description ?? 'Commercial subscription plan'}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="secondary" onClick={() => duplicateMutation.mutate(activePlan)}>
                    <Copy className="h-3.5 w-3.5 mr-1" /> Duplicate
                  </Button>
                  {activePlan.status === 'ACTIVE' ? (
                    <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ planCode: activePlan.plan_code, status: 'INACTIVE' })}>
                      Unpublish
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ planCode: activePlan.plan_code, status: 'ACTIVE' })}>
                      Restore Active
                    </Button>
                  )}
                  {activePlan.status !== 'ARCHIVED' && (
                    <Button size="sm" variant="secondary" onClick={() => statusMutation.mutate({ planCode: activePlan.plan_code, status: 'ARCHIVED' })}>
                      Archive
                    </Button>
                  )}
                </div>
              </div>

              {/* Price Draft Edit & Immutable Publish */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-slate-200 p-3 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-800">Update Draft Pricing</div>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="Edit draft price"
                      type="number"
                      step="0.01"
                      value={editPrice || String(activePlan.price)}
                      onChange={(e) => setEditPrice(e.target.value)}
                      className="w-36 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                    />
                    <span className="text-xs text-slate-500">{activePlan.currency} / {activePlan.billing_cycle}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        updatePriceMutation.mutate({
                          planCode: activePlan.plan_code,
                          price: Number(editPrice || activePlan.price),
                          quotas: activePlan.quotas,
                          feature_keys: activePlan.feature_keys,
                        })
                      }
                    >
                      Save Draft
                    </Button>
                  </div>
                </div>

                <div className="rounded-lg border border-slate-200 p-3 space-y-2">
                  <div className="text-xs font-semibold text-slate-800">Publish Immutable Version Snapshot</div>
                  {publishImpact && (
                    <p className="text-[11px] text-slate-600">{publishImpact.summary}</p>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="Version change summary"
                      placeholder="Change summary (e.g. Q3 pricing update)"
                      value={publishSummary}
                      onChange={(e) => setPublishSummary(e.target.value)}
                      className="flex-1 rounded-md border border-slate-300 px-2.5 py-1.5 text-xs"
                    />
                    <Button size="sm" onClick={() => publishMutation.mutate(activePlan.plan_code)} className="whitespace-nowrap shrink-0">
                      <Rocket className="h-3.5 w-3.5 mr-1" /> Publish v{(publishImpact?.next_version ?? activePlan.version + 1)}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Quotas Table */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Included Quotas & Enforcement Policies</h4>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="min-w-full text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 text-left font-medium text-slate-600">Quota</th>
                        <th className="px-3 py-2 text-right font-medium text-slate-600">Limit</th>
                        <th className="px-3 py-2 text-left font-medium text-slate-600">Reset</th>
                        <th className="px-3 py-2 text-right font-medium text-slate-600">Warn %</th>
                        <th className="px-3 py-2 text-left font-medium text-slate-600">Policy</th>
                        <th className="px-3 py-2 text-right font-medium text-slate-600">Overage Rate</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {activePlan.quotas.map((q) => (
                        <tr key={q.quota_code}>
                          <td className="px-3 py-1.5 font-mono text-slate-800">{q.quota_code}</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">{q.quota_limit ?? 'Unlimited'}</td>
                          <td className="px-3 py-1.5 text-slate-600">{q.reset_period}</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">{q.soft_warning_pct}%</td>
                          <td className="px-3 py-1.5 font-mono text-slate-700">{q.enforcement_policy}</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums">{formatMoney(q.overage_unit_price, activePlan.currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Immutable Version History & Comparison */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Immutable Published Versions</h4>
                  {activePlan.versions.length >= 2 && (
                    <div className="flex items-center gap-1.5 text-xs">
                      <GitCompare className="h-3.5 w-3.5 text-slate-500" />
                      <select value={compareFrom} onChange={(e) => setCompareFrom(e.target.value)} className="rounded border border-slate-300 px-1.5 py-0.5 text-xs bg-white">
                        {activePlan.versions.map((v) => <option key={v.id} value={v.version_number}>v{v.version_number}</option>)}
                      </select>
                      <span>vs</span>
                      <select value={compareTo} onChange={(e) => setCompareTo(e.target.value)} className="rounded border border-slate-300 px-1.5 py-0.5 text-xs bg-white">
                        {activePlan.versions.map((v) => <option key={v.id} value={v.version_number}>v{v.version_number}</option>)}
                      </select>
                    </div>
                  )}
                </div>
                {comparison && (
                  <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                    <div className="font-semibold text-slate-800">
                      Diff v{comparison.from_version} -&gt; v{comparison.to_version}: Price Delta{' '}
                      <span className="font-mono">{comparison.price_delta >= 0 ? '+' : ''}{comparison.price_delta.toFixed(2)} {activePlan.currency}</span>
                    </div>
                    <div className="text-slate-600">
                      Added Features: {comparison.added_features.length ? comparison.added_features.join(', ') : 'None'} · Removed: {comparison.removed_features.length ? comparison.removed_features.join(', ') : 'None'}
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  {activePlan.versions.map((v) => (
                    <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs">
                      <div>
                        <span className="font-mono font-semibold text-slate-900">v{v.version_number}</span>{' '}
                        <span className="text-slate-600">— {v.change_summary}</span>
                      </div>
                      <div className="font-mono tabular-nums text-slate-700">
                        {formatMoney(v.price, v.currency)} · {v.published_by_username} · {new Date(v.effective_from).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
