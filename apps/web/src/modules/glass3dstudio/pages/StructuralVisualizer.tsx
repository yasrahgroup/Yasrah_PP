import { useState } from 'react';

export default function StructuralVisualizer() {
  const [selectedView, setSelectedView] = useState<'assembled' | 'exploded' | 'cross-section'>('assembled');
  const [numLayers, setNumLayers] = useState(2);

  return (
    <div className="flex h-screen">
      {/* Left Panel - View Options */}
      <div className="w-64 border-r bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">View Options</h2>
        
        <div className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">View Type</label>
            <div className="space-y-2">
              <button
                onClick={() => setSelectedView('assembled')}
                className={`w-full text-left px-3 py-2 rounded-lg ${
                  selectedView === 'assembled' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100'
                }`}
              >
                Assembled View
              </button>
              <button
                onClick={() => setSelectedView('exploded')}
                className={`w-full text-left px-3 py-2 rounded-lg ${
                  selectedView === 'exploded' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100'
                }`}
              >
                Exploded View
              </button>
              <button
                onClick={() => setSelectedView('cross-section')}
                className={`w-full text-left px-3 py-2 rounded-lg ${
                  selectedView === 'cross-section' ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100'
                }`}
              >
                Cross-Section
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Number of Layers</label>
            <div className="flex gap-2">
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  onClick={() => setNumLayers(n)}
                  className={`flex-1 px-3 py-2 rounded-lg ${
                    numLayers === n ? 'bg-blue-600 text-white' : 'bg-gray-200 hover:bg-gray-300'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t pt-3">
            <h3 className="font-medium text-gray-700 mb-2">Glass Types</h3>
            <div className="space-y-2 text-sm">
              <label className="flex items-center gap-2">
                <input type="checkbox" defaultChecked />
                <span>Clear Float</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" />
                <span>Low-E Coating</span>
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" />
                <span>Tinted</span>
              </label>
            </div>
          </div>

          <div className="border-t pt-3">
            <h3 className="font-medium text-gray-700 mb-2">Interlayer</h3>
            <select className="w-full px-3 py-2 border rounded-lg text-sm">
              <option>PVB (Polyvinyl Butyral)</option>
              <option>SGP (SentryGlas Plus)</option>
              <option>EVA (Ethylene Vinyl Acetate)</option>
              <option>None</option>
            </select>
          </div>

          <div className="border-t pt-3">
            <h3 className="font-medium text-gray-700 mb-2">Spacer</h3>
            <select className="w-full px-3 py-2 border rounded-lg text-sm">
              <option>Aluminum - 6mm</option>
              <option>Aluminum - 9mm</option>
              <option>Aluminum - 12mm</option>
              <option>Warm Edge - 6mm</option>
              <option>Warm Edge - 12mm</option>
            </select>
          </div>
        </div>
      </div>

      {/* Center Panel - 3D Visualization */}
      <div className="flex-1 bg-gray-900 relative">
        <div className="absolute inset-0 flex items-center justify-center text-white">
          <div className="text-center">
            <div className="text-6xl mb-4">🔬</div>
            <p className="text-xl">Structural & Cross-Section Visualizer</p>
            <p className="text-gray-400 mt-2">
              {selectedView === 'assembled' && 'View the complete glass assembly'}
              {selectedView === 'exploded' && 'Exploded view showing individual layers'}
              {selectedView === 'cross-section' && 'Cross-sectional technical diagram'}
            </p>
            
            <div className="mt-8 flex justify-center gap-4">
              <div className="bg-gray-800 rounded-lg p-4">
                <div className="w-32 h-32 border-2 border-blue-400 bg-blue-900/30 flex items-center justify-center mb-2">
                  <span className="text-2xl">🧊</span>
                </div>
                <p className="text-sm">Glass Layer 1</p>
                <p className="text-xs text-gray-400">6mm Clear Float</p>
              </div>
              
              {numLayers >= 2 && (
                <>
                  <div className="bg-gray-800 rounded-lg p-4">
                    <div className="w-32 h-32 border-2 border-yellow-400 bg-yellow-900/30 flex items-center justify-center mb-2">
                      <span className="text-2xl">💨</span>
                    </div>
                    <p className="text-sm">Air Gap</p>
                    <p className="text-xs text-gray-400">12mm Spacer</p>
                  </div>
                  <div className="bg-gray-800 rounded-lg p-4">
                    <div className="w-32 h-32 border-2 border-blue-400 bg-blue-900/30 flex items-center justify-center mb-2">
                      <span className="text-2xl">🧊</span>
                    </div>
                    <p className="text-sm">Glass Layer 2</p>
                    <p className="text-xs text-gray-400">6mm Clear Float</p>
                  </div>
                </>
              )}
              
              {numLayers >= 3 && (
                <>
                  <div className="bg-gray-800 rounded-lg p-4">
                    <div className="w-32 h-32 border-2 border-yellow-400 bg-yellow-900/30 flex items-center justify-center mb-2">
                      <span className="text-2xl">💨</span>
                    </div>
                    <p className="text-sm">Air Gap 2</p>
                    <p className="text-xs text-gray-400">12mm Spacer</p>
                  </div>
                  <div className="bg-gray-800 rounded-lg p-4">
                    <div className="w-32 h-32 border-2 border-blue-400 bg-blue-900/30 flex items-center justify-center mb-2">
                      <span className="text-2xl">🧊</span>
                    </div>
                    <p className="text-sm">Glass Layer 3</p>
                    <p className="text-xs text-gray-400">6mm Clear Float</p>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Technical Specifications */}
      <div className="w-80 border-l bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Technical Specifications</h2>
        
        <div className="space-y-4">
          <div className="bg-white border rounded-lg p-4">
            <h3 className="font-medium mb-2">Overall Assembly</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Total Thickness:</span>
                <span className="font-medium">{numLayers === 1 ? '6' : numLayers === 2 ? '24' : '42'} mm</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Number of Layers:</span>
                <span className="font-medium">{numLayers}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Assembly Type:</span>
                <span className="font-medium">{numLayers === 1 ? 'Single' : numLayers === 2 ? 'Double Glazed' : 'Triple Glazed'}</span>
              </div>
            </div>
          </div>

          <div className="bg-white border rounded-lg p-4">
            <h3 className="font-medium mb-2">Layer Details</h3>
            <div className="space-y-3">
              {Array.from({ length: numLayers }).map((_, index) => (
                <div key={index} className="border-b pb-2 last:border-0">
                  <p className="font-medium text-sm">Layer {index + 1}</p>
                  <div className="text-xs text-gray-600 mt-1">
                    <p>Material: Clear Float Glass</p>
                    <p>Thickness: 6 mm</p>
                    <p>Transmission: 89%</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border rounded-lg p-4">
            <h3 className="font-medium mb-2">Performance</h3>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">U-Value:</span>
                <span className="font-medium">{numLayers === 1 ? '5.8' : numLayers === 2 ? '2.8' : '1.8'} W/m²K</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">SHGC:</span>
                <span className="font-medium">{numLayers === 1 ? '0.87' : numLayers === 2 ? '0.62' : '0.48'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">VT:</span>
                <span className="font-medium">{numLayers === 1 ? '0.89' : numLayers === 2 ? '0.78' : '0.68'}</span>
              </div>
            </div>
          </div>

          <button className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition">
            Export Diagram
          </button>
        </div>
      </div>
    </div>
  );
}
