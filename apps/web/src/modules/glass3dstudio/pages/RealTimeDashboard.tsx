import { useState } from 'react';
import RealTimeGlass3DViewer from '../components/RealTimeGlass3DViewer';
import { useQuery } from '@tanstack/react-query';
import api from '@/shared/api/client';

interface ProductionOrder {
  id: string;
  orderNo: string;
  productName: string;
  status: string;
}

interface RawMaterial {
  id: string;
  code: string;
  name: string;
  materialType: string;
}

export default function RealTimeDashboard() {
  const [selectedOrder, setSelectedOrder] = useState<string>('');
  const [selectedMaterial, setSelectedMaterial] = useState<string>('');
  const [viewMode, setViewMode] = useState<'single' | 'triple'>('single');

  // Fetch production orders for dropdown
  const { data: productionOrders } = useQuery({
    queryKey: ['production-orders-for-3d'],
    queryFn: async () => {
      const res = await api.get('/api/v1/orders', { params: { status: 'IN_PRODUCTION', page_size: 20 } });
      const body = res as { items?: ProductionOrder[] } | ProductionOrder[];
      return Array.isArray(body) ? body : body.items || [];
    },
  });

  // Fetch raw materials for dropdown
  const { data: rawMaterials } = useQuery({
    queryKey: ['raw-materials-for-3d'],
    queryFn: async () => {
      const res = await api.get('/api/v1/raw-materials', { params: { active: true, page_size: 20 } });
      return (res as RawMaterial[]) || [];
    },
  });

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
              Real-Time 3D Glass Studio
            </h1>
            <p className="text-gray-400 mt-1">
              Live sensor data, production tracking & inventory monitoring
            </p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={viewMode === 'triple'}
                onChange={(e) => setViewMode(e.target.checked ? 'triple' : 'single')}
                className="w-4 h-4 rounded border-gray-600 text-blue-600 focus:ring-blue-500"
              />
              Triple View
            </label>
          </div>
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">Production Order</label>
            <select
              value={selectedOrder}
              onChange={(e) => setSelectedOrder(e.target.value)}
              className="w-full bg-gray-700 border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Select an order...</option>
              {productionOrders?.map((order: ProductionOrder) => (
                <option key={order.id} value={order.id}>
                  {order.orderNo} - {order.productName} ({order.status})
                </option>
              ))}
            </select>
            {selectedOrder && (
              <p className="mt-2 text-xs text-green-400">✓ Live data connected</p>
            )}
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">Raw Material</label>
            <select
              value={selectedMaterial}
              onChange={(e) => setSelectedMaterial(e.target.value)}
              className="w-full bg-gray-700 border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">Select a material...</option>
              {rawMaterials?.map((mat: RawMaterial) => (
                <option key={mat.id} value={mat.id}>
                  {mat.code} - {mat.name} ({mat.materialType})
                </option>
              ))}
            </select>
            {selectedMaterial && (
              <p className="mt-2 text-xs text-green-400">✓ Inventory monitoring active</p>
            )}
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">Glass Dimensions</label>
            <div className="grid grid-cols-3 gap-2">
              <input
                type="number"
                defaultValue={1200}
                placeholder="Width (mm)"
                className="bg-gray-700 border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-blue-500 focus:border-blue-500"
              />
              <input
                type="number"
                defaultValue={1500}
                placeholder="Height (mm)"
                className="bg-gray-700 border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-blue-500 focus:border-blue-500"
              />
              <input
                type="number"
                step="0.5"
                defaultValue={6}
                placeholder="Thickness (mm)"
                className="bg-gray-700 border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">Data Sources</label>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500" />
                <span>IoT Sensors (5s)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span>Production ERP (10s)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500" />
                <span>Inventory (30s)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Viewer */}
        {viewMode === 'single' ? (
          <div className="h-[600px] bg-gray-800/50 rounded-xl border border-gray-700 overflow-hidden">
            <RealTimeGlass3DViewer
              width={1.2}
              height={1.5}
              thickness={0.006}
              color="#FFFFFF"
              transparency={0.9}
              shape="RECTANGULAR"
              productionOrderId={selectedOrder || undefined}
              materialId={selectedMaterial || undefined}
              refreshInterval={5000}
              showGrid={true}
              showMeasurements={true}
              autoRotate={false}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Sensor Data View */}
            <div className="h-[500px] bg-gray-800/50 rounded-xl border border-gray-700 overflow-hidden">
              <RealTimeGlass3DViewer
                width={1.2}
                height={1.5}
                thickness={0.006}
                color="#3b82f6"
                transparency={0.85}
                shape="RECTANGULAR"
                productionOrderId={selectedOrder || undefined}
                materialId={undefined}
                refreshInterval={3000}
                showGrid={true}
                showMeasurements={true}
                autoRotate={true}
              />
            </div>

            {/* Production Status View */}
            <div className="h-[500px] bg-gray-800/50 rounded-xl border border-gray-700 overflow-hidden">
              <RealTimeGlass3DViewer
                width={1.2}
                height={1.5}
                thickness={0.006}
                color="#10b981"
                transparency={0.85}
                shape="RECTANGULAR"
                productionOrderId={selectedOrder || undefined}
                materialId={undefined}
                refreshInterval={5000}
                showGrid={true}
                showMeasurements={true}
                autoRotate={true}
              />
            </div>

            {/* Inventory View */}
            <div className="h-[500px] bg-gray-800/50 rounded-xl border border-gray-700 overflow-hidden">
              <RealTimeGlass3DViewer
                width={1.2}
                height={1.5}
                thickness={0.006}
                color="#f59e0b"
                transparency={0.85}
                shape="RECTANGULAR"
                productionOrderId={undefined}
                materialId={selectedMaterial || undefined}
                refreshInterval={10000}
                showGrid={true}
                showMeasurements={true}
                autoRotate={true}
              />
            </div>
          </div>
        )}

        {/* Data Source Explanation */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <h3 className="font-semibold text-blue-400 mb-3 flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-blue-500" />
              IoT Sensor Data
            </h3>
            <ul className="text-sm text-gray-300 space-y-2">
              <li>• Temperature monitoring (°C)</li>
              <li>• Pressure sensors (bar)</li>
              <li>• Vibration analysis (mm/s)</li>
              <li>• Humidity tracking (%)</li>
              <li>• Color-coded alerts (green/yellow/red)</li>
              <li>• Updates every 5 seconds</li>
            </ul>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <h3 className="font-semibold text-green-400 mb-3 flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-green-500" />
              Production Tracking
            </h3>
            <ul className="text-sm text-gray-300 space-y-2">
              <li>• Real-time stage progress</li>
              <li>• Current operator assignment</li>
              <li>• Estimated completion time</li>
              <li>• Order status (RUNNING/PAUSED)</li>
              <li>• Stage color coding</li>
              <li>• Updates every 10 seconds</li>
            </ul>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <h3 className="font-semibold text-amber-400 mb-3 flex items-center gap-2">
              <span className="w-3 h-3 rounded-full bg-amber-500" />
              Inventory Monitoring
            </h3>
            <ul className="text-sm text-gray-300 space-y-2">
              <li>• Available vs reserved stock</li>
              <li>• Min stock level alerts</li>
              <li>• Warehouse location tracking</li>
              <li>• Material code & specifications</li>
              <li>• Low stock warnings on 3D model</li>
              <li>• Updates every 30 seconds</li>
            </ul>
          </div>
        </div>

        {/* Integration Notes */}
        <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
          <h3 className="font-semibold text-purple-400 mb-3">🔌 Backend Integration Points</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm text-gray-300">
            <div>
              <h4 className="font-medium text-white mb-2">New API Endpoints Needed</h4>
              <ul className="space-y-1 font-mono text-xs">
                <li>GET /api/v1/iot/sensors/latest?productionOrderId=</li>
                <li>GET /api/v1/production/orders/{'{id}'}/status</li>
                <li>GET /api/v1/raw-materials/{'{id}'}/stock</li>
                <li>WebSocket: /ws/realtime?topics=sensors,production,inventory</li>
              </ul>
            </div>
            <div>
              <h4 className="font-medium text-white mb-2">Database Tables</h4>
              <ul className="space-y-1 font-mono text-xs">
                <li>iot_sensor_readings</li>
                <li>production_order_runs</li>
                <li>raw_material_stock (existing)</li>
                <li>glass_3d_configurations (link via model_id)</li>
              </ul>
            </div>
            <div>
              <h4 className="font-medium text-white mb-2">Real-time Options</h4>
              <ul className="space-y-1 font-mono text-xs">
                <li>Server-Sent Events (SSE)</li>
                <li>WebSocket (recommended)</li>
                <li>MQTT bridge for IoT devices</li>
                <li>Polling fallback (current demo)</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}