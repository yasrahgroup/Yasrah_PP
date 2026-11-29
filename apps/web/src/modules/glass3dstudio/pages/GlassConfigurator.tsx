import { useState } from 'react';
import type { Glass3dConfiguration } from '../types';

export default function GlassConfigurator() {
  const [configuration, setConfiguration] = useState<Partial<Glass3dConfiguration>>({
    name: 'Custom Configuration',
    glassType: 'DOUBLE_GLAZED',
    widthMm: 1200,
    heightMm: 1500,
    thicknessMm: 24,
    numLayers: 2,
    status: 'DRAFT',
  });

  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const validateConfiguration = () => {
    const errors: string[] = [];
    
    if (!configuration.widthMm || configuration.widthMm < 100) {
      errors.push('Width must be at least 100mm');
    }
    if (!configuration.heightMm || configuration.heightMm < 100) {
      errors.push('Height must be at least 100mm');
    }
    if (!configuration.thicknessMm || configuration.thicknessMm < 3) {
      errors.push('Thickness must be at least 3mm');
    }
    if (configuration.widthMm && configuration.widthMm > 6000) {
      errors.push('Width cannot exceed 6000mm');
    }
    if (configuration.heightMm && configuration.heightMm > 6000) {
      errors.push('Height cannot exceed 6000mm');
    }

    setValidationErrors(errors);
    return errors.length === 0;
  };

  const handleSave = () => {
    if (validateConfiguration()) {
      // Save logic here
      console.log('Saving configuration:', configuration);
    }
  };

  return (
    <div className="flex h-screen">
      {/* Left Panel - Configuration Parameters */}
      <div className="w-96 border-r bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Configuration Parameters</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Configuration Name</label>
            <input
              type="text"
              value={configuration.name || ''}
              onChange={(e) => setConfiguration({ ...configuration, name: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Glass Type</label>
            <select
              value={configuration.glassType}
              onChange={(e) => setConfiguration({ ...configuration, glassType: e.target.value })}
              className="w-full px-3 py-2 border rounded-lg"
            >
              <option value="CLEAR_FLOAT">Clear Float</option>
              <option value="TOUGHENED">Toughened</option>
              <option value="TEMPERED">Tempered</option>
              <option value="LAMINATED">Laminated</option>
              <option value="DOUBLE_GLAZED">Double Glazed</option>
              <option value="TRIPLE_GLAZED">Triple Glazed</option>
              <option value="IGU">Insulated Glass Unit</option>
              <option value="FROSTED">Frosted</option>
              <option value="TINTED">Tinted</option>
              <option value="LOW_E">Low-E</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Width (mm)</label>
              <input
                type="number"
                value={configuration.widthMm || ''}
                onChange={(e) => setConfiguration({ ...configuration, widthMm: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Height (mm)</label>
              <input
                type="number"
                value={configuration.heightMm || ''}
                onChange={(e) => setConfiguration({ ...configuration, heightMm: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Thickness (mm)</label>
            <input
              type="number"
              step="0.5"
              value={configuration.thicknessMm || ''}
              onChange={(e) => setConfiguration({ ...configuration, thicknessMm: Number(e.target.value) })}
              className="w-full px-3 py-2 border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Number of Layers</label>
            <input
              type="number"
              min="1"
              max="5"
              value={configuration.numLayers || 1}
              onChange={(e) => setConfiguration({ ...configuration, numLayers: Number(e.target.value) })}
              className="w-full px-3 py-2 border rounded-lg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Color</label>
            <input
              type="color"
              value={configuration.colorHex || '#FFFFFF'}
              onChange={(e) => setConfiguration({ ...configuration, colorHex: e.target.value })}
              className="w-full h-10 border rounded cursor-pointer"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Transparency: {Math.round((configuration.transparency || 0.9) * 100)}%</label>
            <input
              type="range"
              min="0"
              max="1"
              step="0.01"
              value={configuration.transparency || 0.9}
              onChange={(e) => setConfiguration({ ...configuration, transparency: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Shape</label>
            <select
              value={configuration.shape || 'RECTANGULAR'}
              onChange={(e) => setConfiguration({ ...configuration, shape: e.target.value as any })}
              className="w-full px-3 py-2 border rounded-lg"
            >
              <option value="RECTANGULAR">Rectangular</option>
              <option value="CIRCULAR">Circular</option>
              <option value="OVAL">Oval</option>
              <option value="CUSTOM">Custom</option>
            </select>
          </div>

          {validationErrors.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-3">
              <p className="font-medium text-red-700 mb-2">Validation Errors:</p>
              <ul className="text-sm text-red-600 list-disc list-inside">
                {validationErrors.map((error, index) => (
                  <li key={index}>{error}</li>
                ))}
              </ul>
            </div>
          )}

          <button
            onClick={handleSave}
            className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition"
          >
            Save Configuration
          </button>
          <button
            onClick={() => setConfiguration({ ...configuration, isTemplate: true })}
            className="w-full bg-gray-200 text-gray-700 py-2 rounded-lg hover:bg-gray-300 transition"
          >
            Save as Template
          </button>
        </div>
      </div>

      {/* Center Panel - 3D Preview */}
      <div className="flex-1 bg-gray-900 relative">
        <div className="absolute inset-0 flex items-center justify-center text-white">
          <div className="text-center">
            <div className="text-6xl mb-4">⚙️</div>
            <p className="text-xl">Glass Configurator</p>
            <p className="text-gray-400 mt-2">Configure custom glass specifications</p>
            
            <div className="mt-6 p-6 bg-gray-800 rounded-lg">
              <h3 className="font-semibold mb-4 text-left">Configuration Summary</h3>
              <div className="grid grid-cols-2 gap-4 text-left text-sm">
                <div>
                  <span className="text-gray-400">Name:</span>
                  <p className="font-medium">{configuration.name}</p>
                </div>
                <div>
                  <span className="text-gray-400">Type:</span>
                  <p className="font-medium">{configuration.glassType}</p>
                </div>
                <div>
                  <span className="text-gray-400">Dimensions:</span>
                  <p className="font-medium">{configuration.widthMm} x {configuration.heightMm} mm</p>
                </div>
                <div>
                  <span className="text-gray-400">Thickness:</span>
                  <p className="font-medium">{configuration.thicknessMm} mm</p>
                </div>
                <div>
                  <span className="text-gray-400">Layers:</span>
                  <p className="font-medium">{configuration.numLayers}</p>
                </div>
                <div>
                  <span className="text-gray-400">Shape:</span>
                  <p className="font-medium">{configuration.shape}</p>
                </div>
              </div>
              
              <div className="mt-4 pt-4 border-t border-gray-700">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-400">Area:</span>
                  <span className="font-medium">
                    {((configuration.widthMm || 0) * (configuration.heightMm || 0) / 1000000).toFixed(2)} m²
                  </span>
                </div>
                <div className="flex justify-between text-sm mt-2">
                  <span className="text-gray-400">Status:</span>
                  <span className="font-medium">{configuration.status}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Associated Records */}
      <div className="w-72 border-l bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Associated Records</h2>
        
        <div className="space-y-4">
          <div className="bg-white border rounded-lg p-4">
            <h3 className="font-medium mb-2">Link to ERP Records</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Product</label>
                <select className="w-full px-3 py-2 border rounded-lg text-sm">
                  <option>Select Product...</option>
                  <option>PROD-001 - Standard Clear Glass</option>
                  <option>PROD-002 - Low-E Double Glazed</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Quotation</label>
                <select className="w-full px-3 py-2 border rounded-lg text-sm">
                  <option>Select Quotation...</option>
                  <option>QT-2024-001</option>
                  <option>QT-2024-002</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Customer</label>
                <select className="w-full px-3 py-2 border rounded-lg text-sm">
                  <option>Select Customer...</option>
                  <option>ABC Construction</option>
                  <option>XYZ Architects</option>
                </select>
              </div>
            </div>
          </div>

          <div className="bg-white border rounded-lg p-4">
            <h3 className="font-medium mb-2">Actions</h3>
            <div className="space-y-2">
              <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                📄 Generate PDF Report
              </button>
              <button className="w-full text-justify px-3 py-2 rounded hover:bg-gray-100 text-sm">
                📦 Export 3D Model (GLB)
              </button>
              <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                🖼️ Export Preview Image
              </button>
              <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                📋 Copy Configuration
              </button>
              <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                📊 Export as JSON
              </button>
              <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                📈 Export as CSV
              </button>
            </div>
          </div>

          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <h3 className="font-medium text-blue-700 mb-2">💡 Tips</h3>
            <ul className="text-sm text-blue-600 space-y-1">
              <li>• Validated configurations can be used in quotations</li>
              <li>• Save as template for reuse</li>
              <li>• Link to products for automatic pricing</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
