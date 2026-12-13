import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ShieldCheck, Tag } from 'lucide-react';
import { subscriptionsApi, type CompanySummary } from '../../../../shared/api/endpoints';
import { subscriptionV2Api } from './api';
import { formatMoney } from './calculations';
import { Button } from '../../../../shared/components/ui/Button';
import { StatusBadge } from '../../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../../App';
import { getApiErrorMessage } from '../../../../shared/utilities/errors';

export function EntitlementsSection({ companies }: { companies: CompanySummary[] }) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState(companies[0]?.id ?? 'tenant-yasrah-001');

  const { data: ent, isLoading } = useQuery({
    queryKey: ['platform', 'subscriptions', tenantId, 'entitlements'],
    queryFn: () => subscriptionsApi.getEntitlementsForTenant(tenantId),
    enabled: Boolean(tenantId),
  });

  const overrideMutation = useMutation({
    mutationFn: ({ feature_key, enabled }: { feature_key: string; enabled: boolean }) =>
      subscriptionV2Api.setFeatureOverride(tenantId, { feature_key, enabled }),
    onSuccess: () => {
      toast.success('Tenant feature entitlement override saved and cache invalidated');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions', tenantId, 'entitlements'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Override failed')),
  });

  const rawEnt = ent as unknown as { plan_features?: string[]; features?: string[]; entitled_features?: string[]; status?: string; subscription_status?: string } | undefined;
  const effectiveFeatures: string[] = rawEnt?.entitled_features ?? rawEnt?.features ?? [];
  const planFeatures: string[] = rawEnt?.plan_features ?? effectiveFeatures;
  const activeSet = new Set(effectiveFeatures);
  const entStatus = rawEnt?.subscription_status ?? rawEnt?.status;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Entitlements & ERP/MES Feature Enforcement</h2>
          <p className="text-xs text-slate-500">
            Inspect effective tenant entitlements derived from immutable plan versions plus tenant-level restriction overrides.
          </p>
        </div>
        <select
          aria-label="Select tenant for entitlements"
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
        >
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {isLoading || !ent ? (
        <div className="p-6 text-xs text-slate-500">Loading entitlement snapshot...</div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-slate-700" />
              <span className="text-sm font-semibold text-slate-900">{ent.plan_name ?? 'No Plan'}</span>
              <span className="text-xs font-mono text-slate-500">{ent.plan_code ?? '—'}</span>
              {entStatus && <StatusBadge status={entStatus} />}
            </div>
            <span className="text-xs text-slate-500">{effectiveFeatures.length} active module entitlements</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {planFeatures.map((fk) => {
              const enabled = activeSet.has(fk);
              return (
                <div key={fk} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs">
                  <div>
                    <div className="font-mono font-medium text-slate-900">{fk}</div>
                    <div className={`text-[11px] ${enabled ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {enabled ? 'Entitled (Active)' : 'Restricted by override / status'}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => overrideMutation.mutate({ feature_key: fk, enabled: !enabled })}
                  >
                    {enabled ? 'Restrict' : 'Allow'}
                  </Button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function UsageQuotasSection({ companies }: { companies: CompanySummary[] }) {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [tenantId, setTenantId] = useState(companies[0]?.id ?? 'tenant-yasrah-001');
  const [quotaCode, setQuotaCode] = useState('FINANCE_INVOICES');
  const [quantity, setQuantity] = useState('25');

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'usage-breakdown', tenantId],
    queryFn: () => subscriptionV2Api.getUsageBreakdown(tenantId),
    enabled: Boolean(tenantId),
  });

  const recordMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.recordUsageEvent(tenantId, {
        quota_code: quotaCode,
        quantity: Number(quantity),
        source_module: 'ERP_METERING',
      }),
    onSuccess: () => {
      toast.success(`Recorded +${quantity} usage event for ${quotaCode}`);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'usage-breakdown', tenantId] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Usage recording failed')),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Usage Metering & Quota Enforcement</h2>
          <p className="text-xs text-slate-500">
            Live ERP/MES record counts combined with idempotent metered usage events, soft warning thresholds, and policy-gated overage charges.
          </p>
        </div>
        <select
          aria-label="Select tenant for usage"
          value={tenantId}
          onChange={(e) => setTenantId(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
        >
          {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {/* Record Idempotent Usage Event */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Quota Metric</label>
          <select value={quotaCode} onChange={(e) => setQuotaCode(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-mono">
            <option value="USERS">USERS</option>
            <option value="CRM_LEADS">CRM_LEADS</option>
            <option value="SALES_ORDERS">SALES_ORDERS</option>
            <option value="PRODUCTION_ACTIVE_JOBS">PRODUCTION_ACTIVE_JOBS</option>
            <option value="FINANCE_INVOICES">FINANCE_INVOICES</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Quantity (+)</label>
          <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} className="w-24 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
        </div>
        <Button size="sm" onClick={() => recordMutation.mutate()} disabled={recordMutation.isPending}>
          Record Usage Event
        </Button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-xs text-slate-500">Loading usage meters...</div>
        ) : (
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Quota</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Live</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Metered</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Total / Limit</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Utilization</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Policy</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Est. Overage</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Alert</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r) => (
                <tr key={r.quota_code}>
                  <td className="px-3 py-2 font-mono font-medium text-slate-900">{r.quota_code}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{r.live_usage}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{r.metered_events_usage}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {r.total_usage} / {r.quota_limit ?? 'Unlimited'}
                  </td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{r.quota_limit ? `${r.utilization_pct}%` : '—'}</td>
                  <td className="px-3 py-2 font-mono text-slate-600">{r.enforcement_policy}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatMoney(r.estimated_overage_charge, 'AED')}</td>
                  <td className="px-3 py-2"><StatusBadge status={r.alert_state} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function CouponsSection() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: coupons = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'coupons'],
    queryFn: () => subscriptionV2Api.listCoupons(),
  });
  const { data: redemptions = [] } = useQuery({
    queryKey: ['subscriptions-v2', 'coupon-redemptions'],
    queryFn: () => subscriptionV2Api.listCouponRedemptions(),
  });

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [discountType, setDiscountType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT'>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('15');
  const [testCode, setTestCode] = useState('LAUNCH20');
  const [testSubtotal, setTestSubtotal] = useState('3990');
  const [testResult, setTestResult] = useState<string | null>(null);

  const createMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.saveCoupon({
        code,
        name: name || code,
        discount_type: discountType,
        discount_value: Number(discountValue),
        currency: discountType === 'FIXED_AMOUNT' ? 'AED' : null,
        applies_to: 'FIRST_INVOICE',
        status: 'ACTIVE',
      }),
    onSuccess: (saved) => {
      toast.success(`Coupon ${saved.code} saved`);
      setCode('');
      setName('');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'coupons'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save coupon')),
  });

  const validateMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.validateCoupon({
        code: testCode,
        subtotal: Number(testSubtotal),
        currency: 'AED',
        plan_code: 'STANDARD',
      }),
    onSuccess: (res) => {
      setTestResult(
        res.valid
          ? `VALID: Discount -AED ${res.discount_amount.toFixed(2)} -> Net AED ${res.net_subtotal_after_discount.toFixed(2)}`
          : `REJECTED: ${res.reason}`
      );
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Coupons & Promotional Discounts</h2>
        <p className="text-xs text-slate-500">
          Percentage or fixed-amount promotions with plan eligibility, redemption caps, currency checks, and anti-stacking protection.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Plus className="h-4 w-4" /> Create Coupon
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <input placeholder="Code (e.g. RAMADAN15)" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
            <input placeholder="Campaign Name" value={name} onChange={(e) => setName(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            <select value={discountType} onChange={(e) => setDiscountType(e.target.value as 'PERCENTAGE' | 'FIXED_AMOUNT')} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
              <option value="PERCENTAGE">Percentage (%)</option>
              <option value="FIXED_AMOUNT">Fixed Amount (AED)</option>
            </select>
            <input type="number" step="0.01" value={discountValue} onChange={(e) => setDiscountValue(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </div>
          <Button size="sm" onClick={() => createMutation.mutate()} disabled={!code || createMutation.isPending}>Save Coupon</Button>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Tag className="h-4 w-4" /> Live Eligibility & Discount Validator
          </div>
          <div className="flex items-center gap-2">
            <input value={testCode} onChange={(e) => setTestCode(e.target.value.toUpperCase())} placeholder="Coupon code" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono w-36" />
            <input type="number" value={testSubtotal} onChange={(e) => setTestSubtotal(e.target.value)} placeholder="Subtotal" className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono w-28" />
            <Button size="sm" variant="secondary" onClick={() => validateMutation.mutate()}>Test Coupon</Button>
          </div>
          {testResult && <div className="rounded bg-slate-50 border border-slate-200 px-3 py-2 text-xs font-mono text-slate-800">{testResult}</div>}
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-xs text-slate-500">Loading coupons...</div>
        ) : (
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Code</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Name</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Discount</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Applies To</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Redemptions</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">{c.code}</td>
                  <td className="px-3 py-2 text-slate-700">{c.name}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">
                    {c.discount_type === 'PERCENTAGE' ? `${c.discount_value}%` : formatMoney(c.discount_value, c.currency ?? 'AED')}
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-600">{c.applies_to}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{c.current_redemptions} / {c.max_redemptions ?? '∞'}</td>
                  <td className="px-3 py-2"><StatusBadge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {redemptions.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Recent Redemptions ({redemptions.length})</h3>
          <div className="space-y-1 text-xs">
            {redemptions.map((r) => (
              <div key={r.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-1.5 font-mono">
                <span>{r.coupon_code}</span>
                <span>{r.tenant_id}</span>
                <span className="text-emerald-700">-{formatMoney(r.discount_amount, r.currency)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
