import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Box } from 'lucide-react';
import { glass3dApi } from '../api';
import Glass3DViewer from '../components/Glass3DViewer';
import LiveStatsPanel from '../components/LiveStatsPanel';
import type { Glass3dModel } from '../types';

interface ModelDimensions {
  width: number;
  height: number;
  thickness: number;
}

function parseModelDimensions(model: Glass3dModel | null): ModelDimensions {
  const fallback: ModelDimensions = { width: 1, height: 1, thickness: 0.006 };
  if (!model?.metadata) return fallback;
  try {
    const meta = JSON.parse(model.metadata) as Record<string, unknown>;
    const num = (v: unknown): number | null => {
      const n = typeof v === 'string' ? Number(v) : typeof v === 'number' ? v : NaN;
      return Number.isFinite(n) && n > 0 ? n : null;
    };
    const widthMm = num(meta.widthMm ?? meta.width_mm ?? meta.width);
    const heightMm = num(meta.heightMm ?? meta.height_mm ?? meta.height);
    const thicknessMm = num(meta.thicknessMm ?? meta.thickness_mm ?? meta.thickness);
    // Values >= 10 are assumed to be millimetres and converted to metres
    const toMeters = (v: number | null, fallbackM: number) =>
      v == null ? fallbackM : v >= 10 ? v / 1000 : v;
    return {
      width: toMeters(widthMm, fallback.width),
      height: toMeters(heightMm, fallback.height),
      thickness: toMeters(thicknessMm, fallback.thickness),
    };
  } catch {
    return fallback;
  }
}

export default function ProductCatalogue() {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [selectedModel, setSelectedModel] = useState<Glass3dModel | null>(null);

  const { data: categories } = useQuery({
    queryKey: ['glass3d-categories'],
    queryFn: glass3dApi.getCategories,
  });

  const { data: models } = useQuery({
    queryKey: ['glass3d-models', selectedCategory],
    queryFn: () => selectedCategory
      ? glass3dApi.getModelsByCategory(selectedCategory)
      : glass3dApi.getModels(),
  });

  const dimensions = parseModelDimensions(selectedModel);
  const thumbnailUrl = selectedModel?.thumbnailPath || selectedModel?.previewImagePath;

  return (
    <div className="flex h-[calc(100vh-8rem)]">
      {/* Left Panel - Categories */}
      <div className="w-64 border-r border-gray-200 bg-gray-50 p-4 overflow-y-auto flex-shrink-0">
        <h2 className="text-lg font-semibold mb-4 text-gray-900">Categories</h2>
        <div className="space-y-2">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`w-full text-left px-3 py-2 rounded-lg text-sm ${
              !selectedCategory ? 'bg-blue-100 text-blue-700 font-medium' : 'text-gray-700 hover:bg-gray-100'
            }`}
          >
            All Products
          </button>
          {categories?.map((category) => (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`w-full text-left px-3 py-2 rounded-lg text-sm ${
                selectedCategory === category.id ? 'bg-blue-100 text-blue-700 font-medium' : 'text-gray-700 hover:bg-gray-100'
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>
      </div>

      {/* Center Panel - 3D Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        <LiveStatsPanel />
        <div className="flex-1 relative bg-gray-900">
          {selectedModel ? (
            <>
              <div className="absolute top-3 left-3 z-10 max-w-md">
                <div className="bg-gray-900/80 backdrop-blur rounded-lg px-3 py-2 border border-gray-700">
                  <p className="text-sm font-semibold text-white">{selectedModel.name}</p>
                  <p className="text-xs text-gray-400">
                    {dimensions.width.toFixed(2)}m × {dimensions.height.toFixed(2)}m × {(dimensions.thickness * 1000).toFixed(1)}mm
                  </p>
                </div>
              </div>
              <Glass3DViewer
                width={dimensions.width}
                height={dimensions.height}
                thickness={dimensions.thickness}
                showGrid
                showMeasurements
                autoRotate={false}
              />
            </>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-gray-400">
              <div className="text-center">
                <Box className="w-16 h-16 mx-auto mb-4 text-gray-600" />
                <p className="text-lg font-medium">3D Glass Product Viewer</p>
                <p className="text-sm mt-1">Select a product from the catalogue to view it in 3D</p>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Panel - Model List */}
        <div className="h-48 border-t border-gray-200 bg-white p-4 overflow-y-auto flex-shrink-0">
          <h3 className="font-semibold mb-3 text-gray-900">Available Models ({models?.length ?? 0})</h3>
          <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-3">
            {models?.map((model) => {
              const thumb = model.thumbnailPath || model.previewImagePath;
              return (
                <button
                  key={model.id}
                  onClick={() => setSelectedModel(model)}
                  className={`text-left border rounded-lg p-2 hover:border-blue-500 transition-colors ${
                    selectedModel?.id === model.id ? 'border-blue-500 bg-blue-50' : 'border-gray-200'
                  }`}
                >
                  <div className="aspect-square bg-gray-100 rounded mb-2 flex items-center justify-center overflow-hidden">
                    {thumb ? (
                      <img src={thumb} alt={model.name} className="w-full h-full object-cover" />
                    ) : (
                      <Box className="w-8 h-8 text-gray-400" />
                    )}
                  </div>
                  <p className="text-xs font-medium text-gray-900 truncate">{model.name}</p>
                  <p className="text-[10px] text-gray-500">{model.status}</p>
                </button>
              );
            })}
            {models && models.length === 0 && (
              <p className="col-span-full text-sm text-gray-500 py-6 text-center">No models in this category.</p>
            )}
          </div>
        </div>
      </div>

      {/* Right Panel - Specifications */}
      <div className="w-80 border-l border-gray-200 bg-gray-50 p-4 overflow-y-auto flex-shrink-0">
        <h2 className="text-lg font-semibold mb-4 text-gray-900">Specifications</h2>
        {selectedModel ? (
          <div className="space-y-4">
            <div>
              <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Name</label>
              <p className="font-semibold text-gray-900 mt-0.5">{selectedModel.name}</p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Code</label>
              <p className="text-sm text-gray-800 mt-0.5">{selectedModel.code}</p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Status</label>
              <p className="inline-block mt-0.5 px-2 py-1 rounded text-xs bg-green-100 text-green-700">
                {selectedModel.status}
              </p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Version</label>
              <p className="text-sm text-gray-800 mt-0.5">v{selectedModel.version}</p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Format</label>
              <p className="text-sm text-gray-800 mt-0.5">{selectedModel.modelFormat}</p>
            </div>
            <div>
              <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Dimensions</label>
              <p className="text-sm text-gray-800 mt-0.5">
                {dimensions.width.toFixed(3)} × {dimensions.height.toFixed(3)} × {(dimensions.thickness * 1000).toFixed(1)} mm
              </p>
            </div>
            {selectedModel.description && (
              <div>
                <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Description</label>
                <p className="text-sm text-gray-700 mt-0.5">{selectedModel.description}</p>
              </div>
            )}
            {thumbnailUrl && (
              <div>
                <label className="text-xs font-medium text-gray-500 uppercase tracking-wide">Preview</label>
                <img src={thumbnailUrl} alt={selectedModel.name} className="mt-1 w-full rounded-lg border border-gray-200" />
              </div>
            )}
          </div>
        ) : (
          <p className="text-gray-500 text-sm">Select a model to view specifications</p>
        )}
      </div>
    </div>
  );
}
