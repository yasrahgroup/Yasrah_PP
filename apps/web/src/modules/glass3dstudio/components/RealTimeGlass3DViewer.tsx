import React, { useCallback, useEffect, useMemo, useState } from 'react';
import api from '@/shared/api/client';
import type { GlassShape, GlassType, MeasurementUnit, ViewerMode } from '../types';
import { Glass3DViewer } from './Glass3DViewer';

export interface ProductionTelemetrySnapshot {
  productionOrderId?: string;
  stage: string;
  progress: number;
  temperature: number | null;
  pressure: number | null;
  vibration: number | null;
  qualityScore: number | null;
  defectCount: number | null;
  activeMachines: number | null;
  timestamp: string;
}

export interface RealTimeGlass3DViewerProps {
  widthMm?: number;
  heightMm?: number;
  thicknessMm?: number;
  glassType?: GlassType | string;
  colorHex?: string;
  transparency?: number;
  shape?: GlassShape;
  cornerRadiusMm?: number;
  edgeType?: string;
  productionOrderId?: string;
  showDimensions?: boolean;
  unit?: MeasurementUnit;
  enableRealTimeData?: boolean;
  refreshInterval?: number;
  className?: string;
}

const DEMO_STAGES = ['CUTTING', 'EDGING', 'WASHING', 'TEMPERING', 'QC', 'PACKING'] as const;

/**
 * Deterministic demo telemetry generator used ONLY when the user explicitly enables
 * "Demo Simulation Mode". Never invoked automatically on API errors.
 */
function buildExplicitDemoTelemetry(tick: number, orderId?: string): ProductionTelemetrySnapshot {
  const stageIdx = tick % DEMO_STAGES.length;
  const stage = DEMO_STAGES[stageIdx];
  const progress = Math.min(100, Math.round(((stageIdx + 1) / DEMO_STAGES.length) * 100));
  const temp = stage === 'TEMPERING' ? 620 + (tick % 8) : 24 + (tick % 4);
  return {
    productionOrderId: orderId || 'SIM-DEMO-ORDER',
    stage,
    progress,
    temperature: temp,
    pressure: Number((2.1 + (tick % 5) * 0.08).toFixed(2)),
    vibration: Number((0.12 + (tick % 4) * 0.03).toFixed(2)),
    qualityScore: 99.1,
    defectCount: 0,
    activeMachines: 3,
    timestamp: new Date().toISOString(),
  };
}

export const RealTimeGlass3DViewer: React.FC<RealTimeGlass3DViewerProps> = ({
  widthMm = 1000,
  heightMm = 1500,
  thicknessMm = 10,
  glassType = 'TEMPERED',
  colorHex = '#d8edf5',
  transparency = 0.88,
  shape = 'RECTANGULAR',
  cornerRadiusMm = 0,
  edgeType = 'POLISHED',
  productionOrderId,
  showDimensions = true,
  unit = 'mm',
  enableRealTimeData = true,
  refreshInterval = 5000,
  className = '',
}) => {
  const [liveTelemetry, setLiveTelemetry] = useState<ProductionTelemetrySnapshot | null>(null);
  const [connectionState, setConnectionState] = useState<
    'idle' | 'connected' | 'unavailable'
  >('idle');
  const [errorDetail, setErrorDetail] = useState<string | null>(null);

  // Explicit opt-in simulation mode (OFF by default — zero fabricated production data!)
  const [simulationMode, setSimulationMode] = useState(false);
  const [simTick, setSimTick] = useState(0);

  const [viewMode, setViewMode] = useState<ViewerMode>('assembled');
  const [autoRotate, setAutoRotate] = useState(false);

  const fetchLiveTelemetry = useCallback(async () => {
    if (!enableRealTimeData || simulationMode) return;
    if (!productionOrderId) {
      setConnectionState('idle');
      setLiveTelemetry(null);
      setErrorDetail('No production order selected for live machine telemetry.');
      return;
    }

    try {
      const data = await api.get<Record<string, unknown>>(
        `/api/v1/production-orders/${encodeURIComponent(productionOrderId)}/status`
      );
      if (data && typeof data === 'object') {
        setLiveTelemetry({
          productionOrderId,
          stage: String(data.currentStage ?? data.status ?? 'UNKNOWN'),
          progress: typeof data.progress === 'number' ? data.progress : 0,
          temperature: typeof data.temperature === 'number' ? data.temperature : null,
          pressure: typeof data.pressure === 'number' ? data.pressure : null,
          vibration: typeof data.vibration === 'number' ? data.vibration : null,
          qualityScore: typeof data.qualityScore === 'number' ? data.qualityScore : null,
          defectCount: typeof data.defectCount === 'number' ? data.defectCount : null,
          activeMachines: typeof data.activeMachines === 'number' ? data.activeMachines : null,
          timestamp: String(data.timestamp ?? new Date().toISOString()),
        });
        setConnectionState('connected');
        setErrorDetail(null);
      } else {
        setLiveTelemetry(null);
        setConnectionState('unavailable');
        setErrorDetail('Live telemetry endpoint returned an empty payload.');
      }
    } catch {
      // CRITICAL: Never fabricate random sensor numbers when live API fails!
      setLiveTelemetry(null);
      setConnectionState('unavailable');
      setErrorDetail(
        'Live machine telemetry endpoint is unreachable or not configured for this order.'
      );
    }
  }, [enableRealTimeData, productionOrderId, simulationMode]);

  useEffect(() => {
    if (simulationMode) return;
    void fetchLiveTelemetry();
    if (!enableRealTimeData || !productionOrderId) return;
    const id = window.setInterval(() => {
      void fetchLiveTelemetry();
    }, refreshInterval);
    return () => window.clearInterval(id);
  }, [fetchLiveTelemetry, enableRealTimeData, productionOrderId, refreshInterval, simulationMode]);

  useEffect(() => {
    if (!simulationMode) return;
    const id = window.setInterval(() => {
      setSimTick((t) => t + 1);
    }, Math.max(1500, refreshInterval));
    return () => window.clearInterval(id);
  }, [simulationMode, refreshInterval]);

  const activeData = useMemo(() => {
    if (simulationMode) {
      return buildExplicitDemoTelemetry(simTick, productionOrderId);
    }
    return liveTelemetry;
  }, [simulationMode, simTick, productionOrderId, liveTelemetry]);

  const formatMetric = (val: number | null | undefined, suffix: string, digits = 1) => {
    if (val === null || val === undefined || Number.isNaN(val)) return '—';
    return `${val.toFixed(digits)}${suffix}`;
  };

  return (
    <div className={`relative w-full h-full flex flex-col ${className}`}>
      {/* Explicit banner when Simulation Mode is manually enabled */}
      {simulationMode && (
        <div
          role="alert"
          className="px-3 py-1.5 bg-amber-100 border-b border-amber-300 text-amber-950 text-xs font-semibold flex items-center justify-between"
        >
          <span>
            SIMULATED DEMO DATA — Values below are synthetic demonstration figures, not live
            production machine measurements.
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

      {/* Telemetry Control Strip */}
      <div className="px-3 py-2 bg-slate-900 text-slate-100 border-b border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          {simulationMode ? (
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/50 font-semibold">
              SIMULATED DEMO
            </span>
          ) : connectionState === 'connected' ? (
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 font-semibold">
              LIVE TELEMETRY CONNECTED
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-300 border border-slate-600 font-semibold">
              LIVE TELEMETRY UNAVAILABLE
            </span>
          )}
          <span className="text-slate-400">
            {simulationMode
              ? `Demo Order: ${activeData?.productionOrderId}`
              : productionOrderId
                ? `Order: ${productionOrderId}`
                : 'No live order bound'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded bg-slate-800 p-0.5 border border-slate-700">
            {(['assembled', 'exploded', 'cross-section'] as ViewerMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`px-2 py-0.5 rounded text-[11px] capitalize ${
                  viewMode === mode ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            className={`px-2 py-1 rounded text-[11px] border ${
              autoRotate
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-slate-800 border-slate-700 text-slate-300 hover:text-white'
            }`}
          >
            360°
          </button>

          <button
            type="button"
            onClick={() => setSimulationMode((s) => !s)}
            className={`px-2.5 py-1 rounded text-[11px] font-medium border ${
              simulationMode
                ? 'bg-amber-600 border-amber-500 text-white'
                : 'bg-slate-800 border-slate-600 text-slate-200 hover:bg-slate-700'
            }`}
          >
            {simulationMode ? 'Stop Demo Sim' : 'Enable Demo Simulation'}
          </button>
        </div>
      </div>

      {/* Main 3D Viewport */}
      <div className="relative flex-1 min-h-[380px]">
        <Glass3DViewer
          widthMm={widthMm}
          heightMm={heightMm}
          thicknessMm={thicknessMm}
          glassType={glassType}
          colorHex={colorHex}
          transparency={transparency}
          shape={shape}
          cornerRadiusMm={cornerRadiusMm}
          edgeType={edgeType}
          viewMode={viewMode}
          showDimensions={showDimensions}
          unit={unit}
          autoRotate={autoRotate}
          className="rounded-none border-0"
        />
      </div>

      {/* Telemetry Readout Footer */}
      <div className="px-4 py-3 bg-white border-t border-slate-200">
        {!activeData ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div>
              <span className="font-semibold text-slate-800">No Live Machine Data:</span>{' '}
              {errorDetail || 'Connect a production order with active PLC/MES telemetry to stream measurements.'}
            </div>
            <button
              type="button"
              onClick={() => void fetchLiveTelemetry()}
              className="px-2.5 py-1 rounded border border-slate-300 text-slate-700 hover:bg-slate-50 font-medium"
            >
              Retry Live Query
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-xs">
            <div className="p-2 rounded bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase text-slate-500">
                Stage {simulationMode ? '(Sim)' : ''}
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">{activeData.stage}</div>
            </div>
            <div className="p-2 rounded bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase text-slate-500">Progress</div>
              <div className="font-semibold text-slate-900 mt-0.5">{activeData.progress}%</div>
            </div>
            <div className="p-2 rounded bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase text-slate-500">Temperature</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {formatMetric(activeData.temperature, ' °C', 1)}
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase text-slate-500">Pressure</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {formatMetric(activeData.pressure, ' bar', 2)}
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase text-slate-500">Vibration</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {formatMetric(activeData.vibration, ' mm/s', 2)}
              </div>
            </div>
            <div className="p-2 rounded bg-slate-50 border border-slate-200">
              <div className="text-[10px] uppercase text-slate-500">Quality / Defects</div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {formatMetric(activeData.qualityScore, '%', 1)} /{' '}
                {activeData.defectCount ?? '—'}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default RealTimeGlass3DViewer;