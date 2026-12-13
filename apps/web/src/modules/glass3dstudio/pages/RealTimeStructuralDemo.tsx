import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { ordersApi } from '@/shared/api/endpoints';
import { RealTimeStructuralViewer } from '../components/RealTimeStructuralViewer';
import { calculateOpticalThermalMetrics } from '../engine/glassOptics';
import { generateTemplatedDownload, TemplateUnavailableError } from '../../../shared/templates';
import { useAppToast } from '../../../App';
import type { Glass3dLayer, ViewerMode } from '../types';

type PresetKey = 'DOUBLE_IGU' | 'LAMINATED_SAFETY' | 'TRIPLE_LOWE';

const PRESET_LAYERS: Record<PresetKey, { title: string; layers: Glass3dLayer[] }> = {
  DOUBLE_IGU: {
    title: 'Double Glazed Low-E IGU (6 + 12Ar + 6)',
    layers: [
      {
        layerSequence: 1,
        layerType: 'GLASS',
        glassType: 'LOW_E',
        thicknessMm: 6,
        colorHex: '#c7e3ee',
        transparency: 0.85,
        label: 'Outer Low-E Tempered Lite',
      },
      {
        layerSequence: 2,
        layerType: 'AIR_GAP',
        thicknessMm: 12,
        spacerMaterial: 'WARM_EDGE',
        gasFill: 'ARGON',
        label: 'Argon Cavity + Warm-Edge Spacer',
      },
      {
        layerSequence: 3,
        layerType: 'GLASS',
        glassType: 'CLEAR_FLOAT',
        thicknessMm: 6,
        colorHex: '#d8edf5',
        transparency: 0.89,
        label: 'Inner Clear Float Lite',
      },
    ],
  },
  LAMINATED_SAFETY: {
    title: 'Laminated Structural Safety (6 + 1.52 PVB + 6)',
    layers: [
      {
        layerSequence: 1,
        layerType: 'GLASS',
        glassType: 'TEMPERED',
        thicknessMm: 6,
        colorHex: '#d4eef7',
        transparency: 0.88,
        label: 'Outer Tempered Lite',
      },
      {
        layerSequence: 2,
        layerType: 'INTERLAYER',
        interlayerType: 'PVB',
        thicknessMm: 1.52,
        colorHex: '#e6eff7',
        transparency: 0.6,
        label: 'PVB Safety Interlayer',
      },
      {
        layerSequence: 3,
        layerType: 'GLASS',
        glassType: 'TEMPERED',
        thicknessMm: 6,
        colorHex: '#d4eef7',
        transparency: 0.88,
        label: 'Inner Tempered Lite',
      },
    ],
  },
  TRIPLE_LOWE: {
    title: 'Triple Glazed Passive Facade (4 + 12Ar + 4 + 12Ar + 4)',
    layers: [
      {
        layerSequence: 1,
        layerType: 'GLASS',
        glassType: 'LOW_E',
        thicknessMm: 4,
        colorHex: '#c7e3ee',
        transparency: 0.85,
        label: 'Outer Low-E Lite',
      },
      {
        layerSequence: 2,
        layerType: 'AIR_GAP',
        thicknessMm: 12,
        spacerMaterial: 'WARM_EDGE',
        gasFill: 'ARGON',
        label: 'Outer Argon Cavity',
      },
      {
        layerSequence: 3,
        layerType: 'GLASS',
        glassType: 'CLEAR_FLOAT',
        thicknessMm: 4,
        colorHex: '#d8edf5',
        transparency: 0.89,
        label: 'Center Clear Lite',
      },
      {
        layerSequence: 4,
        layerType: 'AIR_GAP',
        thicknessMm: 12,
        spacerMaterial: 'WARM_EDGE',
        gasFill: 'ARGON',
        label: 'Inner Argon Cavity',
      },
      {
        layerSequence: 5,
        layerType: 'GLASS',
        glassType: 'LOW_E',
        thicknessMm: 4,
        colorHex: '#c7e3ee',
        transparency: 0.85,
        label: 'Inner Low-E Lite',
      },
    ],
  },
};

export const RealTimeStructuralDemo: React.FC = () => {
  const toast = useAppToast();
  const [preset, setPreset] = useState<PresetKey>('DOUBLE_IGU');
  const [viewMode, setViewMode] = useState<ViewerMode>('exploded');
  const [explosionFactor, setExplosionFactor] = useState(1.0);
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');

  const { data: ordersResponse } = useQuery({
    queryKey: ['glass3d-structural-orders'],
    queryFn: () => ordersApi.list({ page: 1, page_size: 20 }),
    retry: false,
  });

  const orders = ordersResponse?.items ?? [];
  const activePreset = PRESET_LAYERS[preset];

  const metrics = useMemo(
    () =>
      calculateOpticalThermalMetrics(
        {
          widthMm: 1000,
          heightMm: 1400,
          thicknessMm: activePreset.layers.reduce((s, l) => s + l.thicknessMm, 0),
          glassType:
            preset === 'TRIPLE_LOWE'
              ? 'TRIPLE_GLAZED'
              : preset === 'LAMINATED_SAFETY'
                ? 'LAMINATED'
                : 'DOUBLE_GLAZED',
          shape: 'RECTANGULAR',
          layers: activePreset.layers,
        },
        activePreset.layers
      ),
    [preset, activePreset]
  );

  const handleExportCsv = () => {
    try {
      const { template, filename } = generateTemplatedDownload({
        category: 'GLASS_SPEC',
        format: 'CSV',
        payload: {
          filenameBase: `structural-telemetry-${preset.toLowerCase()}`,
          title: `Structural Telemetry Stack — ${activePreset.title}`,
          metadata: [
            { label: 'Preset', value: String(preset) },
            { label: 'Total Thickness', value: `${metrics.totalThicknessMm} mm` },
            { label: 'Est. U-Value', value: `${metrics.uValueWm2K} W/m²K` },
            { label: 'Est. SHGC', value: String(metrics.shgc) },
          ],
          columns: [
            { key: 'Sequence', label: 'Sequence', align: 'right' },
            { key: 'LayerType', label: 'LayerType' },
            { key: 'Label', label: 'Label' },
            { key: 'ThicknessMm', label: 'ThicknessMm', align: 'right' },
          ],
          rows: activePreset.layers.map((l) => ({
            Sequence: l.layerSequence,
            LayerType: l.layerType,
            Label: l.label || '',
            ThicknessMm: l.thicknessMm,
          })),
        },
      });
      toast.success('Telemetry Stack Exported', `${filename} (${template.name})`);
    } catch (err) {
      if (err instanceof TemplateUnavailableError) {
        toast.error('Template Unavailable', err.reason);
      } else {
        toast.error('Export Failed', err instanceof Error ? err.message : 'Unable to export CSV');
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 lg:p-6 space-y-4">
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Structural Layer Telemetry &amp; Inspection
          </h1>
          <p className="text-xs text-slate-500">
            Non-overlapping 3D layer analysis with opt-in demo simulation and live order binding
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={selectedOrderId}
            onChange={(e) => setSelectedOrderId(e.target.value)}
            className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
          >
            <option value="">-- Bind Live Production Order ({orders.length}) --</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.order_no} ({o.status})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 font-medium"
          >
            <Download className="w-3.5 h-3.5" /> Export Stack CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <aside className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 mb-2">Glazing Structure</h2>
            <div className="space-y-1.5">
              {(Object.keys(PRESET_LAYERS) as PresetKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreset(key)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs border transition-colors ${
                    preset === key
                      ? 'bg-blue-600 text-white border-blue-600 font-semibold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {PRESET_LAYERS[key].title}
                </button>
              ))}
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-800 mb-1.5">View Mode</h3>
            <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-lg">
              {(['assembled', 'exploded', 'cross-section'] as ViewerMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`px-2 py-1 rounded text-[11px] font-medium capitalize ${
                    viewMode === m ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {viewMode === 'exploded' && (
            <div>
              <div className="flex justify-between text-xs text-slate-600 mb-1">
                <span>Layer Separation</span>
                <span className="font-mono">{explosionFactor.toFixed(1)}×</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={2.0}
                step={0.1}
                value={explosionFactor}
                onChange={(e) => setExplosionFactor(Number(e.target.value))}
                className="w-full"
              />
            </div>
          )}

          {/* Calculated Engineering Performance */}
          <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
            <h3 className="font-semibold text-slate-800">
              Stack Geometry &amp; Preliminary Estimates
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2 rounded bg-slate-50 border border-slate-200">
                <div className="text-[10px] text-slate-500">Total Stack (Exact)</div>
                <div className="font-bold text-slate-900">{metrics.totalThicknessMm} mm</div>
              </div>
              <div className="p-2 rounded bg-amber-50/50 border border-amber-200">
                <div className="text-[10px] text-slate-500">Est. U-Value</div>
                <div className="font-bold text-blue-700">~{metrics.uValueWm2K} W/m²K</div>
              </div>
              <div className="p-2 rounded bg-amber-50/50 border border-amber-200">
                <div className="text-[10px] text-slate-500">Est. SHGC</div>
                <div className="font-bold text-slate-900">~{metrics.shgc}</div>
              </div>
              <div className="p-2 rounded bg-amber-50/50 border border-amber-200">
                <div className="text-[10px] text-slate-500">Est. Acoustic Rw</div>
                <div className="font-bold text-slate-900">~{metrics.acousticRwDb} dB</div>
              </div>
            </div>
            <p className="p-2 rounded bg-amber-50 border border-amber-200 text-[10px] leading-snug text-amber-900">
              {metrics.estimateDisclaimer}
            </p>
          </div>
        </aside>

        <section className="lg:col-span-9 bg-white rounded-xl border border-slate-200 overflow-hidden min-h-[540px]">
          <RealTimeStructuralViewer
            layers={activePreset.layers}
            widthMm={1000}
            heightMm={1400}
            viewMode={viewMode}
            explosionFactor={explosionFactor}
            productionOrderId={selectedOrderId || undefined}
          />
        </section>
      </div>
    </div>
  );
};

export default RealTimeStructuralDemo;