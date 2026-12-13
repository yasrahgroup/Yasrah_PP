import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, Play, RefreshCw } from 'lucide-react';
import type { CompanySummary } from '../../../../shared/api/endpoints';
import { subscriptionV2Api } from './api';
import { formatMoney } from './calculations';
import { Button } from '../../../../shared/components/ui/Button';
import { StatusBadge } from '../../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../../App';
import { getApiErrorMessage } from '../../../../shared/utilities/errors';

export function CustomersProfilesSection({ companies }: { companies: CompanySummary[] }) {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'billing-profiles'],
    queryFn: () => subscriptionV2Api.listBillingProfiles(),
  });

  const [selectedTenantId, setSelectedTenantId] = useState(companies[0]?.id ?? 'tenant-yasrah-001');
  const activeProfile = profiles.find((p) => p.tenant_id === selectedTenantId);
  const activeCompany = companies.find((c) => c.id === selectedTenantId);

  const [legalName, setLegalName] = useState('');
  const [billingEmail, setBillingEmail] = useState('');
  const [taxId, setTaxId] = useState('');
  const [countryCode, setCountryCode] = useState('AE');
  const [taxExempt, setTaxExempt] = useState(false);

  const saveMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.upsertBillingProfile(selectedTenantId, {
        legal_name: legalName || activeProfile?.legal_name || activeCompany?.name || selectedTenantId,
        billing_email: billingEmail || activeProfile?.billing_email || activeCompany?.contact_email || '',
        tax_id: taxId || activeProfile?.tax_id || '',
        country_code: countryCode || activeProfile?.country_code || 'AE',
        tax_exempt: taxExempt,
      }),
    onSuccess: () => {
      toast.success('Customer billing profile updated');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'billing-profiles'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save billing profile')),
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Customers & Billing Profiles</h2>
        <p className="text-xs text-slate-500">
          Billing identity separated cleanly from login auth — legal entity, VAT/GST TRN, exemption flags, delivery preferences, and masked gateway payment methods.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 space-y-2">
          {companies.map((c) => {
            const prof = profiles.find((p) => p.tenant_id === c.id);
            const selected = c.id === selectedTenantId;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setSelectedTenantId(c.id);
                  setLegalName(prof?.legal_name ?? c.name);
                  setBillingEmail(prof?.billing_email ?? c.contact_email ?? '');
                  setTaxId(prof?.tax_id ?? '');
                  setCountryCode(prof?.country_code ?? 'AE');
                  setTaxExempt(Boolean(prof?.tax_exempt));
                }}
                className={`w-full text-left rounded-xl border p-3.5 text-xs ${
                  selected ? 'border-slate-900 bg-slate-50' : 'border-slate-200 bg-white hover:bg-slate-50/70'
                }`}
              >
                <div className="font-semibold text-slate-900">{prof?.legal_name ?? c.name}</div>
                <div className="mt-0.5 text-slate-500">{prof?.billing_email ?? c.contact_email ?? 'No billing email'}</div>
                <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-slate-500">
                  <span>{prof?.tax_id ?? 'No Tax ID'}</span>
                  <span>{prof?.payment_method_brand ? `${prof.payment_method_brand} ****${prof.payment_method_last4}` : 'No Card Token'}</span>
                </div>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          {isLoading ? (
            <div className="text-xs text-slate-500">Loading billing profile...</div>
          ) : (
            <>
              <h3 className="text-sm font-semibold text-slate-900">Edit Billing Profile — {activeCompany?.name ?? selectedTenantId}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Legal Entity Name</label>
                  <input value={legalName || activeProfile?.legal_name || ''} onChange={(e) => setLegalName(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Billing Email</label>
                  <input value={billingEmail || activeProfile?.billing_email || ''} onChange={(e) => setBillingEmail(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">VAT / GST / Tax Registration ID</label>
                  <input value={taxId || activeProfile?.tax_id || ''} onChange={(e) => setTaxId(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">Country Jurisdiction</label>
                  <select value={countryCode || activeProfile?.country_code || 'AE'} onChange={(e) => setCountryCode(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
                    <option value="AE">AE (United Arab Emirates)</option>
                    <option value="SA">SA (Saudi Arabia)</option>
                    <option value="IN">IN (India)</option>
                    <option value="US">US (United States)</option>
                    <option value="GB">GB (United Kingdom)</option>
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700">
                <input type="checkbox" checked={taxExempt} onChange={(e) => setTaxExempt(e.target.checked)} />
                <span>Tax Exempt Customer (applies 0% ZERO-EXEMPT automatically on invoices)</span>
              </label>
              <div className="pt-2">
                <Button size="sm" onClick={() => saveMutation.mutate()} disabled={saveMutation.isPending}>
                  Save Billing Profile
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function TaxComplianceSection() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'tax-configs'],
    queryFn: () => subscriptionV2Api.listTaxConfigs(),
  });

  const [taxCode, setTaxCode] = useState('AE-VAT-5');
  const [amount, setAmount] = useState('3990');
  const [inclusive, setInclusive] = useState(false);
  const [calcOutput, setCalcOutput] = useState<{
    tax_code: string;
    taxable_subtotal: number;
    tax_amount: number;
    gross_total: number;
    breakdown: Array<{ name: string; rate_pct: number; amount: number }>;
  } | null>(null);

  const [newCode, setNewCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newCountry, setNewCountry] = useState('GB');
  const [newRate, setNewRate] = useState('20');

  const calcMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.calculateTax({ amount: Number(amount), tax_code: taxCode, inclusive }),
    onSuccess: (res) => setCalcOutput(res),
  });

  const saveTaxMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.saveTaxConfig({
        tax_code: newCode,
        name: newName || newCode,
        jurisdiction_country: newCountry,
        rate_pct: Number(newRate),
        inclusive: false,
        components_json: JSON.stringify([{ name: newName || newCode, rate_pct: Number(newRate) }]),
        active: true,
      }),
    onSuccess: () => {
      toast.success(`Tax rule ${newCode} saved`);
      setNewCode('');
      setNewName('');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'tax-configs'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save tax rule')),
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Tax & Jurisdictional Compliance</h2>
        <p className="text-xs text-slate-500">
          Multi-jurisdiction VAT/GST rules supporting tax-exclusive, tax-inclusive, multi-component breakdowns (e.g., CGST+SGST), and exemptions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Calculator className="h-4 w-4" /> Deterministic Tax Calculator
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select value={taxCode} onChange={(e) => setTaxCode(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white font-mono">
              {configs.map((t) => <option key={t.id} value={t.tax_code}>{t.tax_code} ({t.rate_pct}%)</option>)}
            </select>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-28 rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
            <label className="inline-flex items-center gap-1 text-xs">
              <input type="checkbox" checked={inclusive} onChange={(e) => setInclusive(e.target.checked)} />
              Inclusive
            </label>
            <Button size="sm" variant="secondary" onClick={() => calcMutation.mutate()}>Calculate</Button>
          </div>
          {calcOutput && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs font-mono space-y-1">
              <div>Taxable Subtotal: {formatMoney(calcOutput.taxable_subtotal, 'AED')}</div>
              <div>Tax ({calcOutput.tax_code}): {formatMoney(calcOutput.tax_amount, 'AED')}</div>
              <div className="font-semibold text-slate-900">Gross Total: {formatMoney(calcOutput.gross_total, 'AED')}</div>
              {calcOutput.breakdown.map((b, idx) => (
                <div key={idx} className="text-[11px] text-slate-600">↳ {b.name} ({b.rate_pct}%): {b.amount.toFixed(2)}</div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="text-sm font-semibold text-slate-900">Add Tax Jurisdiction</div>
          <div className="grid grid-cols-2 gap-2">
            <input placeholder="Tax Code (e.g. UK-VAT-20)" value={newCode} onChange={(e) => setNewCode(e.target.value.toUpperCase())} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
            <input placeholder="Display Name" value={newName} onChange={(e) => setNewName(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
            <input placeholder="Country ISO (e.g. GB)" value={newCountry} onChange={(e) => setNewCountry(e.target.value.toUpperCase())} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
            <input type="number" step="0.01" placeholder="Rate %" value={newRate} onChange={(e) => setNewRate(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </div>
          <Button size="sm" onClick={() => saveTaxMutation.mutate()} disabled={!newCode || saveTaxMutation.isPending}>Save Tax Rule</Button>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-xs text-slate-500">Loading tax rules...</div>
        ) : (
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Tax Code</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Name</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Country</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Rate %</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Mode</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {configs.map((t) => (
                <tr key={t.id}>
                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">{t.tax_code}</td>
                  <td className="px-3 py-2 text-slate-700">{t.name}</td>
                  <td className="px-3 py-2 font-mono">{t.jurisdiction_country}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{t.rate_pct}%</td>
                  <td className="px-3 py-2">{t.inclusive ? 'Inclusive' : 'Exclusive'}</td>
                  <td className="px-3 py-2"><StatusBadge status={t.active ? 'ACTIVE' : 'INACTIVE'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export function NotificationsSection() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: configs = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'notif-configs'],
    queryFn: () => subscriptionV2Api.listNotificationConfigs(),
  });
  const { data: logs = [] } = useQuery({
    queryKey: ['subscriptions-v2', 'notif-logs'],
    queryFn: () => subscriptionV2Api.listNotificationLogs(),
  });

  const toggleMutation = useMutation({
    mutationFn: ({ eventCode, enabled }: { eventCode: string; enabled: boolean }) =>
      subscriptionV2Api.updateNotificationConfig(eventCode, { enabled }),
    onSuccess: () => {
      toast.success('Notification rule updated');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'notif-configs'] });
    },
  });

  const retryMutation = useMutation({
    mutationFn: (logId: string) => subscriptionV2Api.retryNotificationLog(logId),
    onSuccess: () => {
      toast.success('Notification delivery retried');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'notif-logs'] });
    },
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Billing & Lifecycle Notifications (20 Events)</h2>
        <p className="text-xs text-slate-500">
          Configure automated billing communications, reminder offsets, and inspect idempotent delivery logs.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-xs text-slate-500">Loading notification templates...</div>
        ) : (
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Event Code</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Recipient</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Offset (d)</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Subject Template</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Enabled</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {configs.map((c) => (
                <tr key={c.id}>
                  <td className="px-3 py-2 font-mono font-medium text-slate-900">{c.event_code}</td>
                  <td className="px-3 py-2 font-mono text-slate-600">{c.recipient_rule}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{c.reminder_offset_days}</td>
                  <td className="px-3 py-2 text-slate-700">{c.subject_template}</td>
                  <td className="px-3 py-2 text-right">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => toggleMutation.mutate({ eventCode: c.event_code, enabled: !c.enabled })}
                    >
                      {c.enabled ? 'Enabled' : 'Disabled'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Delivery Log ({logs.length})</h3>
        <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
          {logs.map((l) => (
            <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2">
              <span className="font-mono font-medium">{l.event_code}</span>
              <span className="text-slate-600">{l.recipient_email} — {l.subject}</span>
              <div className="flex items-center gap-2">
                <StatusBadge status={l.status} />
                <Button size="sm" variant="secondary" onClick={() => retryMutation.mutate(l.id)}>
                  <RefreshCw className="h-3 w-3 mr-1" /> Retry
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BillingSettingsSection() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: settings, isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'settings'],
    queryFn: () => subscriptionV2Api.getSettings(),
  });

  const [evalDate, setEvalDate] = useState('');
  const [runResult, setRunResult] = useState<string | null>(null);

  const saveMutation = useMutation({
    mutationFn: (patch: Record<string, unknown>) => subscriptionV2Api.updateSettings(patch),
    onSuccess: () => {
      toast.success('Global billing settings updated');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'settings'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to update settings')),
  });

  const runRecurringMutation = useMutation({
    mutationFn: () => subscriptionV2Api.runRecurringBilling(evalDate ? new Date(evalDate).toISOString() : undefined),
    onSuccess: (res) => {
      setRunResult(JSON.stringify(res));
      toast.success('Idempotent recurring billing cycle executed');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Billing cycle run failed')),
  });

  if (isLoading || !settings) return <div className="p-8 text-sm text-slate-500">Loading billing settings...</div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Global Billing Settings & Recurring Scheduler</h2>
        <p className="text-xs text-slate-500">
          Invoice numbering prefixes, trial expiry & anti-abuse policies, grace periods, self-service portal permissions, and idempotent recurring billing trigger.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Invoice Prefix</label>
          <input
            defaultValue={settings.invoice_prefix}
            onBlur={(e) => saveMutation.mutate({ invoice_prefix: e.target.value })}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Default Trial Days</label>
          <input
            type="number"
            defaultValue={settings.default_trial_days}
            onBlur={(e) => saveMutation.mutate({ default_trial_days: Number(e.target.value) })}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Trial Expiry Policy</label>
          <select
            value={settings.trial_expiry_policy}
            onChange={(e) => saveMutation.mutate({ trial_expiry_policy: e.target.value })}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5 bg-white"
          >
            <option value="EXPIRE">Expire Access Immediately</option>
            <option value="SUSPEND">Suspend Workspace</option>
            <option value="CONVERT_IF_AUTHORIZED">Auto-Convert if Authorized</option>
            <option value="GRACE_PERIOD">Enter Grace Period</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Grace Period (Days)</label>
          <input
            type="number"
            defaultValue={settings.billing_grace_days}
            onBlur={(e) => saveMutation.mutate({ billing_grace_days: Number(e.target.value) })}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Legal Seller Entity</label>
          <input
            defaultValue={settings.legal_entity_name}
            onBlur={(e) => saveMutation.mutate({ legal_entity_name: e.target.value })}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-500 mb-1">Seller Tax Registration</label>
          <input
            defaultValue={settings.legal_tax_id}
            onBlur={(e) => saveMutation.mutate({ legal_tax_id: e.target.value })}
            className="w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono"
          />
        </div>
        <div className="md:col-span-3 flex flex-wrap gap-4 pt-2 border-t border-slate-100">
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={settings.prevent_repeat_trials} onChange={(e) => saveMutation.mutate({ prevent_repeat_trials: e.target.checked })} />
            Prevent Repeat Trials (Anti-Abuse)
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={settings.allow_tenant_self_upgrade} onChange={(e) => saveMutation.mutate({ allow_tenant_self_upgrade: e.target.checked })} />
            Allow Portal Self-Upgrade
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={settings.allow_tenant_self_downgrade} onChange={(e) => saveMutation.mutate({ allow_tenant_self_downgrade: e.target.checked })} />
            Allow Portal Self-Downgrade
          </label>
          <label className="inline-flex items-center gap-1.5">
            <input type="checkbox" checked={settings.allow_tenant_self_cancel} onChange={(e) => saveMutation.mutate({ allow_tenant_self_cancel: e.target.checked })} />
            Allow Portal Self-Cancel
          </label>
        </div>
      </div>

      {/* Idempotent Recurring Billing Runner */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="text-sm font-semibold text-slate-900">Idempotent Recurring Billing Sweep</h3>
        <p className="text-xs text-slate-500">
          Processes due renewals, scheduled downgrades, end-of-term cancellations, and trial expiries safely with billing-period idempotency keys.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            aria-label="Evaluation date override"
            value={evalDate}
            onChange={(e) => setEvalDate(e.target.value)}
            className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
          />
          <Button size="sm" onClick={() => runRecurringMutation.mutate()} disabled={runRecurringMutation.isPending}>
            <Play className="h-3.5 w-3.5 mr-1" /> Run Billing Cycle Now
          </Button>
        </div>
        {runResult && (
          <pre className="rounded bg-slate-50 border border-slate-200 p-2.5 text-[11px] font-mono overflow-x-auto text-slate-700">
            {runResult}
          </pre>
        )}
      </div>
    </div>
  );
}

export function AuditHistorySection() {
  const [operationFilter, setOperationFilter] = useState('');
  const { data: events = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'audit', operationFilter],
    queryFn: () => subscriptionV2Api.listAuditEvents({ operation: operationFilter || undefined }),
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Financial & Commercial Audit History</h2>
          <p className="text-xs text-slate-500">
            Immutable audit ledger capturing actor, operation, entity, reason, and secret-redacted before/after snapshots.
          </p>
        </div>
        <input
          placeholder="Filter by operation (e.g. PLAN_PUBLISHED)"
          value={operationFilter}
          onChange={(e) => setOperationFilter(e.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs w-64 font-mono"
        />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-xs text-slate-500">Loading audit events...</div>
        ) : events.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">No audit events match the current filter.</div>
        ) : (
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Timestamp</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Actor</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Operation</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Entity</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Reason / Diff</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {events.map((ev) => (
                <tr key={ev.id}>
                  <td className="px-3 py-2 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {new Date(ev.created_at).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono text-slate-800">{ev.actor_username}</td>
                  <td className="px-3 py-2 font-mono font-semibold text-slate-900">{ev.operation}</td>
                  <td className="px-3 py-2 font-mono text-slate-600">{ev.entity_type}:{ev.entity_id ?? '—'}</td>
                  <td className="px-3 py-2 text-slate-600 max-w-md truncate">{ev.reason ?? ev.after_json ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
