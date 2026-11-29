import { useState } from 'react';
import type { Glass3dConfiguration, GlassType, GlassShape, EdgeType, SurfaceTreatment } from '../types';

export default function DesignStudio() {
  const [configuration, setConfiguration] = useState<Partial<Glass3dConfiguration>>({
    glassType: 'CLEAR_FLOAT',
    shape: 'RECTANGULAR',
    widthMm: 1000,
    heightMm: 1000,
    thicknessMm: 6,
    numLayers: 1,
    colorHex: '#FFFFFF',
    transparency: 0.9,
  });

  const glassTypes: { value: GlassType; label: string }[] = [
    { value: 'CLEAR_FLOAT', label: 'Clear Float Glass' },
    { value: 'TOUGHENED', label: 'Toughened Glass' },
    { value: 'TEMPERED', label: 'Tempered Glass' },
    { value: 'LAMINATED', label: 'Laminated Glass' },
    { value: 'DOUBLE_GLAZED', label: 'Double Glazed' },
    { value: 'TRIPLE_GLAZED', label: 'Triple Glazed' },
    { value: 'IGU', label: 'Insulated Glass Unit' },
    { value: 'FROSTED', label: 'Frosted Glass' },
    { value: 'TINTED', label: 'Tinted Glass' },
    { value: 'REFLECTIVE', label: 'Reflective Glass' },
    { value: 'LOW_E', label: 'Low-E Glass' },
    { value: 'DECORATIVE', label: 'Decorative Glass' },
    { value: 'PATTERNED', label: 'Patterned Glass' },
    { value: 'CURVED', label: 'Curved Glass' },
  ];

  const shapes: { value: GlassShape; label: string }[] = [
    { value: 'RECTANGULAR', label: 'Rectangular' },
    { value: 'CIRCULAR', label: 'Circular' },
    { value: 'OVAL', label: 'Oval' },
    { value: 'CUSTOM', label: 'Custom Shape' },
  ];

  const edgeTypes: { value: EdgeType; label: string }[] = [
    { value: 'FLAT', label: 'Flat' },
    { value: 'BEVELED', label: 'Beveled' },
    { value: 'POLISHED', label: 'Polished' },
    { value: 'PENCIL', label: 'Pencil' },
    { value: 'OGEE', label: 'Ogee' },
  ];

  const surfaceTreatments: { value: SurfaceTreatment; label: string }[] = [
    { value: 'NONE', label: 'None' },
    { value: 'FROSTED', label: 'Frosted' },
    { value: 'ETCHED', label: 'Etched' },
    { value: 'SILK_SCREEN', label: 'Silk Screen' },
    { value: 'DIGITAL_PRINT', label: 'Digital Print' },
  ];

  return (
    <div className="flex h-screen">
      {/* Left Panel - Design Options */}
      <div className="w-80 border-r bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Design Options</h2>
        
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Glass Type</label>
            <select
              value={configuration.glassType}
              onChange={(e) => setConfiguration({ ...configuration, glassType: e.target.value as GlassType })}
              className="w-full px-3 py-2 border rounded-lg"
            >
              {glassTypes.map((type) => (
                <option key={type.value} value={type.value}>{type.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Shape</label>
            <select
              value={configuration.shape}
              onChange={(e) => setConfiguration({ ...configuration, shape: e.target.value as GlassShape })}
              className="w-full px-3 py-2 border rounded-lg"
            >
              {shapes.map((shape) => (
                <option key={shape.value} value={shape.value}>{shape.label}</option>
              ))}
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
            <div className="flex gap-2">
              <input
                type="color"
                value={configuration.colorHex || '#FFFFFF'}
                onChange={(e) => setConfiguration({ ...configuration, colorHex: e.target.value })}
                className="w-12 h-10 border rounded cursor-pointer"
              />
              <input
                type="text"
                value={configuration.colorHex || '#FFFFFF'}
                onChange={(e) => setConfiguration({ ...configuration, colorHex: e.target.value })}
                className="flex-1 px-3 py-2 border rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Transparency: {Math.round((configuration.transparency || 0) * 100)}%</label>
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
            <label className="block text-sm font-medium text-gray-700 mb-1">Edge Type</label>
            <select
              value={configuration.edgeType || 'FLAT'}
              onChange={(e) => setConfiguration({ ...configuration, edgeType: e.target.value as EdgeType })}
              className="w-full px-3 py-2 border rounded-lg"
            >
              {edgeTypes.map((edge) => (
                <option key={edge.value} value={edge.value}>{edge.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Surface Treatment</label>
            <select
              value={configuration.surfaceTreatment || 'NONE'}
              onChange={(e) => setConfiguration({ ...configuration, surfaceTreatment: e.target.value as SurfaceTreatment })}
              className="w-full px-3 py-2 border rounded-lg"
            >
              {surfaceTreatments.map((treatment) => (
                <option key={treatment.value} value={treatment.value}>{treatment.label}</option>
              ))}
            </select>
          </div>

          <button className="w-full bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700 transition">
            Save Design
          </button>
          <button className="w-full bg-gray-200 text-gray-700 py-2 rounded-lg hover:bg-gray-300 transition">
            Save as Template
          </button>
        </div>
      </div>

      {/* Center Panel - 3D Preview */}
      <div className="flex-1 bg-gray-900 relative">
        <div className="absolute inset-0 flex items-center justify-center text-white">
          <div className="text-center">
            <div className="text-6xl mb-4">🎨</div>
            <p className="text-xl">Glass Design Studio</p>
            <p className="text-gray-400 mt-2">Customize your glass product in real-time</p>
            <div className="mt-6 p-4 bg-gray-800 rounded-lg text-left">
              <p className="font-semibold mb-2">Current Configuration:</p>
              <p className="text-sm">Type: {configuration.glassType}</p>
              <p className="text-sm">Shape: {configuration.shape}</p>
              <p className="text-sm">Size: {configuration.widthMm} x {configuration.heightMm} mm</p>
              <p className="text-sm">Thickness: {configuration.thicknessMm} mm</p>
              <p className="text-sm">Layers: {configuration.numLayers}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel - Layer Structure */}
      <div className="w-72 border-l bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Layer Structure</h2>
        <div className="space-y-2">
          {Array.from({ length: configuration.numLayers || 1 }).map((_, index) => (
            <div key={index} className="bg-white border rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium">Layer {index + 1}</span>
                <span className="text-xs text-gray-500">Glass</span>
              </div>
              <div className="text-sm text-gray-600">
                <p>Thickness: {configuration.thicknessMm} mm</p>
                <p>Material: {configuration.glassType}</p>
              </div>
            </div>
          ))}
          {configuration.numLayers === 2 && (
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium text-blue-700">Air Gap</span>
                <span className="text-xs text-blue-500">Spacer</span>
              </div>
              <div className="text-sm text-blue-600">
                <p>Thickness: 12 mm</p>
                <p>Type: Aluminum Spacer</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
