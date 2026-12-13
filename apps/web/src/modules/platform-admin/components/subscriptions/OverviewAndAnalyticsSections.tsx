import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { Download, FileSpreadsheet, FileText, RefreshCw } from 'lucide-react';
import { subscriptionV2Api } from './api';
import { formatMoney } from './calculations';
import { SUBSCRIPTION_REPORT_CATALOG, type SubscriptionWorkspaceSection } from './types';
import { Button } from '../../../../shared/components/ui/Button';
import { useAppToast } from '../../../../App';
import {
  generateTemplatedDownload,
  parseCsvToStructuredData,
  TemplateUnavailableError,
  type ExportFormat,
} from '../../../../shared/templates';

export function OverviewSection({
  onNavigate,
}: {
  onNavigate: (section: SubscriptionWorkspaceSection) => void;
}) {
  const [currency, setCurrency] = useState<string>('');
  const [planCode, setPlanCode] = useState<string>('');
  const [status, setStatus] = useState<string>('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['subscriptions-v2', 'overview', currency, planCode, status],
    queryFn: () =>
      subscriptionV2Api.getOverview({
        currency: currency || undefined,
        planCode: planCode || undefined,
        status: status || undefined,
      }),
  });

  if (isLoading) {
    return <div className="p-8 text-sm text-slate-500">Loading commercial overview metrics...</div>;
  }
  if (isError || !data) {
    return (
      <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 flex items-center justify-between">
        <span>Unable to load subscription overview metrics.</span>
        <Button size="sm" variant="secondary" onClick={() => void refetch()}>Retry</Button>
      </div>
    );
  }

  const planChartData = Object.entries(data.plan_distribution).map(([plan, count]) => ({
    plan,
    subscribers: count,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Commercial Subscription Overview</h2>
          <p className="text-xs text-slate-500">
            Live database-backed recurring revenue, lifecycle health, and receivables strictly separated by currency.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter overview currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
          >
            <option value="">All Currencies</option>
            <option value="AED">AED</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="SAR">SAR</option>
            <option value="INR">INR</option>
          </select>
          <select
            aria-label="Filter overview plan"
            value={planCode}
            onChange={(e) => setPlanCode(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
          >
            <option value="">All Plans</option>
            <option value="STARTER">STARTER</option>
            <option value="STANDARD">STANDARD</option>
            <option value="ENTERPRISE">ENTERPRISE</option>
          </select>
          <select
            aria-label="Filter overview status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
          >
            <option value="">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="TRIAL">Trial</option>
            <option value="PAST_DUE">Past Due</option>
            <option value="SUSPENDED">Suspended</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="EXPIRED">Expired</option>
          </select>
          <Button size="sm" variant="secondary" onClick={() => void refetch()} className="whitespace-nowrap shrink-0">
            <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
          </Button>
        </div>
      </div>

      {/* Currency-Separated Revenue KPIs */}
      {data.metrics_by_currency.map((m) => (
        <div key={m.currency} className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Revenue Ledger — {m.currency}
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              ARPU: {formatMoney(m.arpu, m.currency)}
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <KpiTile label="MRR" value={formatMoney(m.mrr, m.currency)} onClick={() => onNavigate('analytics')} />
            <KpiTile label="ARR" value={formatMoney(m.arr, m.currency)} onClick={() => onNavigate('analytics')} />
            <KpiTile label="Collected" value={formatMoney(m.collected_revenue, m.currency)} tone="emerald" onClick={() => onNavigate('payments')} />
            <KpiTile label="Outstanding AR" value={formatMoney(m.outstanding_receivables, m.currency)} onClick={() => onNavigate('invoices')} />
            <KpiTile label="Overdue AR" value={formatMoney(m.overdue_receivables, m.currency)} tone={m.overdue_receivables > 0 ? 'red' : 'slate'} onClick={() => onNavigate('dunning')} />
            <KpiTile label="Refunded" value={formatMoney(m.refunded_amount, m.currency)} onClick={() => onNavigate('payments')} />
          </div>
        </div>
      ))}

      {/* Lifecycle & Operations KPI Strip (13 additional counters = 19 total KPIs) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <KpiTile label="Active Subscriptions" value={String(data.active_subscriptions)} tone="emerald" onClick={() => onNavigate('subscriptions')} />
        <KpiTile label="Active Trials" value={String(data.active_trials)} onClick={() => onNavigate('trials')} />
        <KpiTile label="Past Due" value={String(data.past_due_subscriptions)} tone={data.past_due_subscriptions > 0 ? 'amber' : 'slate'} onClick={() => onNavigate('dunning')} />
        <KpiTile label="Suspended" value={String(data.suspended_subscriptions)} tone={data.suspended_subscriptions > 0 ? 'red' : 'slate'} onClick={() => onNavigate('subscriptions')} />
        <KpiTile label="Cancelled / Expired" value={`${data.cancelled_subscriptions} / ${data.expired_subscriptions}`} onClick={() => onNavigate('subscriptions')} />
        <KpiTile label="Renewals (7d / 30d)" value={`${data.upcoming_renewals_7d} / ${data.upcoming_renewals_30d}`} onClick={() => onNavigate('subscriptions')} />
        <KpiTile label="Open / Overdue Invoices" value={`${data.open_invoices_count} / ${data.overdue_invoices_count}`} onClick={() => onNavigate('invoices')} />
        <KpiTile label="Failed Payments" value={String(data.failed_payments_count)} tone={data.failed_payments_count > 0 ? 'red' : 'slate'} onClick={() => onNavigate('dunning')} />
        <KpiTile label="Trial Conversion" value={`${data.trial_conversion_rate_pct}%`} onClick={() => onNavigate('trials')} />
        <KpiTile label="Churn Rate" value={`${data.churn_rate_pct}%`} onClick={() => onNavigate('analytics')} />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">MRR & Collection Trend</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.monthly_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Area type="monotone" dataKey="mrr" name="MRR" stroke="#0f172a" fill="#e2e8f0" />
                <Area type="monotone" dataKey="collected" name="Collected" stroke="#059669" fill="#d1fae5" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Plan Distribution</h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={planChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="plan" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="subscribers" name="Subscribers" fill="#1e293b" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AnalyticsSection() {
  const { data, isLoading } = useQuery({
    queryKey: ['subscriptions-v2', 'analytics-full'],
    queryFn: () => subscriptionV2Api.getOverview(),
  });

  if (isLoading || !data) {
    return <div className="p-8 text-sm text-slate-500">Computing subscription revenue analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-slate-900">Subscription Revenue Analytics</h2>
        <p className="text-xs text-slate-500">
          MRR waterfall (New, Expansion, Contraction, Churned), ARR, ARPU, trial conversion, and cohort retention separated by currency.
        </p>
      </div>

      {data.metrics_by_currency.map((m) => {
        const waterfall = [
          { name: 'New MRR', value: m.new_mrr },
          { name: 'Expansion', value: m.expansion_mrr },
          { name: 'Contraction', value: -m.contraction_mrr },
          { name: 'Churned', value: -m.churned_mrr },
          { name: 'Net MRR', value: m.mrr },
        ];
        return (
          <div key={m.currency} className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">{m.currency} Recurring Revenue Waterfall</h3>
              <div className="text-xs font-mono tabular-nums text-slate-600">
                MRR {formatMoney(m.mrr, m.currency)} · ARR {formatMoney(m.arr, m.currency)} · ARPU {formatMoney(m.arpu, m.currency)}
              </div>
            </div>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={waterfall}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="value" name={m.currency} fill="#0f172a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        );
      })}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Trial-to-Paid Conversion</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">{data.trial_conversion_rate_pct}%</div>
          <div className="mt-1 text-xs text-slate-500">Derived strictly from trial lifecycle transition history.</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Gross Logo Churn Rate</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">{data.churn_rate_pct}%</div>
          <div className="mt-1 text-xs text-slate-500">Cancelled + Expired over total subscription base.</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Upcoming Renewal Pipeline (30d)</div>
          <div className="mt-1 text-2xl font-semibold font-mono tabular-nums text-slate-900">{data.upcoming_renewals_30d}</div>
          <div className="mt-1 text-xs text-slate-500">{data.upcoming_renewals_7d} due within 7 days.</div>
        </div>
      </div>
    </div>
  );
}

export function ReportsExportsSection() {
  const toast = useAppToast();
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [previewCsv, setPreviewCsv] = useState<string>('');
  const [loadingPreview, setLoadingPreview] = useState(false);

  const filtered = SUBSCRIPTION_REPORT_CATALOG.filter(
    (r) => categoryFilter === 'ALL' || r.category === categoryFilter
  );

  async function handlePreview(code: string) {
    setPreviewCode(code);
    setLoadingPreview(true);
    try {
      const csv = await subscriptionV2Api.previewReportCsv(code);
      setPreviewCsv(typeof csv === 'string' ? csv : JSON.stringify(csv));
    } catch {
      toast.error('Failed to load report preview');
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleExport(code: string, format: 'csv' | 'pdf' | 'xlsx') {
    try {
      const rawCsv = await subscriptionV2Api.previewReportCsv(code);
      const csvText = typeof rawCsv === 'string' ? rawCsv : String(rawCsv);
      const { columns, rows } = parseCsvToStructuredData(csvText);
      const reportMeta = SUBSCRIPTION_REPORT_CATALOG.find((r) => r.code === code);
      const targetFormat = format.toUpperCase() as ExportFormat;
      const { template, filename } = generateTemplatedDownload({
        category: 'SUBSCRIPTION_REPORT',
        format: targetFormat,
        payload: {
          filenameBase: `yasrah-${code.toLowerCase()}`,
          title: reportMeta?.title ?? code,
          subtitle: reportMeta?.description ?? 'Commercial Subscription Ledger Report',
          documentNumber: code,
          metadata: [
            { label: 'Report Code', value: code },
            { label: 'Category', value: reportMeta?.category ?? 'Subscriptions' },
            { label: 'Records', value: String(rows.length) },
          ],
          columns,
          rows,
        },
      });
      toast.success(`Exported ${filename}`, `Applied ${template.origin.toLowerCase()} template "${template.name}".`);
    } catch (err) {
      if (err instanceof TemplateUnavailableError) {
        toast.error('Template Unavailable', err.reason);
      } else {
        toast.error(`Failed to export ${code}`);
      }
    }
  }

  const previewRows = previewCsv
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(','));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Commercial Reports & Exports (17 Reports)</h2>
          <p className="text-xs text-slate-500">
            Auditable CSV and PDF reports generated directly from live subscription, invoice, payment, tax, and usage ledgers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(['ALL', 'Subscriptions', 'Revenue', 'Billing & AR', 'Risk & Compliance'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 border ${
                categoryFilter === cat
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
        {filtered.map((rep) => (
          <div key={rep.code} className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium text-slate-500 uppercase tracking-wide">{rep.category}</span>
                <span className="text-[11px] font-mono text-slate-400">{rep.code}</span>
              </div>
              <h3 className="mt-1 text-sm font-semibold text-slate-900">{rep.title}</h3>
              <p className="mt-1 text-xs text-slate-500">{rep.description}</p>
            </div>
            <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
              <Button size="sm" variant="secondary" onClick={() => void handlePreview(rep.code)} className="whitespace-nowrap shrink-0">
                Preview
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleExport(rep.code, 'csv')} className="whitespace-nowrap shrink-0">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1" /> CSV
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleExport(rep.code, 'xlsx')} className="whitespace-nowrap shrink-0">
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1" /> XLSX
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleExport(rep.code, 'pdf')} className="whitespace-nowrap shrink-0">
                <FileText className="h-3.5 w-3.5 mr-1" /> PDF
              </Button>
            </div>
          </div>
        ))}
      </div>

      {previewCode && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Report Preview: {previewCode}</h3>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => void handleExport(previewCode, 'csv')}>
                <Download className="h-3.5 w-3.5 mr-1" /> Download CSV
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleExport(previewCode, 'xlsx')}>
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1" /> XLSX
              </Button>
              <Button size="sm" variant="secondary" onClick={() => void handleExport(previewCode, 'pdf')}>
                <FileText className="h-3.5 w-3.5 mr-1" /> PDF
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setPreviewCode(null)}>Close</Button>
            </div>
          </div>
          {loadingPreview ? (
            <div className="text-xs text-slate-500 py-4">Loading report rows...</div>
          ) : previewRows.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">No rows returned for this report.</div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="min-w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200">
                  <tr>
                    {previewRows[0].map((col, idx) => (
                      <th key={idx} className="px-3 py-2 text-left font-medium text-slate-600 whitespace-nowrap">{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {previewRows.slice(1, 25).map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-slate-50">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-1.5 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function KpiTile({
  label,
  value,
  tone = 'slate',
  onClick,
}: {
  label: string;
  value: string;
  tone?: 'slate' | 'emerald' | 'amber' | 'red';
  onClick?: () => void;
}) {
  const toneClass =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'amber'
      ? 'text-amber-700'
      : tone === 'red'
      ? 'text-red-700'
      : 'text-slate-900';

  return (
    <button
      type="button"
      onClick={onClick}
      className="text-left rounded-lg border border-slate-200 bg-white p-3 hover:border-slate-300 hover:bg-slate-50/70 transition-colors"
    >
      <div className="text-[11px] font-medium text-slate-500 truncate">{label}</div>
      <div className={`mt-1 text-base font-semibold font-mono tabular-nums truncate ${toneClass}`}>{value}</div>
    </button>
  );
}
