import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ordersApi } from '@/shared/api/endpoints';
import { RealTimeGlass3DViewer } from '../components/RealTimeGlass3DViewer';
import LiveStatsPanel from '../components/LiveStatsPanel';
import type { GlassShape, GlassType, MeasurementUnit } from '../types';

export const RealTimeDashboard: React.FC = () => {
  const [selectedOrderId, setSelectedOrderId] = useState<string>('');
  const [glassType, setGlassType] = useState<GlassType>('TEMPERED');
  const [shape, setShape] = useState<GlassShape>('RECTANGULAR');
  const [widthMm, setWidthMm] = useState(1200);
  const [heightMm, setHeightMm] = useState(1800);
  const [thicknessMm, setThicknessMm] = useState(10);
  const [unit, setUnit] = useState<MeasurementUnit>('mm');
  const [refreshInterval, setRefreshInterval] = useState(5000);

  const { data: ordersResponse } = useQuery({
    queryKey: ['glass3d-realtime-orders'],
    queryFn: () => ordersApi.list({ page: 1, page_size: 25 }),
    retry: false,
  });

  const orders = ordersResponse?.items ?? [];

  const handleSelectOrder = (orderId: string) => {
    setSelectedOrderId(orderId);
    const match = orders.find((o) => o.id === orderId);
    if (match) {
      if (match.width_mm) setWidthMm(Number(match.width_mm));
      if (match.height_mm) setHeightMm(Number(match.height_mm));
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <LiveStatsPanel />

      <div className="p-4 lg:p-6 flex-1 flex flex-col gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Real-Time 3D Production Telemetry Dashboard
            </h1>
            <p className="text-xs text-slate-500">
              Live production order binding with parametric 3D inspection — zero fabricated live
              sensor data
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="text-slate-600 font-medium">Production Order:</label>
            <select
              value={selectedOrderId}
              onChange={(e) => handleSelectOrder(e.target.value)}
              className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-800"
            >
              <option value="">-- Select Production Order ({orders.length}) --</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.order_no} — {o.glass_spec || 'Glass Order'} ({o.status})
                </option>
              ))}
            </select>

            <select
              aria-label="Polling interval"
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
              className="border border-slate-300 rounded-lg px-2 py-1.5 bg-white text-slate-700"
            >
              <option value={3000}>Poll 3s</option>
              <option value={5000}>Poll 5s</option>
              <option value={10000}>Poll 10s</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 flex-1">
          {/* Controlled Geometry Parameters Panel */}
          <aside className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
              Glass Panel Geometry
            </h2>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Glass Type</label>
              <select
                value={glassType}
                onChange={(e) => setGlassType(e.target.value as GlassType)}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                <option value="TEMPERED">Tempered</option>
                <option value="LAMINATED">Laminated</option>
                <option value="DOUBLE_GLAZED">Double Glazed (IGU)</option>
                <option value="TRIPLE_GLAZED">Triple Glazed (IGU)</option>
                <option value="LOW_E">Low-E</option>
                <option value="CURVED">Curved</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shape</label>
                <select
                  value={shape}
                  onChange={(e) => setShape(e.target.value as GlassShape)}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="RECTANGULAR">Rectangular</option>
                  <option value="CIRCULAR">Circular</option>
                  <option value="OVAL">Oval</option>
                  <option value="CUSTOM">Custom</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                >
                  <option value="mm">mm</option>
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                  <option value="m">m</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">W (mm)</label>
                <input
                  type="number"
                  min={200}
                  max={6000}
                  value={widthMm}
                  onChange={(e) => setWidthMm(Math.max(200, Number(e.target.value) || 200))}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">H (mm)</label>
                <input
                  type="number"
                  min={200}
                  max={6000}
                  value={heightMm}
                  onChange={(e) => setHeightMm(Math.max(200, Number(e.target.value) || 200))}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">T (mm)</label>
                <input
                  type="number"
                  min={3}
                  max={50}
                  value={thicknessMm}
                  onChange={(e) => setThicknessMm(Math.max(3, Number(e.target.value) || 4))}
                  className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
              <div className="font-semibold text-slate-800">Data Integrity Policy</div>
              <p>
                Live telemetry only displays values verified from the backend MES endpoint. When
                unavailable, values remain blank unless you explicitly enable Demo Simulation Mode.
              </p>
            </div>
          </aside>

          {/* Main 3D Real-Time Viewport */}
          <section className="lg:col-span-9 bg-white rounded-xl border border-slate-200 overflow-hidden min-h-[540px]">
            <RealTimeGlass3DViewer
              widthMm={widthMm}
              heightMm={heightMm}
              thicknessMm={thicknessMm}
              glassType={glassType}
              shape={shape}
              unit={unit}
              productionOrderId={selectedOrderId || undefined}
              refreshInterval={refreshInterval}
              showDimensions
            />
          </section>
        </div>
      </div>
    </div>
  );
};

export default RealTimeDashboard;