import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, ArrowRightCircle, CheckCircle } from 'lucide-react';
import { crmApi, estimationApi, siteSurveyApi } from '../../../shared/api/endpoints';
import { useAppToast } from '../../../App';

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
    description: '10mm Tempered Clear Glass',
    glassType: 'TEMPERED_CLEAR',
    thicknessMm: '10',
    widthMm: '1200',
    heightMm: '2400',
    quantity: '4',
    unitRatePerM2: '180',
    temperingRatePerM2: '45',
    laminationRatePerM2: '0',
    iguRatePerM2: '0',
    processingCost: '150',
    laborCost: '200',
  });

  const { data: customers = [] } = useQuery({ queryKey: ['crm-customers'], queryFn: () => crmApi.listCustomers() });
  const { data: surveys = [] } = useQuery({ queryKey: ['site-surveys'], queryFn: () => siteSurveyApi.list() });
  const { data: taxConfigs = [] } = useQuery({ queryKey: ['tax-configs'], queryFn: () => estimationApi.listTaxConfigs() });
  const { data: estimations = [] } = useQuery({ queryKey: ['estimations'], queryFn: () => estimationApi.list() });
  const { data: detail } = useQuery({
    queryKey: ['estimation-detail', selectedId],
    queryFn: () => estimationApi.get(selectedId!),
    enabled: Boolean(selectedId),
  });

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
            },
          ],
      }),
    onSuccess: (res) => {
      void queryClient.invalidateQueries({ queryKey: ['estimations'] });
      setSelectedId(res.estimation.id);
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
        <p className="text-sm text-[var(--color-text-secondary)]">Configurable glass area (m² / sq.ft), sheet yield & wastage, processing/tempering/lamination/IGU costs, margin, and VAT (5%) calculation.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card space-y-3">
          <h2 className="text-base font-semibold flex items-center gap-2"><Calculator className="w-4 h-4" /> New Cost Estimation</h2>
          <div>
            <label className="label">Customer</label>
            <select className="input" value={form.customerId} onChange={(e) => setForm({ ...form, customerId: e.target.value })}>
              <option value="">-- Select Customer --</option>
              {customers.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Import from Site Survey (Optional)</label>
            <select className="input" value={form.surveyId} onChange={(e) => setForm({ ...form, surveyId: e.target.value })}>
              <option value="">-- Manual Line Item --</option>
              {surveys.map((s: any) => <option key={s.id} value={s.id}>{s.surveyNo} — {s.siteName}</option>)}
            </select>
          </div>
          {!form.surveyId && (
            <>
              <div><label className="label">Glass Item</label><input className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div className="grid grid-cols-3 gap-2">
                <div><label className="label">W (mm)</label><input type="number" className="input" value={form.widthMm} onChange={(e) => setForm({ ...form, widthMm: e.target.value })} /></div>
                <div><label className="label">H (mm)</label><input type="number" className="input" value={form.heightMm} onChange={(e) => setForm({ ...form, heightMm: e.target.value })} /></div>
                <div><label className="label">Qty</label><input type="number" className="input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div><label className="label">Glass Rate / m²</label><input type="number" className="input" value={form.unitRatePerM2} onChange={(e) => setForm({ ...form, unitRatePerM2: e.target.value })} /></div>
                <div><label className="label">Tempering / m²</label><input type="number" className="input" value={form.temperingRatePerM2} onChange={(e) => setForm({ ...form, temperingRatePerM2: e.target.value })} /></div>
              </div>
            </>
          )}
          <div className="grid grid-cols-3 gap-2">
            <div><label className="label">Wastage %</label><input type="number" className="input" value={form.wastagePercent} onChange={(e) => setForm({ ...form, wastagePercent: e.target.value })} /></div>
            <div><label className="label">Margin %</label><input type="number" className="input" value={form.marginPercent} onChange={(e) => setForm({ ...form, marginPercent: e.target.value })} /></div>
            <div>
              <label className="label">Tax Config</label>
              <select className="input" value={form.taxCode} onChange={(e) => setForm({ ...form, taxCode: e.target.value })}>
                {taxConfigs.map((t: any) => <option key={t.taxCode} value={t.taxCode}>{t.taxName}</option>)}
                {taxConfigs.length === 0 && <option value="VAT_5">Standard VAT (5%)</option>}
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Transport</label><input type="number" className="input" value={form.transportCost} onChange={(e) => setForm({ ...form, transportCost: e.target.value })} /></div>
            <div><label className="label">Installation</label><input type="number" className="input" value={form.installationCost} onChange={(e) => setForm({ ...form, installationCost: e.target.value })} /></div>
          </div>
          <button type="button" className="btn-primary w-full" disabled={!form.customerId || createMutation.isPending} onClick={() => createMutation.mutate()}>
            Calculate Estimation
          </button>
        </div>

        <div className="lg:col-span-2 space-y-6">
          <div className="card">
            <h2 className="text-base font-semibold mb-3">Estimations ({estimations.length})</h2>
            <div className="table-container">
              <table className="table">
                <thead><tr><th>Est #</th><th>Area (m² / sq.ft)</th><th>Yield</th><th>Final Amount</th><th>Status</th><th>Actions</th></tr></thead>
                <tbody>
                  {estimations.map((e: any) => (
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
            <div className="card space-y-3">
              <div className="flex justify-between items-center border-b border-[var(--color-border-subtle)] pb-2">
                <h3 className="font-bold">{detail.estimation.estimationNo} Cost Breakdown</h3>
                <span className="text-xs text-[var(--color-text-muted)]">Est. Sheets ({detail.estimation.sheetWidthMm}×{detail.estimation.sheetHeightMm}mm): <strong>{detail.estimatedSheetsRequired}</strong></span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-2 rounded bg-[var(--color-bg-primary)]"><div className="text-[var(--color-text-muted)]">Material (w/ Waste)</div><div className="font-bold">{Number(detail.estimation.materialCost).toLocaleString()}</div></div>
                <div className="p-2 rounded bg-[var(--color-bg-primary)]"><div className="text-[var(--color-text-muted)]">Tempering + Lam + IGU</div><div className="font-bold">{(Number(detail.estimation.temperingCost) + Number(detail.estimation.laminationCost) + Number(detail.estimation.iguCost)).toLocaleString()}</div></div>
                <div className="p-2 rounded bg-[var(--color-bg-primary)]"><div className="text-[var(--color-text-muted)]">Labor + Processing</div><div className="font-bold">{(Number(detail.estimation.laborCost) + Number(detail.estimation.processingCost)).toLocaleString()}</div></div>
                <div className="p-2 rounded bg-[var(--color-bg-primary)]"><div className="text-[var(--color-text-muted)]">{detail.estimation.taxCode} ({detail.estimation.taxPercent}%)</div><div className="font-bold">{Number(detail.estimation.taxAmount).toLocaleString()}</div></div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
