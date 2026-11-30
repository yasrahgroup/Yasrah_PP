import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/shared/api/client';
import type { Glass3dLayer, MeasurementUnit, ViewerMode } from '../types';
import { StructuralViewer } from './StructuralViewer';

export interface StructuralLayerTelemetry {
  layerSequence: number;
  temperature: number | null;
  stressMpa: number | null;
  strainMicro: number | null;
  status: 'NORMAL' | 'WARNING' | 'CRITICAL' | 'UNAVAILABLE';
}

export interface RealTimeStructuralViewerProps {
  layers: Glass3dLayer[];
  widthMm?: number;
  heightMm?: number;
  viewMode: ViewerMode;
  explosionFactor?: number;
  unit?: MeasurementUnit;
  productionOrderId?: string;
  enableRealTimeData?: boolean;
  refreshInterval?: number;
  className?: string;
}

/**
 * Deterministic synthetic demo dataset — ONLY returned when the user explicitly turns on
 * Simulation Mode. Never generated automatically on backend failure.
 */
function buildExplicitDemoStructuralTelemetry(
  layers: Glass3dLayer[],
  tick: number
): StructuralLayerTelemetry[] {
  return layers.map((layer, idx) => {
    const isGlass = layer.layerType === 'GLASS';
    const temp = isGlass ? 28.5 + idx * 1.4 + (tick % 4) * 0.3 : 24.0 + (tick % 3) * 0.2;
    const stress = isGlass ? 18.2 + idx * 2.1 + (tick % 5) * 0.4 : 4.5 + (tick % 3) * 0.2;
    const strain = Number((stress * 14.3).toFixed(1));
    return {
      layerSequence: layer.layerSequence,
      temperature: Number(temp.toFixed(1)),
      stressMpa: Number(stress.toFixed(1)),
      strainMicro: strain,
      status: stress > 45 ? 'WARNING' : 'NORMAL',
    };
  });
}

export const RealTimeStructuralViewer: React.FC<RealTimeStructuralViewerProps> = ({
  layers,
  widthMm = 900,
  heightMm = 1200,
  viewMode,
  explosionFactor = 1,
  unit = 'mm',
  productionOrderId,
  enableRealTimeData = true,
  refreshInterval = 4000,
  className = '',
}) => {
  const [liveLayerTelemetry, setLiveLayerTelemetry] = useState<StructuralLayerTelemetry[] | null>(
    null
  );
  const [connectionState, setConnectionState] = useState<'idle' | 'connected' | 'unavailable'>(
    'idle'
  );
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [selectedLayerSeq, setSelectedLayerSeq] = useState<number | null>(null);

  // Explicit opt-in simulation toggle (OFF by default — zero fabricated sensor values!)
  const [simulationMode, setSimulationMode] = useState(false);
  const [simTick, setSimTick] = useState(0);

  const fetchLiveStructuralData = useCallback(async () => {
    if (!enableRealTimeData || simulationMode) return;
    if (!productionOrderId) {
      setConnectionState('idle');
      setLiveLayerTelemetry(null);
      setErrorDetail('Select a production order with active instrumentation to view live layer stress/temperature.');
      return;
    }

    try {
      const response = await api.get<{ layers?: StructuralLayerTelemetry[] }>(
        `/api/v1/production-orders/${encodeURIComponent(productionOrderId)}/structural-telemetry`
      );
      if (response && Array.isArray(response.layers) && response.layers.length > 0) {
        setLiveLayerTelemetry(response.layers);
        setConnectionState('connected');
        setErrorDetail(null);
      } else {
        setLiveLayerTelemetry(null);
        setConnectionState('unavailable');
        setErrorDetail('No live structural sensor readings reported for this order.');
      }
    } catch {
      // CRITICAL: Never fabricate random stress/strain/temperature values on API error!
      setLiveLayerTelemetry(null);
      setConnectionState('unavailable');
      setErrorDetail(
        'Live structural telemetry endpoint is unavailable. No sensor data is being fabricated.'
      );
    }
  }, [enableRealTimeData, productionOrderId, simulationMode]);

  useEffect(() => {
    if (simulationMode) return;
    void fetchLiveStructuralData();
    if (!enableRealTimeData || !productionOrderId) return;
    const id = window.setInterval(() => {
      void fetchLiveStructuralData();
    }, refreshInterval);
    return () => window.clearInterval(id);
  }, [fetchLiveStructuralData, enableRealTimeData, productionOrderId, refreshInterval, simulationMode]);

  useEffect(() => {
    if (!simulationMode) return;
    const id = window.setInterval(() => setSimTick((t) => t + 1), Math.max(1500, refreshInterval));
    return () => window.clearInterval(id);
  }, [simulationMode, refreshInterval]);

  const activeReadings = useMemo(() => {
    if (simulationMode) {
      return buildExplicitDemoStructuralTelemetry(layers, simTick);
    }
    return liveLayerTelemetry;
  }, [simulationMode, layers, simTick, liveLayerTelemetry]);

  const selectedLayer = layers.find((l) => l.layerSequence === selectedLayerSeq) || null;
  const selectedReading =
    activeReadings?.find((r) => r.layerSequence === selectedLayerSeq) || null;

  return (
    <div className={`relative w-full h-full flex flex-col ${className}`}>
      {simulationMode && (
        <div
          role="alert"
          className="px-3 py-1.5 bg-amber-100 border-b border-amber-300 text-amber-950 text-xs font-semibold flex items-center justify-between"
        >
          <span>
            SIMULATED DEMO DATA — Structural temperature, stress, and strain values are synthetic
            demo curves, NOT live production telemetry.
          </span>
          <button
            type="button"
            onClick={() => setSimulationMode(false)}
            className="px-2 py-0.5 rounded bg-amber-900 text-amber-50 text-[11px] hover:bg-amber-800"
          >
            Exit Simulation
          </button>
        </div>
      )}

      {/* Telemetry Header */}
      <div className="px-3 py-2 bg-slate-900 text-slate-100 border-b border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          {simulationMode ? (
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/50 font-semibold">
              SIMULATED DEMO
            </span>
          ) : connectionState === 'connected' ? (
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 font-semibold">
              LIVE SENSORS CONNECTED
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-300 border border-slate-600 font-semibold">
              LIVE TELEMETRY UNAVAILABLE
            </span>
          )}
          <span className="text-slate-400">
            {productionOrderId ? `Order: ${productionOrderId}` : 'No production order bound'}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setSimulationMode((s) => !s)}
          className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
            simulationMode
              ? 'bg-amber-600 border-amber-500 text-white'
              : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
          }`}
        >
          {simulationMode ? 'Stop Demo Simulation' : 'Enable Demo Simulation'}
        </button>
      </div>

      {/* Accurate Structural 3D Canvas */}
      <div className="relative flex-1 min-h-[380px]">
        <StructuralViewer
          layers={layers}
          widthMm={widthMm}
          heightMm={heightMm}
          viewMode={viewMode}
          explosionFactor={explosionFactor}
          unit={unit}
          selectedLayerSequence={selectedLayerSeq}
          onSelectLayer={(layer) => setSelectedLayerSeq(layer.layerSequence)}
          className="rounded-none border-0"
        />
      </div>

      {/* Per-Layer Telemetry Inspection Strip */}
      <div className="px-4 py-3 bg-white border-t border-slate-200 text-xs">
        {!activeReadings ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-slate-600">
            <div>
              <span className="font-semibold text-slate-800">Telemetry Offline:</span>{' '}
              {errorDetail}
            </div>
            <button
              type="button"
              onClick={() => void fetchLiveStructuralData()}
              className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium"
            >
              Retry Live Query
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">
                Layer Instrumentation {simulationMode ? '(Simulated Demo)' : '(Live)'}
              </span>
              {selectedLayer && selectedReading && (
                <span className="text-blue-700 font-medium">
                  Selected L{selectedLayer.layerSequence}: {selectedReading.temperature ?? '—'}°C •{' '}
                  {selectedReading.stressMpa ?? '—'} MPa • {selectedReading.strainMicro ?? '—'} µε
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {layers.map((layer) => {
                const reading = activeReadings.find(
                  (r) => r.layerSequence === layer.layerSequence
                );
                return (
                  <button
                    key={layer.layerSequence}
                    type="button"
                    onClick={() => setSelectedLayerSeq(layer.layerSequence)}
                    className={`p-2 rounded border text-left transition-colors ${
                      selectedLayerSeq === layer.layerSequence
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-semibold text-slate-900 truncate">
                      L{layer.layerSequence}: {layer.label || layer.layerType} ({layer.thicknessMm}mm)
                    </div>
                    <div className="text-[11px] text-slate-600 mt-0.5 flex items-center gap-3">
                      <span>Temp: {reading?.temperature != null ? `${reading.temperature}°C` : '—'}</span>
                      <span>Stress: {reading?.stressMpa != null ? `${reading.stressMpa} MPa` : '—'}</span>
                      <span>Strain: {reading?.strainMicro != null ? `${reading.strainMicro} µε` : '—'}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RealTimeStructuralViewer;