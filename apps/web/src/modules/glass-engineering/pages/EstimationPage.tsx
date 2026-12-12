import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, ArrowRightCircle, CheckCircle, Layers, Sliders, ShieldCheck } from 'lucide-react';
import { crmApi, estimationApi, siteSurveyApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';

export const GLASS_SUBSTRATE_PRESETS = [
  { label: 'Clear 6mm', glassType: 'CLEAR', thicknessMm: '6', unitRatePerM2: '75', temperingRatePerM2: '35' },
  { label: 'Clear 8mm', glassType: 'CLEAR', thicknessMm: '8', unitRatePerM2: '95', temperingRatePerM2: '45' },
  { label: 'Clear 10mm (Standard)', glassType: 'CLEAR', thicknessMm: '10', unitRatePerM2: '130', temperingRatePerM2: '45' },
  { label: 'Clear 12mm', glassType: 'CLEAR', thicknessMm: '12', unitRatePerM2: '165', temperingRatePerM2: '65' },
  { label: 'Extra Clear (Low Iron) 10mm', glassType: 'EXTRA_CLEAR', thicknessMm: '10', unitRatePerM2: '185', temperingRatePerM2: '45' },
  { label: 'Tinted Grey 10mm', glassType: 'TINTED_GREY', thicknessMm: '10', unitRatePerM2: '155', temperingRatePerM2: '45' },
  { label: 'High Performance Low-E 6mm', glassType: 'LOW_E', thicknessMm: '6', unitRatePerM2: '140', temperingRatePerM2: '35' },
];

export const EDGE_FINISH_PRESETS = [
  { code: 'NONE', label: 'None / Raw Cut', ratePerLm: '0' },
  { code: 'ARRIS', label: 'Arrised / Seamed Edge (8 AED/LM)', ratePerLm: '8' },
  { code: 'FLAT_POLISH', label: 'Flat Ground & Polished (15 AED/LM)', ratePerLm: '15' },
  { code: 'BEVEL', label: 'Decorative Beveled Edge (28 AED/LM)', ratePerLm: '28' },
  { code: 'MITER', label: '45° Mitered Chamfer (32 AED/LM)', ratePerLm: '32' },
];

export function EstimationPage() {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [form, setForm] = useState({
    customerId: '',
    surveyId: '',
    currencyCode: 'AED',
    sheetWidthMm: '3210',
    sheetHeightMm: '2250',
    wastagePercent: '8',
    packingCost: '250',
    transportCost: '350',
    installationCost: '500',
    overheadCost: '200',
    marginPercent: '20',
    discountPercent: '0',
    taxCode: 'VAT_5',
    description: '10mm Tempered Clear Glass with Polished Edges',
    glassType: 'TEMPERED_CLEAR',
    thicknessMm: '10',
    widthMm: '1200',
    heightMm: '2400',
    quantity: '4',
    unitRatePerM2: '130',
    temperingRatePerM2: '45',
    laminationRatePerM2: '0',
    iguRatePerM2: '0',
    processingCost: '0',
    laborCost: '150',
    edgeFinish: 'FLAT_POLISH',
    edgeRatePerLm: '15',
    holesCount: '0',
    holeRate: '15',
    cutoutsCount: '0',
    cutoutRate: '45',
    minChargeableAreaM2: '0.25',
    applyHst: false,
    hstRatePerM2: '18',
  });

  const { data: customers = [] } = useQuery({ queryKey: ['crm-customers'], queryFn: () => crmApi.listCustomers() });
  const { data: surveys = [] } = useQuery({ queryKey: ['site-surveys'], queryFn: () => siteSurveyApi.list() });
  const { data: taxConfigs = [] } = useQuery({ queryKey: ['tax-configs'], queryFn: () => estimationApi.listTaxConfigs() });
  const { data: _rateCards } = useQuery({ queryKey: ['estimation-rate-cards'], queryFn: () => estimationApi.getRateCards() });
  const { data: estimations = [] } = useQuery({ queryKey: ['estimations'], queryFn: () => estimationApi.list() });
  const { data: detail } = useQuery({
    queryKey: ['estimation-detail', selectedId],
    queryFn: () => estimationApi.get(selectedId!),
    enabled: Boolean(selectedId),
  });

  // Real-time estimated calculations
  const rawAreaPerPiece = ((Number(form.widthMm) || 0) * (Number(form.heightMm) || 0)) / 1_000_000;
  const minArea = Number(form.minChargeableAreaM2) || 0;
  const chargeableAreaPerPiece = Math.max(rawAreaPerPiece, minArea);
  const qty = Math.max(1, Number(form.quantity) || 1);
  const liveTotalAreaM2 = chargeableAreaPerPiece * qty;
  const liveTotalPerimeterLm = (((Number(form.widthMm) || 0) + (Number(form.heightMm) || 0)) * 2 / 1000) * qty;
  const liveEdgeCost = liveTotalPerimeterLm * (Number(form.edgeRatePerLm) || 0);
  const liveHolesCost = (Number(form.holesCount) || 0) * (Number(form.holeRate) || 0);
  const liveCutoutsCost = (Number(form.cutoutsCount) || 0) * (Number(form.cutoutRate) || 0);
  const liveFabricationCost = liveHolesCost + liveCutoutsCost;
  const liveGlassCost = liveTotalAreaM2 * (Number(form.unitRatePerM2) || 0);
  const liveHstRate = form.applyHst ? (Number(form.hstRatePerM2) || 0) : 0;
  const liveTemperingCost = liveTotalAreaM2 * ((Number(form.temperingRatePerM2) || 0) + liveHstRate);
  const liveProcessingTotal = (Number(form.processingCost) || 0) + liveEdgeCost + liveFabricationCost;
  const liveSubtotal = liveGlassCost + liveTemperingCost + liveProcessingTotal + (Number(form.laborCost) || 0);

  const applySubstratePreset = (preset: typeof GLASS_SUBSTRATE_PRESETS[0]) => {
    setForm((prev) => ({
      ...prev,
      description: `${preset.label} Glass with Polished Edges`,
      glassType: preset.glassType,
      thicknessMm: preset.thicknessMm,
      unitRatePerM2: preset.unitRatePerM2,
      temperingRatePerM2: preset.temperingRatePerM2,
    }));
  };

  const applyEdgePreset = (code: string) => {
    const preset = EDGE_FINISH_PRESETS.find((p) => p.code === code);
    if (preset) {
      setForm((prev) => ({
        ...prev,
        edgeFinish: preset.code,
        edgeRatePerLm: preset.ratePerLm,
      }));
    }
  };

  const createMutation = useMutation({
    mutationFn: () =>
      estimationApi.create({
        customerId: form.customerId,
        surveyId: form.surveyId || null,
        currencyCode: form.currencyCode,
        sheetWidthMm: Number(form.sheetWidthMm) || 3210,
        sheetHeightMm: Number(form.sheetHeightMm) || 2250,
        wastagePercent: Number(form.wastagePercent) || 8,
        packingCost: Number(form.packingCost) || 0,
        transportCost: Number(form.transportCost) || 0,
        installationCost: Number(form.installationCost) || 0,
        overheadCost: Number(form.overheadCost) || 0,
        marginPercent: Number(form.marginPercent) || 20,
        discountPercent: Number(form.discountPercent) || 0,
        taxCode: form.taxCode,
        items: form.surveyId
          ? []
          : [
            {
              description: form.description,
              glassType: form.glassType,
              thicknessMm: Number(form.thicknessMm) || 10,
              widthMm: Number(form.widthMm) || 1000,
              heightMm: Number(form.heightMm) || 1000,
              quantity: Number(form.quantity) || 1,
              unitRatePerM2: Number(form.unitRatePerM2) || 0,
              temperingRatePerM2: Number(form.temperingRatePerM2) || 0,
              laminationRatePerM2: Number(form.laminationRatePerM2) || 0,
              iguRatePerM2: Number(form.iguRatePerM2) || 0,
              processingCost: Number(form.processingCost) || 0,
              laborCost: Number(form.laborCost) || 0,
              edgeFinish: form.edgeFinish,
              edgeRatePerLm: Number(form.edgeRatePerLm) || 0,
              holesCount: Number(form.holesCount) || 0,
              holeRate: Number(form.holeRate) || 0,
              cutoutsCount: Number(form.cutoutsCount) || 0,
              cutoutRate: Number(form.cutoutRate) || 0,
              minChargeableAreaM2: Number(form.minChargeableAreaM2) || 0,
              applyHst: form.applyHst,
              hstRatePerM2: Number(form.hstRatePerM2) || 0,
            },
          ],
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['estimations'] });
      setSelectedId(res.estimation?.id ?? res.id);
      toast.success('Estimation calculated and saved');
    },
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => estimationApi.approve(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['estimations'] });
      void queryClient.invalidateQueries({ queryKey: ['estimation-detail', selectedId] });
      toast.success('Estimation approved');
    },
  });

  const convertMutation = useMutation({
    mutationFn: (id: string) => estimationApi.convertToQuotation(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['estimations'] });
      void queryClient.invalidateQueries({ queryKey: ['sales-quotations'] });
      toast.success('Converted to Quotation');
    },
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold page-title">Estimation & Costing</h1>
        <p className="text-sm text-[var(--color-text-secondary)]">Industrial Glass Estimation: Substrate Rates, Linear Edging, CNC Holes/Cutouts, Tempering, HST, Minimum Chargeable Area & VAT.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2"><Calculator className="w-4 h-4 text-[var(--color-brand-primary)]" /> New Cost Estimation</h2>
          <div>
            <label className="label">Customer</label>
            <select className="input" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
              <option value="">-- Select Customer --</option>
              {customers.map((c: { id: string; name?: string }) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Import from Site Survey (Optional)</label>
            <select className="input" value={form.surveyId} onChange={(e) => setForm({ ...form, surveyId: e.target.value })}>
              <option value="">-- Manual Glass Specification --</option>
              {surveys.map((s: { id: string; surveyNo?: string; siteName?: string }) => <option key={s.id} value={s.id}>{s.surveyNo} — {s.siteName}</option>)}
            </select>
          </div>

          {!form.surveyId && (
            <>
              <div>
                <label className="label flex items-center gap-1"><Sliders className="w-3.5 h-3.5" /> Substrate Preset</label>
                <select
                  className="input text-xs"
                  onChange={(e) => {
                    const preset = GLASS_SUBSTRATE_PRESETS.find((p) => p.label === e.target.value);
                    if (preset) applySubstratePreset(preset);
                  }}
                  defaultValue={GLASS_SUBSTRATE_PRESETS[2].label}
                >
                  {GLASS_SUBSTRATE_PRESETS.map((p) => (
                    <option key={p.label} value={p.label}>{p.label} — {p.unitRatePerM2} AED/m²</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label">Glass Description</label>
                <input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div><label className="label">W (mm)</label><input type="number" className="input" value={form.widthMm} onChange={(e) => setForm({ ...form, widthMm: e.target.value })} /></div>
                <div><label className="label">H (mm)</label><input type="number" className="input" value={form.heightMm} onChange={(e) => setForm({ ...form, heightMm: e.target.value })} /></div>
                <div><label className="label">Qty</label><input type="number" className="input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div><label className="label">Glass Rate / m²</label><input type="number" className="input" value={form.unitRatePerM2} onChange={(e) => setForm({ ...form, unitRatePerM2: e.target.value })} /></div>
                <div><label className="label">Tempering / m²</label><input type="number" className="input" value={form.temperingRatePerM2} onChange={(e) => setForm({ ...form, temperingRatePerM2: e.target.value })} /></div>
              </div>

              {/* Edge Work & Finishing */}
              <div className="p-3 bg-[var(--color-bg-secondary)] rounded-lg space-y-2 border border-[var(--color-border-subtle)]">
                <div className="flex items-center justify-between">
                  <label className="label font-semibold text-xs flex items-center gap-1 mb-0"><Layers className="w-3.5 h-3.5" /> Edge Finishing</label>
                  <span className="text-[11px] text-[var(--color-brand-primary)] font-mono">{liveTotalPerimeterLm.toFixed(2)} LM total</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select className="input text-xs" value={form.edgeFinish} onChange={(e) => applyEdgePreset(e.target.value)}>
                    {EDGE_FINISH_PRESETS.map((ep) => (
                      <option key={ep.code} value={ep.code}>{ep.label}</option>
                    ))}
                  </select>
                  <input type="number" className="input text-xs" placeholder="Rate / LM" value={form.edgeRatePerLm} onChange={(e) => setForm({ ...form, edgeRatePerLm: e.target.value })} />
                </div>
              </div>

              {/* CNC Holes & Notches */}
              <div className="p-3 bg-[var(--color-bg-secondary)] rounded-lg space-y-2 border border-[var(--color-border-subtle)]">
                <div className="flex items-center justify-between">
                  <label className="label font-semibold text-xs flex items-center gap-1 mb-0"><Sliders className="w-3.5 h-3.5" /> Holes & Cutouts</label>
                  <span className="text-[11px] text-[var(--color-brand-primary)] font-mono">Cost: {liveFabricationCost.toLocaleString()} AED</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--color-text-muted)]">Holes Qty</label>
                    <input type="number" className="input text-xs" value={form.holesCount} onChange={(e) => setForm({ ...form, holesCount: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--color-text-muted)]">Rate / Hole</label>
                    <input type="number" className="input text-xs" value={form.holeRate} onChange={(e) => setForm({ ...form, holeRate: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--color-text-muted)]">Cutouts Qty</label>
                    <input type="number" className="input text-xs" value={form.cutoutsCount} onChange={(e) => setForm({ ...form, cutoutsCount: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--color-text-muted)]">Rate / Cutout</label>
                    <input type="number" className="input text-xs" value={form.cutoutRate} onChange={(e) => setForm({ ...form, cutoutRate: e.target.value })} />
                  </div>
                </div>
              </div>

              {/* Safety & Treatments */}
              <div className="flex items-center justify-between p-2 rounded bg-[var(--color-bg-secondary)] text-xs border border-[var(--color-border-subtle)]">
                <label className="flex items-center gap-2 cursor-pointer mb-0">
                  <input type="checkbox" checked={form.applyHst} onChange={(e) => setForm({ ...form, applyHst: e.target.checked })} />
                  <span className="flex items-center gap-1 font-medium"><ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Heat Soak Test (HST)</span>
                </label>
                <span className="text-[var(--color-text-muted)]">+18 AED/m²</span>
              </div>
            </>
          )}

          <div className="grid grid-cols-3 gap-2">
            <div><label className="label">Min Area (m²)</label><input type="number" step="0.05" className="input" value={form.minChargeableAreaM2} onChange={(e) => setForm({ ...form, minChargeableAreaM2: e.target.value })} /></div>
            <div><label className="label">Wastage %</label><input type="number" className="input" value={form.wastagePercent} onChange={(e) => setForm({ ...form, wastagePercent: e.target.value })} /></div>
            <div><label className="label">Margin %</label><input type="number" className="input" value={form.marginPercent} onChange={(e) => setForm({ ...form, marginPercent: e.target.value })} /></div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Tax Config</label>
              <select className="input" value={form.taxCode} onChange={(e) => setForm({ ...form, taxCode: e.target.value })}>
                {taxConfigs.map((t: { taxCode: string; taxName?: string }) => <option key={t.taxCode} value={t.taxCode}>{t.taxName}</option>)}
                {taxConfigs.length === 0 && <option value="VAT_5">Standard VAT (5%)</option>}
              </select>
            </div>
            <div><label className="label">Transport</label><input type="number" className="input" value={form.transportCost} onChange={(e) => setForm({ ...form, transportCost: e.target.value })} /></div>
          </div>

          {/* Live Quote Preview */}
          {!form.surveyId && (
            <div className="p-3 bg-blue-50/50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-900 rounded-lg text-xs space-y-1">
              <div className="flex justify-between text-[var(--color-text-secondary)]">
                <span>Chargeable Area:</span>
                <span className="font-mono font-semibold">{liveTotalAreaM2.toFixed(2)} m² {rawAreaPerPiece < minArea ? '(Min applied)' : ''}</span>
              </div>
              <div className="flex justify-between text-[var(--color-text-secondary)]">
                <span>Perimeter Edging ({form.edgeFinish}):</span>
                <span className="font-mono">{liveEdgeCost.toLocaleString()} AED ({liveTotalPerimeterLm.toFixed(1)} LM)</span>
              </div>
              <div className="flex justify-between text-[var(--color-text-secondary)]">
                <span>Fabrication (Holes/Cutouts):</span>
                <span className="font-mono">{liveFabricationCost.toLocaleString()} AED</span>
              </div>
              <div className="flex justify-between font-semibold border-t border-blue-200 dark:border-blue-900 pt-1 text-[var(--color-brand-primary)]">
                <span>Estimated Direct Subtotal:</span>
                <span className="font-mono">{liveSubtotal.toLocaleString()} AED</span>
              </div>
            </div>
          )}

          <button type="button" className="btn-primary w-full" disabled={!form.customerId || createMutation.isPending} onClick={() => createMutation.mutate()}>
            {createMutation.isPending ? 'Calculating...' : 'Calculate & Save Estimation'}
          </button>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="card">
            <h2 className="text-base font-semibold mb-3">Estimations ({estimations.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Est #</th><th>Area (m² / sq.ft)</th><th>Yield</th><th>Final Amount</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {estimations.map((e: { id: string; estimationNo?: string; totalAreaM2?: number; totalAreaSqft?: number; yieldPercent?: number; finalAmount?: number; currencyCode?: string; status?: string }) => (
                    <tr key={e.id} className="cursor-pointer" onClick={() => setSelectedId(e.id)}>
                      <td className="font-mono text-xs font-semibold">{e.estimationNo}</td>
                      <td className="text-xs">{Number(e.totalAreaM2).toFixed(2)} m² / {Number(e.totalAreaSqft).toFixed(1)} ft²</td>
                      <td>{Number(e.yieldPercent).toFixed(1)}%</td>
                      <td className="font-semibold">{Number(e.finalAmount).toLocaleString()} {e.currencyCode}</td>
                      <td><span className="badge-info">{e.status}</span></td>
                      <td className="flex gap-1.5" onClick={(ev) => ev.stopPropagation()}>
                        {e.status === 'DRAFT' && (
                          <button type="button" className="btn-success text-xs py-1 px-2" onClick={() => approveMutation.mutate(e.id)}>
                            <CheckCircle className="w-3 h-3" /> Approve
                          </button>
                        )}
                        <button type="button" className="btn-primary text-xs py-1 px-2" onClick={() => convertMutation.mutate(e.id)}>
                          <ArrowRightCircle className="w-3 h-3" /> Quote
                        </button>
                      </td>
                    </tr>
                  ))}
                  {estimations.length === 0 && <tr><td colSpan={6} className="text-center text-[var(--color-text-muted)] py-6">No estimations yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          {detail && detail.estimation && (
            <div className="card space-y-4">
              <div className="flex justify-between items-center border-b border-[var(--color-border-subtle)] pb-2">
                <div>
                  <h3 className="font-bold text-base">{detail.estimation.estimationNo} Detailed Cost Breakdown</h3>
                  <p className="text-xs text-[var(--color-text-muted)]">Margin: {detail.estimation.marginPercent}% | Wastage: {detail.estimation.wastagePercent}%</p>
                </div>
                <span className="text-xs text-[var(--color-text-muted)]">Est. Sheets ({detail.estimation.sheetWidthMm}×{detail.estimation.sheetHeightMm}mm): <strong>{detail.estimatedSheetsRequired}</strong></span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]">
                  <div className="text-[var(--color-text-muted)]">Material (w/ Waste)</div>
                  <div className="font-bold text-sm">{Number(detail.estimation.materialCost).toLocaleString()} {detail.estimation.currencyCode}</div>
                </div>
                <div className="p-3 rounded bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]">
                  <div className="text-[var(--color-text-muted)]">Tempering / HST</div>
                  <div className="font-bold text-sm">{(Number(detail.estimation.temperingCost)).toLocaleString()} {detail.estimation.currencyCode}</div>
                </div>
                <div className="p-3 rounded bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]">
                  <div className="text-[var(--color-text-muted)]">Processing (Edging & CNC)</div>
                  <div className="font-bold text-sm">{Number(detail.estimation.processingCost).toLocaleString()} {detail.estimation.currencyCode}</div>
                </div>
                <div className="p-3 rounded bg-[var(--color-bg-secondary)] border border-[var(--color-border-subtle)]">
                  <div className="text-[var(--color-text-muted)]">{detail.estimation.taxCode} ({detail.estimation.taxPercent}%)</div>
                  <div className="font-bold text-sm text-emerald-600">{Number(detail.estimation.taxAmount).toLocaleString()} {detail.estimation.currencyCode}</div>
                </div>
              </div>

              {detail.items && detail.items.length > 0 && (
                <div className="border-t border-[var(--color-border-subtle)] pt-3">
                  <h4 className="text-xs font-semibold mb-2">Line Items Breakdown</h4>
                  <div className="table-container text-xs">
                    <table className="table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>Description</th>
                          <th>Size (W×H mm)</th>
                          <th>Qty</th>
                          <th>Area (m²)</th>
                          <th>Proc. Cost</th>
                          <th>Total</th>
                        </tr>
                      </thead>
                      <tbody>
                        {detail.items.map((it: { id?: string; lineNo?: number; description?: string; widthMm?: number; heightMm?: number; quantity?: number; areaM2?: number; processingCost?: number; lineTotal?: number }) => (
                          <tr key={it.id || it.lineNo}>
                            <td>{it.lineNo}</td>
                            <td>{it.description}</td>
                            <td className="font-mono">{it.widthMm} × {it.heightMm} mm</td>
                            <td>{it.quantity}</td>
                            <td>{Number(it.areaM2).toFixed(2)}</td>
                            <td>{Number(it.processingCost).toLocaleString()}</td>
                            <td className="font-semibold">{Number(it.lineTotal).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
