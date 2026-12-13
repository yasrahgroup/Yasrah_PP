import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, RefreshCw, ShieldCheck, Webhook } from 'lucide-react';
import { subscriptionV2Api } from './api';
import { formatMoney } from './calculations';
import { Button } from '../../../../shared/components/ui/Button';
import { StatusBadge } from '../../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../../App';
import { getApiErrorMessage } from '../../../../shared/utilities/errors';

export function GatewaysSection() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: gateways = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'gateways'],
    queryFn: () => subscriptionV2Api.listGateways(),
  });
  const { data: transactions = [] } = useQuery({
    queryKey: ['subscriptions-v2', 'gateway-tx'],
    queryFn: () => subscriptionV2Api.listGatewayTransactions(),
  });
  const { data: webhooks = [] } = useQuery({
    queryKey: ['subscriptions-v2', 'webhooks'],
    queryFn: () => subscriptionV2Api.listWebhookEvents(),
  });
  const { data: invoices = [] } = useQuery({
    queryKey: ['subscriptions-v2', 'invoices'],
    queryFn: () => subscriptionV2Api.listInvoices(),
  });

  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
  const [simProvider, setSimProvider] = useState('STRIPE');
  const [simEventType, setSimEventType] = useState('payment.succeeded');

  const updateMutation = useMutation({
    mutationFn: ({ provider, mode, enabled }: { provider: string; mode: string; enabled: boolean }) =>
      subscriptionV2Api.updateGateway(provider, { mode, enabled }),
    onSuccess: (gw) => {
      toast.success(`${gw.display_name} updated (${gw.mode})`);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Gateway update failed')),
  });

  const testMutation = useMutation({
    mutationFn: (provider: string) => subscriptionV2Api.testGateway(provider),
    onSuccess: (res) => {
      if (res.reachable) toast.success(res.message);
      else toast.error(res.message);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'gateways'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Connection test failed')),
  });

  const simWebhookMutation = useMutation({
    mutationFn: () => {
      const inv = invoices.find((i) => i.id === selectedInvoiceId) ?? invoices.find((i) => i.amount_due > 0) ?? invoices[0];
      if (!inv) throw new Error('Generate an invoice first to test signed webhook reconciliation');
      return subscriptionV2Api.simulateSignedWebhook({
        provider: simProvider,
        event_type: simEventType,
        tenant_id: inv.tenant_id,
        invoice_id: inv.id,
        amount: inv.amount_due > 0 ? inv.amount_due : inv.total_amount,
        currency: inv.currency,
        failure_category: 'INSUFFICIENT_FUNDS',
        failure_reason: 'Sandbox card declined (insufficient funds)',
      });
    },
    onSuccess: (res) => {
      toast.success(`Webhook ${res.external_event_id}: ${res.status} (HMAC verified)`);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Webhook test failed')),
  });

  if (isLoading) return <div className="p-8 text-sm text-slate-500">Loading payment gateway adapters...</div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Payment Gateways & Signed Webhooks</h2>
        <p className="text-xs text-slate-500">
          Provider-independent gateway abstraction. API secrets and webhook signing secrets are read strictly from server environment variables and masked in all responses.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {gateways.map((gw) => (
          <div key={gw.id} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">{gw.display_name}</h3>
                <div className="text-xs font-mono text-slate-500">{gw.provider} · {gw.webhook_endpoint_path}</div>
              </div>
              <StatusBadge status={gw.enabled ? 'ACTIVE' : 'INACTIVE'} />
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200">
              <div>
                <div className="text-slate-500">API Secret Env Var</div>
                <div className="font-mono text-slate-800">{gw.secret_env_var}</div>
                <div className={`text-[11px] ${gw.secret_configured ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {gw.secret_configured ? 'Configured in env' : 'Env not set (Sandbox active)'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Webhook Secret Env Var</div>
                <div className="font-mono text-slate-800">{gw.webhook_secret_env_var}</div>
                <div className="text-[11px] text-slate-600">Public key: {gw.public_key_hint || '—'}</div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <select
                  aria-label={`${gw.provider} mode`}
                  value={gw.mode}
                  onChange={(e) => updateMutation.mutate({ provider: gw.provider, mode: e.target.value, enabled: gw.enabled })}
                  className="rounded border border-slate-300 px-2 py-1 text-xs bg-white"
                >
                  <option value="SANDBOX">SANDBOX</option>
                  <option value="PRODUCTION">PRODUCTION</option>
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => updateMutation.mutate({ provider: gw.provider, mode: gw.mode, enabled: !gw.enabled })}
                >
                  {gw.enabled ? 'Disable' : 'Enable'}
                </Button>
              </div>
              <Button size="sm" variant="secondary" onClick={() => testMutation.mutate(gw.provider)}>
                <ShieldCheck className="h-3.5 w-3.5 mr-1" /> Test Connection
              </Button>
            </div>
          </div>
        ))}
      </div>

      {/* Sandbox Signed Webhook Verification Workbench */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Webhook className="h-4 w-4 text-slate-700" />
          <h3 className="text-sm font-semibold text-slate-900">Sandbox Signed Webhook Delivery Test</h3>
        </div>
        <p className="text-xs text-slate-500">
          Dispatches an HMAC-SHA256 signed webhook event through the real verification pipeline to test authoritative payment capture or dunning triggers.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select value={simProvider} onChange={(e) => setSimProvider(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
            <option value="STRIPE">STRIPE</option>
            <option value="RAZORPAY">RAZORPAY</option>
          </select>
          <select value={simEventType} onChange={(e) => setSimEventType(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
            <option value="payment.succeeded">payment.succeeded</option>
            <option value="payment.failed">payment.failed</option>
          </select>
          <select value={selectedInvoiceId} onChange={(e) => setSelectedInvoiceId(e.target.value)} className="rounded border border-slate-300 px-2.5 py-1.5 text-xs bg-white">
            <option value="">Auto-select open invoice</option>
            {invoices.map((inv) => (
              <option key={inv.id} value={inv.id}>
                {inv.invoice_number} ({inv.status} · Due {formatMoney(inv.amount_due, inv.currency)})
              </option>
            ))}
          </select>
          <Button size="sm" onClick={() => simWebhookMutation.mutate()} disabled={simWebhookMutation.isPending}>
            Send Signed Webhook
          </Button>
        </div>
      </div>

      {/* Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Gateway Transaction Log ({transactions.length})</h3>
          <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
            {transactions.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between border border-slate-200 rounded px-2.5 py-1.5">
                <span className="font-mono">{tx.provider} · {tx.operation}</span>
                <span className="font-mono tabular-nums">{formatMoney(tx.amount, tx.currency)}</span>
                <StatusBadge status={tx.status} />
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Webhook Ingestion Ledger ({webhooks.length})</h3>
          {webhooks.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">No webhook events ingested yet.</div>
          ) : (
            <div className="space-y-1.5 max-h-60 overflow-y-auto text-xs">
              {webhooks.map((w) => (
                <div key={w.id} className="flex items-center justify-between border border-slate-200 rounded px-2.5 py-1.5">
                  <span className="font-mono truncate max-w-[180px]">{w.external_event_id}</span>
                  <span className="text-slate-600">{w.event_type}</span>
                  <span className="font-mono text-[11px]">{w.signature_verified ? 'HMAC OK' : 'REJECTED'} · {w.processing_status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export function DunningSection() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: policy } = useQuery({
    queryKey: ['subscriptions-v2', 'dunning-policy'],
    queryFn: () => subscriptionV2Api.getDunningPolicy(),
  });
  const { data: attempts = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'dunning-attempts'],
    queryFn: () => subscriptionV2Api.listDunningAttempts(),
  });

  const [intervals, setIntervals] = useState('[1,3,7]');
  const [maxRetries, setMaxRetries] = useState('3');
  const [graceDays, setGraceDays] = useState('7');
  const [finalAction, setFinalAction] = useState<'SUSPEND' | 'CANCEL' | 'EXPIRE'>('SUSPEND');

  const savePolicyMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.updateDunningPolicy({
        retry_intervals_days_json: intervals,
        max_retries: Number(maxRetries),
        grace_period_days: Number(graceDays),
        final_action: finalAction,
        stop_on_permanent_failure: true,
      }),
    onSuccess: () => {
      toast.success('Dunning recovery policy saved');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'dunning-policy'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to save dunning policy')),
  });

  const retryMutation = useMutation({
    mutationFn: ({ id, succeed }: { id: string; succeed: boolean }) =>
      subscriptionV2Api.retryDunningAttempt(id, succeed),
    onSuccess: (res) => {
      toast.success(`Dunning retry result: ${res.status}`);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Retry failed')),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => subscriptionV2Api.cancelDunningAttempt(id),
    onSuccess: () => {
      toast.success('Scheduled retry cancelled');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2', 'dunning-attempts'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Cancel failed')),
  });

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Dunning & Failed Payment Recovery</h2>
        <p className="text-xs text-slate-500">
          Configurable retry intervals, permanent failure stop-rules, manual recovery retries, and final suspension/cancellation enforcement.
        </p>
      </div>

      {/* Policy Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Active Retry Schedule Policy</h3>
          {policy && (
            <span className="text-xs font-mono text-slate-500">
              Current: {policy.retry_intervals_days_json} · Max {policy.max_retries} · Final: {policy.final_action}
            </span>
          )}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Retry Offsets (Days JSON)</label>
            <input value={intervals} onChange={(e) => setIntervals(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Max Retries</label>
            <input type="number" value={maxRetries} onChange={(e) => setMaxRetries(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Grace Period (Days)</label>
            <input type="number" value={graceDays} onChange={(e) => setGraceDays(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Final Action</label>
            <select value={finalAction} onChange={(e) => setFinalAction(e.target.value as 'SUSPEND' | 'CANCEL' | 'EXPIRE')} className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white">
              <option value="SUSPEND">SUSPEND</option>
              <option value="CANCEL">CANCEL</option>
              <option value="EXPIRE">EXPIRE</option>
            </select>
          </div>
          <Button size="sm" onClick={() => savePolicyMutation.mutate()} disabled={savePolicyMutation.isPending}>
            Save Policy
          </Button>
        </div>
      </div>

      {/* Attempts Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-xs text-slate-500">Loading dunning queue...</div>
        ) : attempts.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">No failed payment recovery attempts queued.</div>
        ) : (
          <table className="min-w-full text-xs">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Tenant</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Attempt #</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Failure Category</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Status</th>
                <th className="px-3 py-2 text-left font-medium text-slate-600">Next Retry</th>
                <th className="px-3 py-2 text-right font-medium text-slate-600">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attempts.map((d) => (
                <tr key={d.id}>
                  <td className="px-3 py-2 font-mono">{d.tenant_id}</td>
                  <td className="px-3 py-2 font-mono">#{d.attempt_number}</td>
                  <td className="px-3 py-2 font-mono text-amber-800">{d.failure_category}</td>
                  <td className="px-3 py-2"><StatusBadge status={d.status} /></td>
                  <td className="px-3 py-2 font-mono tabular-nums text-slate-600">
                    {d.next_retry_at ? new Date(d.next_retry_at).toLocaleDateString() : '—'}
                  </td>
                  <td className="px-3 py-2 text-right space-x-1.5 whitespace-nowrap">
                    {d.status === 'SCHEDULED' && (
                      <>
                        <Button size="sm" onClick={() => retryMutation.mutate({ id: d.id, succeed: true })}>
                          <CheckCircle2 className="h-3 w-3 mr-1" /> Retry (Recover)
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => retryMutation.mutate({ id: d.id, succeed: false })}>
                          <RefreshCw className="h-3 w-3 mr-1" /> Retry (Decline)
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => cancelMutation.mutate(d.id)}>
                          Cancel
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
