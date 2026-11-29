import { useState } from 'react';
import RealTimeStructuralViewer from '../components/RealTimeStructuralViewer';

export default function RealTimeStructuralDemo() {
  const [viewMode, setViewMode] = useState<'assembled' | 'exploded' | 'cross-section'>('assembled');
  const [layers] = useState([
    {
      thickness: 0.006,
      color: '#e0f7fa',
      transparency: 0.85,
      type: 'glass' as const,
      materialName: 'Clear Float Glass 6mm (Outer)',
    },
    {
      thickness: 0.00152,
      color: '#fff3e0',
      transparency: 0.95,
      type: 'interlayer' as const,
      materialName: 'PVB Interlayer 1.52mm',
    },
    {
      thickness: 0.006,
      color: '#e8f5e9',
      transparency: 0.85,
      type: 'glass' as const,
      materialName: 'Low-E Glass 6mm (Inner)',
    },
    {
      thickness: 0.012,
      color: '#bdbdbd',
      transparency: 0.3,
      type: 'spacer' as const,
      materialName: 'Aluminum Spacer 12mm (Argon Fill)',
    },
    {
      thickness: 0.006,
      color: '#e0f7fa',
      transparency: 0.85,
      type: 'glass' as const,
      materialName: 'Clear Float Glass 6mm (Inner)',
    },
  ]);

  const glassTypes = [
    { id: 'double-glazed', name: 'Double Glazed (2 layers)', layers: layers.slice(0, 3) },
    { id: 'triple-glazed', name: 'Triple Glazed (3 layers)', layers: layers.slice(0, 4) },
    { id: 'igu', name: 'IGU Full Unit (5 layers)', layers: layers },
    { id: 'laminated', name: 'Laminated Safety', layers: layers.slice(0, 3) },
  ];

  const [selectedType, setSelectedType] = useState(glassTypes[2]);

  return (
    <div className="min-h-screen bg-gray-900 text-white p-4">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold bg-gradient-to-r from-green-400 to-teal-400 bg-clip-text text-transparent">
              Real-Time Structural Viewer
            </h1>
            <p className="text-gray-400 mt-1">
              Multi-layer glass analysis with live stress, temperature & defect monitoring
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">Glass Configuration</label>
            <select
              value={selectedType.id}
              onChange={(e) => setSelectedType(glassTypes.find(t => t.id === e.target.value)!)}
              className="w-full bg-gray-700 border-gray-600 rounded-lg px-3 py-2 text-white text-sm focus:ring-green-500 focus:border-green-500"
            >
              {glassTypes.map(t => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">View Mode</label>
            <div className="flex gap-2">
              {(['assembled', 'exploded', 'cross-section'] as const).map(mode => (
                <button
                  key={mode}
                  onClick={() => setViewMode(mode)}
                  className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition ${
                    viewMode === mode
                      ? 'bg-green-600 text-white'
                      : 'bg-gray-700 text-gray-300 hover:bg-gray-600'
                  }`}
                >
                  {mode.charAt(0).toUpperCase() + mode.slice(1)}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">Live Data Sources</label>
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
                <span>Layer Temperature Sensors</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
                <span>Stress/Strain Gauges</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                <span>Defect Detection</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-blue-500 animate-pulse" />
                <span>Interlayer Bond Quality</span>
              </div>
            </div>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <label className="block text-xs font-medium text-gray-400 mb-2">Quick Actions</label>
            <div className="space-y-2">
              <button className="w-full text-left px-3 py-2 rounded-lg bg-green-600/20 border border-green-600/50 text-green-400 hover:bg-green-600/30 transition text-sm">
                🔍 Run Thermal Analysis
              </button>
              <button className="w-full text-left px-3 py-2 rounded-lg bg-amber-600/20 border border-amber-600/50 text-amber-400 hover:bg-amber-600/30 transition text-sm">
                📊 Generate Stress Report
              </button>
              <button className="w-full text-left px-3 py-2 rounded-lg bg-blue-600/20 border border-blue-600/50 text-blue-400 hover:bg-blue-600/30 transition text-sm">
                📦 Export Layer Data (CSV)
              </button>
            </div>
          </div>
        </div>

        {/* Viewer */}
        <div className="h-[650px] bg-gray-800/50 rounded-xl border border-gray-700 overflow-hidden relative">
          <RealTimeStructuralViewer
            layers={selectedType.layers}
            viewMode={viewMode}
            width={1.2}
            height={1.5}
            productionOrderId="demo-order-001"
            refreshInterval={3000}
          />
        </div>

        {/* Layer Legend */}
        <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
          <h3 className="font-semibold text-white mb-4">Layer Stack Details</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-gray-400 border-b border-gray-700">
                  <th className="text-left p-2">#</th>
                  <th className="text-left p-2">Layer</th>
                  <th className="text-left p-2">Material</th>
                  <th className="text-left p-2">Thickness</th>
                  <th className="text-left p-2">Type</th>
                  <th className="text-left p-2">Purpose</th>
                  <th className="text-left p-2">Sensors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-700">
                {selectedType.layers.map((layer, index) => (
                  <tr key={index} className="hover:bg-gray-700/50">
                    <td className="p-2 font-mono text-white">{index + 1}</td>
                    <td className="p-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-4 h-4 rounded"
                          style={{ backgroundColor: layer.color }}
                        />
                      </div>
                    </td>
                    <td className="p-2 text-white">{layer.materialName}</td>
                    <td className="p-2 font-mono text-green-400">
                      {layer.thickness * 1000} mm
                    </td>
                    <td className="p-2">
                      <span className={`px-2 py-0.5 rounded text-xs ${
                        layer.type === 'glass' ? 'bg-blue-600/30 text-blue-400' :
                        layer.type === 'interlayer' ? 'bg-amber-600/30 text-amber-400' :
                        'bg-gray-600/30 text-gray-400'
                      }`}>
                        {layer.type}
                      </span>
                    </td>
                    <td className="p-2 text-gray-300">
                      {layer.type === 'glass' ? 'Structural / Optical' :
                       layer.type === 'interlayer' ? 'Bonding / Safety' :
                       'Spacing / Gas Fill'}
                    </td>
                    <td className="p-2 text-xs text-gray-400">
                      {layer.type === 'glass' ? 'Temp, Stress, Strain, Defects' :
                       layer.type === 'interlayer' ? 'Bond Quality, Temp' :
                       'Pressure, Temp'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sensor Thresholds Configuration */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <h4 className="font-semibold text-red-400 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-red-500" />
              Critical Thresholds
            </h4>
            <ul className="text-sm text-gray-300 space-y-2">
              <li><span className="font-mono text-red-400">Temp &gt; 250°C</span> - Thermal breakage risk</li>
              <li><span className="font-mono text-red-400">Stress &gt; 40 MPa</span> - Exceeds design limit</li>
              <li><span className="font-mono text-red-400">Defects &gt; 0</span> - Quality hold</li>
              <li><span className="font-mono text-red-400">Strain &gt; 500 με</span> - Deformation alert</li>
            </ul>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <h4 className="font-semibold text-amber-400 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Warning Thresholds
            </h4>
            <ul className="text-sm text-gray-300 space-y-2">
              <li><span className="font-mono text-amber-400">Temp 230-250°C</span> - Elevated</li>
              <li><span className="font-mono text-amber-400">Stress 25-40 MPa</span> - High load</li>
              <li><span className="font-mono text-amber-400">Humidity &gt; 55%</span> - Interlayer risk</li>
              <li><span className="font-mono text-amber-400">Vibration &gt; 1.0 mm/s</span> - Process issue</li>
            </ul>
          </div>

          <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
            <h4 className="font-semibold text-green-400 mb-3 flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-green-500" />
              Normal Operating Range
            </h4>
            <ul className="text-sm text-gray-300 space-y-2">
              <li><span className="font-mono text-green-400">Temp 200-230°C</span> - Optimal</li>
              <li><span className="font-mono text-green-400">Stress &lt; 25 MPa</span> - Safe</li>
              <li><span className="font-mono text-green-400">Strain &lt; 200 με</span> - Elastic</li>
              <li><span className="font-mono text-green-400">Bond Quality &gt; 95%</span> - Excellent</li>
            </ul>
          </div>
        </div>

        {/* Integration Guide */}
        <div className="bg-gray-800/50 rounded-xl p-4 border border-gray-700">
          <h3 className="font-semibold text-purple-400 mb-3">🔧 Backend Integration for Real-Time Structural Data</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
            <div>
              <h4 className="font-medium text-white mb-2">New Database Tables</h4>
              <pre className="bg-gray-900 rounded p-3 text-xs overflow-x-auto text-gray-300"><code>{`-- IoT Sensor Readings per Layer
CREATE TABLE iot_layer_readings (
  id BIGSERIAL PRIMARY KEY,
  production_order_id UUID REFERENCES production_orders(id),
  layer_index INTEGER NOT NULL,
  layer_type VARCHAR(20), -- 'glass', 'interlayer', 'spacer'
  temperature DECIMAL(6,2),
  stress_mpa DECIMAL(8,2),
  strain_microstrain INTEGER,
  defect_count INTEGER DEFAULT 0,
  bond_quality_pct DECIMAL(5,2),
  sensor_metadata JSONB DEFAULT '{}',
  recorded_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX idx_iot_layer_order_time ON iot_layer_readings(production_order_id, recorded_at);`}</code></pre>
            </div>
            <div>
              <h4 className="font-medium text-white mb-2">API Endpoints</h4>
              <pre className="bg-gray-900 rounded p-3 text-xs overflow-x-auto text-gray-300"><code>{`GET /api/v1/iot/layers/latest?productionOrderId=
  → Returns: LayerSensorData[]

GET /api/v1/iot/layers/history?productionOrderId=&from=&to=
  → Returns: Time-series data for charts

WebSocket /ws/structural?orderId=
  → Real-time push: { layerIndex, temperature, stress, ... }

MQTT Topic: factory/glass3d/{orderId}/layers
  → Direct from PLC/sensors`}</code></pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}