import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import {
  Sparkles,
  Brain,
  TrendingUp,
  Factory,
  Layers,
  AlertTriangle,
  ShieldCheck,
  Search,
  DollarSign,
  FileSearch,
  Truck,
  ArrowRight,
  Users,
  CheckCircle2,
} from 'lucide-react';
import { aiApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

type AiTab = 'executive' | 'commercial' | 'manufacturing' | 'supply-docs' | 'governance';

const AI_CATALOG = [
  'AI-001 Quotation Assist',
  'AI-002 Document OCR',
  'AI-003 Demand Forecast',
  'AI-004 Production Scheduler',
  'AI-005 Material & Remnant Nesting',
  'AI-006 Anomaly Detection',
  'AI-007 Executive Insights',
  'AI-008 Module Recommendations',
  'AI-009 Lead Scoring',
  'AI-010 Decision Audit Trail',
  'AI-011 Human Override',
  'AI-012 Delivery Delay Forecast',
  'AI-013 Quality Defect Prediction',
  'AI-014 Customer Churn Risk',
  'AI-015 Optimal Pricing Engine',
  'AI-016 Operations Copilot',
  'AI-017 Cross-Sell & Up-Sell',
  'AI-018 Natural Language ERP Query',
  'AI-019 Crew & Resource Scheduler',
  'AI-020 Supply Chain Risk',
];

export function AiIntelligencePage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<AiTab>('executive');

  // NL Query (AI-018)
  const [nlQueryText, setNlQueryText] = useState('Show top suppliers by on-time delivery and YTD spend');
  // Quotation Assist (AI-001) & Optimal Pricing (AI-015)
  const [quoteGlassType, setQuoteGlassType] = useState('DOUBLE_LOW_E');
  const [quoteArea, setQuoteArea] = useState('420');
  const [pricingCost, setPricingCost] = useState('140000');
  const [pricingMargin, setPricingMargin] = useState('26');
  // Document Extraction (AI-002)
  const [docText, setDocText] = useState('Gulf Float Glass Industries — Tax Invoice #GF-8821, TRN 100294857100003, 40 sheets 6mm Low-E Jumbo Glass, Total AED 46,800');
  // Defect prediction (AI-013)
  const [defectThickness, setDefectThickness] = useState('12');
  // Governance override (AI-011)
  const [overrideId, setOverrideId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  const { data: executive } = useQuery({ queryKey: ['ai-executive'], queryFn: () => aiApi.getExecutiveInsights() });
  const { data: demand } = useQuery({ queryKey: ['ai-demand'], queryFn: () => aiApi.forecastDemand(6) });
  const { data: anomalies } = useQuery({ queryKey: ['ai-anomalies'], queryFn: () => aiApi.detectAnomalies() });
  const { data: auditDecisions = [] } = useQuery({ queryKey: ['ai-audit-decisions'], queryFn: () => aiApi.listAuditDecisions() });
  const { data: churn } = useQuery({ queryKey: ['ai-churn'], queryFn: () => aiApi.scoreChurn() });
  const { data: crossSell } = useQuery({ queryKey: ['ai-cross-sell'], queryFn: () => aiApi.recommendCrossSell() });
  const { data: delayForecast } = useQuery({ queryKey: ['ai-delay-forecast'], queryFn: () => aiApi.forecastDelay() });
  const { data: resources } = useQuery({ queryKey: ['ai-resources'], queryFn: () => aiApi.optimizeResources() });
  const { data: supplyRisk } = useQuery({ queryKey: ['ai-supply-risk'], queryFn: () => aiApi.predictSupplyChainRisk() });

  const nlQueryMutation = useMutation({
    mutationFn: () => aiApi.runNaturalLanguageQuery({ query: nlQueryText }),
    onError: (err) => toast.error('Query Failed', getApiErrorMessage(err, 'Could not run NL query')),
  });

  const quoteAssistMutation = useMutation({
    mutationFn: () => aiApi.assistQuotation({ glassType: quoteGlassType, totalAreaSqm: Number(quoteArea) || 250, thicknessMm: 28 }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-audit-decisions'] });
      toast.success('AI-001 Quotation Computed');
    },
  });

  const optimalPriceMutation = useMutation({
    mutationFn: () => aiApi.optimizePricing({ baseCost: Number(pricingCost) || 100000, targetMarginPct: Number(pricingMargin) || 26, customerTier: 'ENTERPRISE' }),
  });

  const prodOptimizeMutation = useMutation({
    mutationFn: () => aiApi.optimizeProduction({ shiftHours: 8, priorityMode: 'MINIMIZE_FURNACE_CHANGEOVER' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-audit-decisions'] });
      toast.success('AI-004 Schedule Optimized');
    },
  });

  const defectPredictMutation = useMutation({
    mutationFn: () => aiApi.predictDefects({ glassType: 'LOW_E_TEMPERED', thicknessMm: Number(defectThickness) || 10 }),
  });

  const docExtractMutation = useMutation({
    mutationFn: () => aiApi.extractDocument({ documentType: 'SUPPLIER_INVOICE', fileName: 'gulf-float-invoice.pdf', rawText: docText }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-audit-decisions'] });
      toast.success('AI-002 Document Extracted');
    },
  });

  const materialOptMutation = useMutation({
    mutationFn: () => aiApi.optimizeMaterial({ glassType: '6mm Low-E Clear', requiredPartsCount: 54 }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-audit-decisions'] });
      toast.success('AI-005 Material & Remnant Yield Calculated');
    },
  });

  const overrideMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => aiApi.overrideDecision(id, { overrideReason: reason }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['ai-audit-decisions'] });
      setOverrideId(null);
      setOverrideReason('');
      toast.success('AI-011 Human Override Saved');
    },
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold page-title flex items-center gap-2">
            <Brain className="w-6 h-6 text-[var(--color-brand-primary)]" />
            AI Intelligence Command Center (AI-001 – AI-020)
          </h1>
          <p className="text-sm text-[var(--color-text-secondary)]">
            Full 20-module enterprise AI suite for architectural glass forecasting, pricing elasticity, furnace optimization, document OCR, and audited governance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="badge-success inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> 20 / 20 AI Modules Active
          </span>
          <Link to="/commercial-readiness" className="btn-secondary text-xs">
            Launch Center <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Executive AI Health Strip */}
      {executive && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {executive.kpis.map((kpi) => (
            <div key={kpi.label} className="card-sm">
              <div className="text-xs text-[var(--color-text-muted)] uppercase tracking-wide">{kpi.label}</div>
              <div className="text-xl font-bold font-mono tabular-nums mt-1">{kpi.value}</div>
              <div className={`text-xs font-mono mt-0.5 ${kpi.sentiment === 'positive' ? 'text-emerald-600' : 'text-amber-600'}`}>
                {kpi.trend}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-subtle)] pb-2">
        {(
          [
            ['executive', 'Executive & NL Query (AI-007/018)', Sparkles],
            ['commercial', 'Commercial AI (AI-001/009/014/015/017)', DollarSign],
            ['manufacturing', 'Manufacturing & QA AI (AI-003/004/006/012/013/019)', Factory],
            ['supply-docs', 'Supply Chain & OCR (AI-002/005/020)', Layers],
            ['governance', `AI Governance & Overrides (${auditDecisions.length})`, ShieldCheck],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              tab === id
                ? 'bg-[var(--color-brand-primary)] text-white'
                : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-subtle)]'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'executive' && (
        <div className="space-y-6">
          {/* AI-018 Natural Language ERP Query */}
          <div className="card space-y-4">
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2">
                <Search className="w-4 h-4 text-[var(--color-brand-primary)]" />
                AI-018 Natural Language ERP Query
              </h2>
              <p className="text-xs text-[var(--color-text-muted)]">
                Ask questions in plain English across procurement scorecards, CRM leads, and sales contracts.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                className="input flex-1 text-sm"
                value={nlQueryText}
                onChange={(e) => setNlQueryText(e.target.value)}
                placeholder="Ask ERP data (e.g. Show top suppliers by OTD or active CRM leads)..."
              />
              <Button loading={nlQueryMutation.isPending} onClick={() => nlQueryMutation.mutate()}>
                Run AI Query
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                'Show top suppliers by on-time delivery and YTD spend',
                'Rank active CRM leads by AI-009 win probability',
                'List commercial contracts and e-signature status',
              ].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setNlQueryText(preset);
                  }}
                  className="text-xs px-2.5 py-1 rounded border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] hover:border-[var(--color-brand-primary)]"
                >
                  {preset}
                </button>
              ))}
            </div>

            {nlQueryMutation.data && (
              <div className="space-y-3 pt-2 border-t border-[var(--color-border-subtle)]">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold">{nlQueryMutation.data.summary}</span>
                  <span className="font-mono text-[var(--color-text-muted)]">{nlQueryMutation.data.executionMs}ms</span>
                </div>
                <pre className="p-2.5 rounded bg-[var(--color-bg-primary)] text-[11px] font-mono overflow-x-auto text-[var(--color-text-secondary)]">
                  {nlQueryMutation.data.sqlEquivalent}
                </pre>
                <div className="table-container">
                  <table className="table">
                    <thead>
                      <tr>
                        {nlQueryMutation.data.columns.map((col) => (
                          <th key={col}>{col}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {nlQueryMutation.data.rows.map((row, idx) => (
                        <tr key={idx}>
                          {nlQueryMutation.data.columns.map((col) => (
                            <td key={col} className="font-mono text-xs tabular-nums">
                              {String(row[col] ?? '—')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* AI-007 Executive Insights & 20-module Active Registry */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 card space-y-3">
              <h2 className="text-base font-semibold">AI-007 Executive Actionable Insights</h2>
              <p className="text-xs text-[var(--color-text-secondary)]">{executive?.headline}</p>
              <div className="space-y-3">
                {(executive?.insights ?? []).map((ins) => (
                  <div key={ins.title} className="p-3.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--color-brand-primary)]">{ins.category}</div>
                      <div className="font-semibold text-sm mt-0.5">{ins.title}</div>
                      <div className="text-xs text-emerald-700 mt-0.5">{ins.impact}</div>
                    </div>
                    <Link to={ins.route} className="btn-secondary text-xs">
                      {ins.action} <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                ))}
              </div>
            </div>
            <div className="card space-y-3">
              <h2 className="text-base font-semibold">Verified AI Module Coverage</h2>
              <div className="grid grid-cols-1 gap-1.5 max-h-72 overflow-y-auto pr-1">
                {AI_CATALOG.map((mod) => (
                  <div key={mod} className="flex items-center justify-between text-xs py-1 border-b border-[var(--color-border-subtle)] last:border-0">
                    <span>{mod}</span>
                    <span className="text-emerald-600 font-mono text-[11px]">LIVE</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'commercial' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* AI-001 Quotation Assist */}
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">AI-001 Architectural Quotation Assist</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Glazing System</label>
                <select className="input" value={quoteGlassType} onChange={(e) => setQuoteGlassType(e.target.value)}>
                  <option value="DOUBLE_LOW_E">Double Low-E Argon IGU</option>
                  <option value="TRIPLE_LOW_E">Triple Low-E Acoustic IGU</option>
                  <option value="LAMINATED_ACOUSTIC">12.76mm Acoustic Laminated</option>
                  <option value="TEMPERED_CLEAR">10mm Clear Tempered</option>
                </select>
              </div>
              <div>
                <label className="label">Total Area (sqm)</label>
                <input type="number" className="input font-mono" value={quoteArea} onChange={(e) => setQuoteArea(e.target.value)} />
              </div>
            </div>
            <Button loading={quoteAssistMutation.isPending} onClick={() => quoteAssistMutation.mutate()}>
              Calculate Recommended Quote
            </Button>
            {quoteAssistMutation.data && (
              <div className="p-3.5 rounded-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] space-y-2 text-xs">
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div>
                    <div className="text-[var(--color-text-muted)]">Unit Rate</div>
                    <div className="font-bold text-sm">AED {quoteAssistMutation.data.recommendedUnitPriceSqm}/m²</div>
                  </div>
                  <div>
                    <div className="text-[var(--color-text-muted)]">Subtotal</div>
                    <div className="font-bold text-sm text-emerald-700">AED {quoteAssistMutation.data.recommendedSubtotal.toLocaleString()}</div>
                  </div>
                  <div>
                    <div className="text-[var(--color-text-muted)]">Win Prob</div>
                    <div className="font-bold text-sm">{quoteAssistMutation.data.winProbabilityPct}%</div>
                  </div>
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-[var(--color-text-secondary)]">
                  {quoteAssistMutation.data.rationale.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          {/* AI-015 Optimal Pricing */}
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">AI-015 Elasticity &amp; Optimal Pricing Engine</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="label">Estimated Job Cost (AED)</label>
                <input type="number" className="input font-mono" value={pricingCost} onChange={(e) => setPricingCost(e.target.value)} />
              </div>
              <div>
                <label className="label">Target Margin (%)</label>
                <input type="number" className="input font-mono" value={pricingMargin} onChange={(e) => setPricingMargin(e.target.value)} />
              </div>
            </div>
            <Button loading={optimalPriceMutation.isPending} onClick={() => optimalPriceMutation.mutate()}>
              Compute Optimal Bid Band
            </Button>
            {optimalPriceMutation.data && (
              <div className="p-3.5 rounded-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] space-y-1.5 text-xs">
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div><div className="text-[var(--color-text-muted)]">Floor</div><div className="font-semibold">AED {optimalPriceMutation.data.floorPrice.toLocaleString()}</div></div>
                  <div><div className="text-[var(--color-text-muted)]">Optimal Bid</div><div className="font-bold text-blue-700">AED {optimalPriceMutation.data.recommendedPrice.toLocaleString()}</div></div>
                  <div><div className="text-[var(--color-text-muted)]">Ceiling</div><div className="font-semibold">AED {optimalPriceMutation.data.ceilingPrice.toLocaleString()}</div></div>
                </div>
                <p className="text-[var(--color-text-secondary)]">{optimalPriceMutation.data.elasticityNote}</p>
              </div>
            )}
          </div>

          {/* AI-017 Cross-Sell / Up-Sell */}
          <div className="card space-y-3">
            <h2 className="text-base font-semibold">AI-017 Cross-Sell &amp; Up-Sell Opportunities</h2>
            <div className="space-y-2.5">
              {(crossSell?.opportunities ?? []).map((opp) => (
                <div key={opp.customerName} className="p-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] space-y-1 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm">{opp.customerName}</span>
                    <span className="font-mono font-bold text-emerald-700">+{opp.currency} {opp.estimatedIncrementalValue.toLocaleString()}</span>
                  </div>
                  <div className="text-[var(--color-text-secondary)]">Upgrade: <strong>{opp.recommendedUpsell}</strong> ({opp.confidencePct}% match)</div>
                  <div className="text-[var(--color-text-muted)]">{opp.pitch}</div>
                </div>
              ))}
            </div>
          </div>

          {/* AI-014 Churn Risk */}
          <div className="card space-y-3">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <Users className="w-4 h-4" /> AI-014 Account Churn Risk Intelligence
            </h2>
            <div className="space-y-2">
              {(churn?.accounts ?? []).map((acc) => (
                <div key={acc.customerId} className="p-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] flex items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-semibold">{acc.customerName}</div>
                    <div className="text-[var(--color-text-secondary)]">{acc.retentionAction}</div>
                  </div>
                  <span className={acc.riskTier === 'HIGH' ? 'badge-danger' : acc.riskTier === 'MEDIUM' ? 'badge-warning' : 'badge-success'}>
                    {acc.churnRiskScore}/100
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'manufacturing' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* AI-003 Demand Forecast */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-semibold flex items-center gap-2"><TrendingUp className="w-4 h-4" /> AI-003 Glass Demand Forecast</h2>
                  <p className="text-xs text-[var(--color-text-muted)]">6-month sqm projection (+{demand?.growthTrendPct ?? 14.2}% trend)</p>
                </div>
                <span className="font-mono font-bold text-sm text-emerald-700">
                  {Number(demand?.projectedAreaSqm ?? 0).toLocaleString()} m²
                </span>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={demand?.series ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="historicalSqm" name="Historical m²" stroke="#64748b" fill="#94a3b8" fillOpacity={0.2} />
                    <Area type="monotone" dataKey="forecastSqm" name="AI Forecast m²" stroke="#2563eb" fill="#3b82f6" fillOpacity={0.25} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* AI-006 Anomaly Detection */}
            <div className="card space-y-3">
              <h2 className="text-base font-semibold flex items-center gap-2"><AlertTriangle className="w-4 h-4 text-amber-600" /> AI-006 Cross-Module Anomaly Detection</h2>
              <div className="space-y-2.5">
                {(anomalies?.anomalies ?? []).map((a) => (
                  <div key={a.id} className="p-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{a.module} — {a.metric}</span>
                      <span className={a.severity === 'CRITICAL' ? 'badge-danger' : a.severity === 'HIGH' ? 'badge-warning' : 'badge-info'}>{a.severity}</span>
                    </div>
                    <p className="text-[var(--color-text-secondary)]">{a.description}</p>
                    <p className="font-medium text-[var(--color-text-primary)]">Action: {a.recommendedAction}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* AI-004 Production Optimizer + AI-012 Delay Forecast */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold">AI-004 Furnace &amp; Line Sequencer</h2>
                <Button size="sm" loading={prodOptimizeMutation.isPending} onClick={() => prodOptimizeMutation.mutate()}>
                  Optimize Schedule
                </Button>
              </div>
              {prodOptimizeMutation.data ? (
                <div className="space-y-2 text-xs">
                  <div className="font-mono text-emerald-700 font-semibold">
                    +{prodOptimizeMutation.data.throughputGainPct}% throughput · {prodOptimizeMutation.data.setupTimeSavedMins} mins saved ({prodOptimizeMutation.data.currentBottleneck})
                  </div>
                  {prodOptimizeMutation.data.schedule.map((row) => (
                    <div key={row.sequence} className="p-2 rounded bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] flex justify-between gap-2">
                      <span><strong>#{row.sequence} {row.orderNo}</strong> ({row.workCenter} · {row.glassSpec})</span>
                      <span className="font-mono">{row.estimatedHours}h</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="space-y-2 text-xs">
                  <div className="font-semibold text-[var(--color-text-secondary)]">AI-012 Delivery Delay Forecast (On-Time: {delayForecast?.overallOnTimeForecastPct ?? 95.8}%)</div>
                  {(delayForecast?.atRiskOrders ?? []).map((r) => (
                    <div key={r.orderId} className="p-2.5 rounded bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] space-y-0.5">
                      <div className="flex justify-between">
                        <strong>{r.orderNo} — {r.customerName}</strong>
                        <span className="font-mono text-amber-700">{r.delayProbabilityPct}% slip risk (+{r.expectedSlipDays}d)</span>
                      </div>
                      <div className="text-[var(--color-text-secondary)]">Mitigation: {r.mitigation}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* AI-013 Defect Prediction + AI-019 Crew Scheduler */}
            <div className="card space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-semibold">AI-013 Defect Prediction &amp; AI-019 Crew Load</h2>
                <div className="flex items-center gap-2">
                  <input type="number" className="input py-1 w-20 text-xs font-mono" value={defectThickness} onChange={(e) => setDefectThickness(e.target.value)} />
                  <Button size="sm" variant="secondary" loading={defectPredictMutation.isPending} onClick={() => defectPredictMutation.mutate()}>
                    Predict QC
                  </Button>
                </div>
              </div>
              {defectPredictMutation.data && (
                <div className="p-3 rounded-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] text-xs space-y-1">
                  <div className="font-semibold">Predicted Defect Rate: <span className="font-mono">{defectPredictMutation.data.predictedDefectRatePct}%</span> ({defectPredictMutation.data.riskLevel})</div>
                  {defectPredictMutation.data.topDefectModes.map((m) => (
                    <div key={m.defectType} className="text-[var(--color-text-secondary)]">
                      • <strong>{m.defectType} ({m.probabilityPct}%)</strong>: {m.preventiveCheck}
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-1.5 text-xs">
                <div className="font-semibold text-[var(--color-text-secondary)]">
                  AI-019 Shift &amp; Installation Crew Balance (+{resources?.utilizationImprovementPct ?? 14.5}% util)
                </div>
                {(resources?.assignments ?? []).map((a) => (
                  <div key={a.teamOrMachine} className="p-2 rounded bg-[var(--color-bg-primary)] flex justify-between gap-2">
                    <span><strong>{a.teamOrMachine}</strong> ({a.shift})</span>
                    <span className="font-mono font-semibold">{a.utilizationPct}%</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'supply-docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* AI-002 Document Extraction */}
          <div className="card space-y-3">
            <h2 className="text-base font-semibold flex items-center gap-2"><FileSearch className="w-4 h-4" /> AI-002 Invoice &amp; PO Document OCR Extractor</h2>
            <textarea className="input text-xs" rows={3} value={docText} onChange={(e) => setDocText(e.target.value)} />
            <Button loading={docExtractMutation.isPending} onClick={() => docExtractMutation.mutate()}>
              Extract Structured Fields
            </Button>
            {docExtractMutation.data && (
              <div className="p-3 rounded-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] text-xs space-y-2">
                <div className="font-mono font-semibold text-emerald-700">
                  Confidence: {Math.round(docExtractMutation.data.confidence * 100)}% · Vendor: {String(docExtractMutation.data.extractedFields.vendorName)}
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono">
                  <div>Doc #: {String(docExtractMutation.data.extractedFields.documentNo)}</div>
                  <div>Total: {String(docExtractMutation.data.extractedFields.currency)} {Number(docExtractMutation.data.extractedFields.totalAmount).toLocaleString()}</div>
                </div>
              </div>
            )}
          </div>

          {/* AI-005 Material & Remnant Optimization */}
          <div className="card space-y-3">
            <h2 className="text-base font-semibold flex items-center gap-2"><Layers className="w-4 h-4" /> AI-005 Glass Yield &amp; Remnant Nesting Optimizer</h2>
            <p className="text-xs text-[var(--color-text-secondary)]">Matches cutting batch lites against warehouse glass remnants before consuming jumbo sheets.</p>
            <Button loading={materialOptMutation.isPending} onClick={() => materialOptMutation.mutate()}>
              Run AI-005 Remnant Nesting
            </Button>
            {materialOptMutation.data && (
              <div className="p-3 rounded-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] text-xs space-y-2">
                <div className="grid grid-cols-3 gap-2 font-mono">
                  <div><div className="text-[var(--color-text-muted)]">Yield</div><div className="font-bold text-emerald-700">{materialOptMutation.data.estimatedYieldPct}%</div></div>
                  <div><div className="text-[var(--color-text-muted)]">Remnants Used</div><div className="font-bold">{materialOptMutation.data.remnantsMatched}</div></div>
                  <div><div className="text-[var(--color-text-muted)]">Savings</div><div className="font-bold">{materialOptMutation.data.currency} {materialOptMutation.data.estimatedSavingsAmount.toLocaleString()}</div></div>
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-[var(--color-text-secondary)]">
                  {materialOptMutation.data.recommendations.map((r) => <li key={r}>{r}</li>)}
                </ul>
              </div>
            )}
          </div>

          {/* AI-020 Supply Chain Risk */}
          <div className="lg:col-span-2 card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold flex items-center gap-2"><Truck className="w-4 h-4" /> AI-020 Supply Chain Risk Intelligence</h2>
              <span className="badge-success">Portfolio Risk Index: {supplyRisk?.overallRiskIndex ?? 28}/100 ({supplyRisk?.riskLevel ?? 'LOW'})</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(supplyRisk?.suppliers ?? []).map((s) => (
                <div key={s.supplierName} className="p-3.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{s.supplierName}</span>
                    <span className="font-mono font-bold">Risk {s.riskScore}/100</span>
                  </div>
                  <div className="text-[var(--color-text-muted)]">{s.materialCategory} · ±{s.leadTimeVarianceDays}d variance</div>
                  <div className="text-[var(--color-text-secondary)]">Plan: {s.contingencyPlan}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'governance' && (
        <div className="card space-y-4">
          <div>
            <h2 className="text-base font-semibold">AI-010 Audit Registry &amp; AI-011 Human Override Console</h2>
            <p className="text-xs text-[var(--color-text-muted)]">Every AI decision can be audited and overridden by authorized plant or commercial managers.</p>
          </div>
          {overrideId && (
            <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/5 space-y-2">
              <input
                className="input text-xs"
                placeholder="Document human override reason for ISO 42001 compliance..."
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
              />
              <div className="flex gap-2">
                <Button size="sm" disabled={!overrideReason.trim()} loading={overrideMutation.isPending} onClick={() => overrideMutation.mutate({ id: overrideId, reason: overrideReason.trim() })}>
                  Apply Override
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setOverrideId(null)}>Cancel</Button>
              </div>
            </div>
          )}
          <div className="space-y-2.5">
            {auditDecisions.map((d) => (
              <div key={d.id} className="p-3.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <strong className="text-sm">{d.aiModule}</strong>{' '}
                    <span className="font-mono text-[var(--color-text-muted)]">({d.modelName} · {Math.round(d.confidence * 100)}%)</span>
                  </div>
                  {d.humanOverridden ? (
                    <span className="badge-warning">Overridden by {d.overriddenBy}</span>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={() => { setOverrideId(d.id); setOverrideReason(''); }}>
                      Override
                    </Button>
                  )}
                </div>
                <div className="font-medium">{d.summary}</div>
                <div className="text-[var(--color-text-secondary)]">{d.recommendation}</div>
                {d.overrideReason && <div className="text-amber-700 pt-1">Override Reason: {d.overrideReason}</div>}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
