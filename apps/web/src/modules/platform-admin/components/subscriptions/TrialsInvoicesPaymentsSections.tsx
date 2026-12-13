import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, Plus, RotateCcw } from 'lucide-react';
import { subscriptionsApi, type CompanySummary } from '../../../../shared/api/endpoints';
import { subscriptionV2Api } from './api';
import { formatMoney } from './calculations';
import { Button } from '../../../../shared/components/ui/Button';
import { StatusBadge } from '../../../../shared/components/ui/StatusBadge';
import { useAppToast } from '../../../../App';
import { getApiErrorMessage } from '../../../../shared/utilities/errors';
import {
  generateTemplatedDownload,
  TemplatedExportControl,
  TemplateUnavailableError,
} from '../../../../shared/templates';
import type { SubscriptionInvoiceV2 } from './types';

export function TrialsSection({ companies }: { companies: CompanySummary[] }) {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: allSubs = [], isLoading } = useQuery({
    queryKey: ['platform', 'subscriptions', 'all'],
    queryFn: () => subscriptionsApi.listAll(),
  });

  const [extendDays, setExtendDays] = useState('7');
  const [convertPlan, setConvertPlan] = useState('STANDARD');

  const actionMutation = useMutation({
    mutationFn: ({ tenantId, payload }: { tenantId: string; payload: Record<string, unknown> }) =>
      subscriptionV2Api.lifecycleV2(tenantId, payload),
    onSuccess: () => {
      toast.success('Trial lifecycle action completed');
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] });
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Trial action failed')),
  });

  const nameOf = (tid: string) => companies.find((c) => c.id === tid)?.name ?? tid;
  const trialSubs = allSubs.filter((s) => s.status === 'TRIAL');
  const expiredSubs = allSubs.filter((s) => s.status === 'EXPIRED');

  if (isLoading) return <div className="p-8 text-sm text-slate-500">Loading trials pipeline...</div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Trials & Conversion Management</h2>
        <p className="text-xs text-slate-500">
          Track active evaluation trials, extend trial windows with audit notes, convert to paid plans, or enforce trial expiry policies.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Active Trials ({trialSubs.length})
          </span>
          <div className="flex items-center gap-2 text-xs">
            <label className="text-slate-600">Extend days:</label>
            <input
              type="number"
              min={1}
              max={90}
              value={extendDays}
              onChange={(e) => setExtendDays(e.target.value)}
              className="w-16 rounded border border-slate-300 px-2 py-1 font-mono text-xs"
            />
            <label className="text-slate-600">Convert target:</label>
            <select
              value={convertPlan}
              onChange={(e) => setConvertPlan(e.target.value)}
              className="rounded border border-slate-300 px-2 py-1 bg-white text-xs"
            >
              <option value="STARTER">STARTER</option>
              <option value="STANDARD">STANDARD</option>
              <option value="ENTERPRISE">ENTERPRISE</option>
            </select>
          </div>
        </div>
        {trialSubs.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">No active trials currently running. Provision a trial from the Subscriptions workspace.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-xs">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Customer</th>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Plan</th>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Status</th>
                  <th className="px-4 py-2 text-left font-medium text-slate-600">Trial Ends</th>
                  <th className="px-4 py-2 text-right font-medium text-slate-600">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {trialSubs.map((s) => (
                  <tr key={s.tenant_id}>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{nameOf(s.tenant_id)}</td>
                    <td className="px-4 py-2.5 font-mono">{s.plan_code}</td>
                    <td className="px-4 py-2.5"><StatusBadge status={s.status} /></td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-600">
                      {(() => {
                        const tEnd = (s as unknown as { trial_end?: string | null }).trial_end ?? s.valid_until;
                        return tEnd ? new Date(tEnd).toLocaleDateString() : '—';
                      })()}
                    </td>
                    <td className="px-4 py-2.5 text-right space-x-1.5 whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          actionMutation.mutate({
                            tenantId: s.tenant_id,
                            payload: { action: 'EXTEND_TRIAL', extra_days: Number(extendDays), reason: `Extended trial by ${extendDays} days` },
                          })
                        }
                      >
                        Extend +{extendDays}d
                      </Button>
                      <Button
                        size="sm"
                        onClick={() =>
                          actionMutation.mutate({
                            tenantId: s.tenant_id,
                            payload: { action: 'CONVERT_TRIAL', plan_code: convertPlan, reason: 'Converted trial to paid subscription' },
                          })
                        }
                      >
                        Convert to Paid
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          actionMutation.mutate({
                            tenantId: s.tenant_id,
                            payload: { action: 'CANCEL', reason: 'Trial cancelled by admin' },
                          })
                        }
                      >
                        Cancel
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {expiredSubs.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Expired Subscriptions ({expiredSubs.length})</h3>
          <div className="space-y-2">
            {expiredSubs.map((s) => (
              <div key={s.tenant_id} className="flex items-center justify-between text-xs border border-slate-200 rounded-lg px-3 py-2">
                <span><strong>{nameOf(s.tenant_id)}</strong> · {s.plan_code}</span>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => actionMutation.mutate({ tenantId: s.tenant_id, payload: { action: 'REACTIVATE', reason: 'Reactivated after expiry' } })}
                >
                  Reactivate
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function InvoicesSection({ companies }: { companies: CompanySummary[] }) {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: invoices = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'invoices'],
    queryFn: () => subscriptionV2Api.listInvoices(),
  });
  const { data: creditNotes = [] } = useQuery({
    queryKey: ['subscriptions-v2', 'credit-notes'],
    queryFn: () => subscriptionV2Api.listCreditNotes(),
  });

  const [creating, setCreating] = useState(false);
  const [tenantId, setTenantId] = useState(companies[0]?.id ?? 'tenant-yasrah-001');
  const [description, setDescription] = useState('Commercial Subscription Charge');
  const [amount, setAmount] = useState('3990');
  const [couponCode, setCouponCode] = useState('');
  const [taxCode, setTaxCode] = useState('AE-VAT-5');
  const [autoFinalize, setAutoFinalize] = useState(true);

  const createMutation = useMutation({
    mutationFn: () =>
      subscriptionV2Api.generateInvoice({
        tenant_id: tenantId,
        invoice_type: 'ADJUSTMENT',
        coupon_code: couponCode || null,
        tax_code: taxCode || null,
        auto_finalize: autoFinalize,
        notes: description,
        lines: [{ line_type: 'SUBSCRIPTION', description, quantity: 1, unit_price: Number(amount) }],
      }),
    onSuccess: (res) => {
      toast.success(`Invoice ${res.invoice.invoice_number} generated`);
      setCreating(false);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Failed to generate invoice')),
  });

  const finalizeMutation = useMutation({
    mutationFn: (id: string) => subscriptionV2Api.finalizeInvoice(id),
    onSuccess: () => {
      toast.success('Invoice finalized and locked');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Finalize failed')),
  });

  const voidMutation = useMutation({
    mutationFn: (id: string) => subscriptionV2Api.voidInvoice(id, 'Voided by platform finance admin'),
    onSuccess: () => {
      toast.success('Invoice voided');
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Void failed')),
  });

  const creditMutation = useMutation({
    mutationFn: ({ id, amount: amt }: { id: string; amount: number }) =>
      subscriptionV2Api.issueCreditNote(id, amt, 'Commercial goodwill / adjustment credit note'),
    onSuccess: (cn) => {
      toast.success(`Credit Note ${cn.credit_note_number} issued`);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Credit note failed')),
  });

  const nameOf = (tid: string) => companies.find((c) => c.id === tid)?.name ?? tid;

  const handleDownloadInvoicePdf = (inv: SubscriptionInvoiceV2) => {
    try {
      const { template, filename } = generateTemplatedDownload({
        category: 'SUBSCRIPTION_BILL',
        format: 'PDF',
        payload: {
          filenameBase: `subscription-invoice-${inv.invoice_number}`,
          title: `Subscription Tax Invoice ${inv.invoice_number}`,
          subtitle: `${nameOf(inv.tenant_id)} · ${inv.invoice_type}`,
          documentNumber: inv.invoice_number,
          issueDate: inv.issue_date,
          dueDate: inv.due_date ?? undefined,
          currency: inv.currency,
          party: {
            label: 'Tenant Customer',
            name: nameOf(inv.tenant_id),
          },
          metadata: [
            { label: 'Tenant ID', value: String(inv.tenant_id) },
            { label: 'Invoice Type', value: String(inv.invoice_type) },
            { label: 'Status', value: String(inv.status) },
            { label: 'Billing Period', value: `${inv.billing_period_start?.slice(0, 10) ?? '—'} to ${inv.billing_period_end?.slice(0, 10) ?? '—'}` },
          ],
          columns: [
            { key: 'description', label: 'Description' },
            { key: 'type', label: 'Type' },
            { key: 'qty', label: 'Qty', align: 'right' },
            { key: 'unit_price', label: `Unit Price (${inv.currency})`, align: 'right' },
            { key: 'line_total', label: `Line Total (${inv.currency})`, align: 'right' },
          ],
          rows:
            inv.lines && inv.lines.length > 0
              ? inv.lines.map((ln) => ({
                  description: ln.description,
                  type: ln.line_type,
                  qty: ln.quantity,
                  unit_price: ln.unit_price.toFixed(2),
                  line_total: ln.line_total.toFixed(2),
                }))
              : [
                  {
                    description: inv.notes || `Subscription Charge (${inv.invoice_type})`,
                    type: 'SUBSCRIPTION',
                    qty: 1,
                    unit_price: inv.subtotal.toFixed(2),
                    line_total: inv.subtotal.toFixed(2),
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
      toast.success('Subscription Bill Downloaded', `${filename} (${template.name})`);
    } catch (err) {
      if (err instanceof TemplateUnavailableError) {
        toast.error('Template Unavailable', err.reason);
      } else {
        toast.error('Invoice Export Failed', getApiErrorMessage(err, 'Unable to generate invoice PDF'));
      }
    }
  };

  if (isLoading) return <div className="p-8 text-sm text-slate-500">Loading invoice register...</div>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Invoices & Credit Notes</h2>
          <p className="text-xs text-slate-500">
            Sequential immutable invoices with tax breakdown, coupon validation, templated PDF/Excel/CSV export, voiding (unpaid), and credit notes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TemplatedExportControl
            category="SUBSCRIPTION_BILL"
            formats={['XLSX', 'CSV']}
            compact
            disabled={invoices.length === 0}
            getPayload={() => ({
              filenameBase: 'platform-subscription-invoices',
              title: 'Platform Subscription Invoices Ledger',
              subtitle: `${invoices.length} invoices across managed tenants`,
              currency: invoices[0]?.currency ?? 'AED',
              columns: [
                { key: 'invoice_number', label: 'Invoice #' },
                { key: 'customer', label: 'Customer' },
                { key: 'status', label: 'Status' },
                { key: 'currency', label: 'Currency' },
                { key: 'subtotal', label: 'Subtotal', align: 'right' },
                { key: 'tax_total', label: 'Tax', align: 'right' },
                { key: 'total_amount', label: 'Total', align: 'right' },
                { key: 'amount_due', label: 'Due', align: 'right' },
              ],
              rows: invoices.map((inv) => ({
                invoice_number: inv.invoice_number,
                customer: nameOf(inv.tenant_id),
                status: inv.status,
                currency: inv.currency,
                subtotal: inv.subtotal,
                tax_total: inv.tax_total,
                total_amount: inv.total_amount,
                amount_due: inv.amount_due,
              })),
              totals: {
                subtotal: invoices.reduce((s, i) => s + i.subtotal, 0),
                taxAmount: invoices.reduce((s, i) => s + i.tax_total, 0),
                totalAmount: invoices.reduce((s, i) => s + i.total_amount, 0),
                balanceDue: invoices.reduce((s, i) => s + i.amount_due, 0),
              },
            })}
          />
          <Button size="sm" onClick={() => setCreating((v) => !v)} className="whitespace-nowrap shrink-0">
            <Plus className="h-3.5 w-3.5 mr-1" /> {creating ? 'Close' : 'Generate Invoice'}
          </Button>
        </div>
      </div>

      {creating && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 grid grid-cols-1 md:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Tenant</label>
            <select value={tenantId} onChange={(e) => setTenantId(e.target.value)} className="w-full rounded border border-slate-300 px-2 py-1.5 text-xs bg-white">
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] text-slate-500 mb-1">Description</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Amount</label>
            <input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono" />
          </div>
          <div>
            <label className="block text-[11px] text-slate-500 mb-1">Coupon / Tax</label>
            <div className="flex gap-1">
              <input placeholder="Coupon" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} className="w-1/2 rounded border border-slate-300 px-2 py-1.5 text-xs font-mono" />
              <select value={taxCode} onChange={(e) => setTaxCode(e.target.value)} className="w-1/2 rounded border border-slate-300 px-1.5 py-1.5 text-xs bg-white">
                <option value="AE-VAT-5">AE 5%</option>
                <option value="SA-VAT-15">SA 15%</option>
                <option value="IN-GST-18">IN 18%</option>
                <option value="ZERO-EXEMPT">0%</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1 text-xs text-slate-600">
              <input type="checkbox" checked={autoFinalize} onChange={(e) => setAutoFinalize(e.target.checked)} />
              Finalize
            </label>
            <Button size="sm" onClick={() => createMutation.mutate()} disabled={createMutation.isPending}>Issue</Button>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Invoice #</th>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Customer</th>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Status</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Subtotal</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Tax</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Total</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Due</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((inv) => (
              <tr key={inv.id} className="hover:bg-slate-50/70">
                <td className="px-3 py-2 font-mono font-medium text-slate-900 whitespace-nowrap">{inv.invoice_number}</td>
                <td className="px-3 py-2 text-slate-700">{nameOf(inv.tenant_id)}</td>
                <td className="px-3 py-2"><StatusBadge status={inv.status} /></td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{formatMoney(inv.subtotal, inv.currency)}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{formatMoney(inv.tax_total, inv.currency)}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums font-medium">{formatMoney(inv.total_amount, inv.currency)}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums">{formatMoney(inv.amount_due, inv.currency)}</td>
                <td className="px-3 py-2 text-right space-x-1 whitespace-nowrap">
                  <Button size="sm" variant="secondary" onClick={() => handleDownloadInvoicePdf(inv)}>
                    <Download className="h-3 w-3 mr-1" /> PDF
                  </Button>
                  {inv.status === 'DRAFT' && (
                    <Button size="sm" onClick={() => finalizeMutation.mutate(inv.id)}>Finalize</Button>
                  )}
                  {inv.status !== 'PAID' && inv.status !== 'VOID' && (
                    <Button size="sm" variant="secondary" onClick={() => voidMutation.mutate(inv.id)}>Void</Button>
                  )}
                  {inv.status !== 'VOID' && inv.amount_due > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => creditMutation.mutate({ id: inv.id, amount: Math.min(100, inv.amount_due) })}>
                      Credit Note
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {creditNotes.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Issued Credit Notes ({creditNotes.length})</h3>
          <div className="space-y-1.5 text-xs">
            {creditNotes.map((cn) => (
              <div key={cn.id} className="flex items-center justify-between border border-slate-200 rounded px-3 py-2">
                <span className="font-mono font-medium">{cn.credit_note_number}</span>
                <span className="text-slate-600">{cn.reason}</span>
                <span className="font-mono tabular-nums font-semibold text-emerald-700">-{formatMoney(cn.amount, cn.currency)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function PaymentsSection({ companies }: { companies: CompanySummary[] }) {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const { data: payments = [], isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'payments-all'],
    queryFn: () => subscriptionV2Api.listAllPayments(),
  });
  const { data: refunds = [] } = useQuery({
    queryKey: ['subscriptions-v2', 'refunds-all'],
    queryFn: () => subscriptionV2Api.listRefunds(),
  });

  const [refundInputs, setRefundInputs] = useState<Record<string, string>>({});

  const refundMutation = useMutation({
    mutationFn: (payload: { tenant_id: string; payment_id: string; amount: number; reason: string }) =>
      subscriptionV2Api.executeRefund(payload),
    onSuccess: (rf) => {
      toast.success(`Refund ${rf.refund_ref} processed`);
      void queryClient.invalidateQueries({ queryKey: ['subscriptions-v2'] });
      void queryClient.invalidateQueries({ queryKey: ['platform', 'subscriptions'] });
    },
    onError: (err) => toast.error(getApiErrorMessage(err, 'Refund failed')),
  });

  const nameOf = (tid: string) => companies.find((c) => c.id === tid)?.name ?? tid;

  if (isLoading) return <div className="p-8 text-sm text-slate-500">Loading payment reconciliation ledger...</div>;

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Payments, Reconciliation & Refunds</h2>
        <p className="text-xs text-slate-500">
          Manual bank/wire records are strictly distinguished from cryptographically verified gateway payments. Partial and full refunds enforce remaining balance invariants.
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-x-auto">
        <table className="min-w-full text-xs">
          <thead className="bg-slate-50 border-b border-slate-200">
            <tr>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Ref</th>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Customer</th>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Source</th>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Gateway</th>
              <th className="px-3 py-2 text-left font-medium text-slate-600">Status</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Amount</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Refunded</th>
              <th className="px-3 py-2 text-right font-medium text-slate-600">Partial / Full Refund</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payments.map((p) => {
              const remaining = Math.max(0, Number((p.amount - p.refunded_amount).toFixed(2)));
              return (
                <tr key={p.id}>
                  <td className="px-3 py-2 font-mono font-medium text-slate-900">{p.payment_ref}</td>
                  <td className="px-3 py-2 text-slate-700">{nameOf(p.tenant_id)}</td>
                  <td className="px-3 py-2">
                    <span className={`inline-block rounded px-1.5 py-0.5 text-[10px] font-mono ${p.payment_source === 'GATEWAY_VERIFIED' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-700 border border-slate-200'}`}>
                      {p.payment_source}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono">{p.gateway}</td>
                  <td className="px-3 py-2"><StatusBadge status={p.status} /></td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums">{formatMoney(p.amount, p.currency)}</td>
                  <td className="px-3 py-2 text-right font-mono tabular-nums text-amber-700">{formatMoney(p.refunded_amount, p.currency)}</td>
                  <td className="px-3 py-2 text-right whitespace-nowrap">
                    {remaining > 0 && p.status !== 'FAILED' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          aria-label={`Refund amount for ${p.payment_ref}`}
                          type="number"
                          step="0.01"
                          placeholder={String(remaining)}
                          value={refundInputs[p.id] ?? ''}
                          onChange={(e) => setRefundInputs({ ...refundInputs, [p.id]: e.target.value })}
                          className="w-20 rounded border border-slate-300 px-2 py-1 text-xs font-mono"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            refundMutation.mutate({
                              tenant_id: p.tenant_id,
                              payment_id: p.id,
                              amount: Number(refundInputs[p.id] || remaining),
                              reason: 'Admin refund from payments ledger',
                            })
                          }
                        >
                          <RotateCcw className="h-3 w-3 mr-1" /> Refund
                        </Button>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {refunds.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">Refund Ledger ({refunds.length})</h3>
          <div className="space-y-1.5 text-xs">
            {refunds.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2">
                <span className="font-mono font-medium">{r.refund_ref}</span>
                <span className="text-slate-600">{nameOf(r.tenant_id)} · {r.reason}</span>
                <span className="font-mono tabular-nums font-semibold text-red-700">-{formatMoney(r.amount, r.currency)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
