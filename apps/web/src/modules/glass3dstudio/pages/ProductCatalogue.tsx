import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { glass3dApi } from '../api';
import LiveStatsPanel from '../components/LiveStatsPanel';
import type { Glass3dModel } from '../types';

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

  return (
    <div className="flex h-screen">
      {/* Left Panel - Categories */}
      <div className="w-64 border-r bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Categories</h2>
        <div className="space-y-2">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`w-full text-left px-3 py-2 rounded-lg ${
              !selectedCategory ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100'
            }`}
          >
            All Products
          </button>
          {categories?.map((category) => (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={`w-full text-left px-3 py-2 rounded-lg ${
                selectedCategory === category.id ? 'bg-blue-100 text-blue-700' : 'hover:bg-gray-100'
              }`}
            >
              {category.name}
            </button>
          ))}
        </div>
      </div>

      {/* Center Panel - 3D Viewport */}
      <div className="flex-1 flex flex-col">
        <LiveStatsPanel />
        <div className="flex-1 bg-gray-900 relative">
          <div className="absolute inset-0 flex items-center justify-center text-white">
            <div className="text-center">
              <div className="text-6xl mb-4">🧊</div>
              <p className="text-xl">3D Glass Product Viewer</p>
              <p className="text-gray-400 mt-2">Select a product to view in 3D</p>
              {selectedModel && (
                <div className="mt-4 p-4 bg-gray-800 rounded-lg">
                  <p className="font-semibold">{selectedModel.name}</p>
                  <p className="text-sm text-gray-400">{selectedModel.description}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Panel - Model List */}
        <div className="h-48 border-t bg-white p-4 overflow-y-auto">
          <h3 className="font-semibold mb-3">Available Models</h3>
          <div className="grid grid-cols-4 gap-4">
            {models?.map((model) => (
              <div
                key={model.id}
                onClick={() => setSelectedModel(model)}
                className={`cursor-pointer border rounded-lg p-3 hover:border-blue-500 ${
                  selectedModel?.id === model.id ? 'border-blue-500 bg-blue-50' : ''
                }`}
              >
                <div className="aspect-square bg-gray-100 rounded mb-2 flex items-center justify-center">
                  <span className="text-4xl">📦</span>
                </div>
                <p className="text-sm font-medium truncate">{model.name}</p>
                <p className="text-xs text-gray-500">{model.status}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Right Panel - Specifications */}
      <div className="w-80 border-l bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Specifications</h2>
        {selectedModel ? (
          <div className="space-y-4">
            <div>
              <label className="text-sm font-medium text-gray-600">Name</label>
              <p className="font-semibold">{selectedModel.name}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-600">Code</label>
              <p>{selectedModel.code}</p>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-600">Status</label>
              <p className="inline-block px-2 py-1 rounded text-xs bg-green-100 text-green-700">
                {selectedModel.status}
              </p>
            </div>
            <div>
              <label className="text-sm font-medium text-gray-600">Version</label>
              <p>{selectedModel.version}</p>
            </div>
            {selectedModel.description && (
              <div>
                <label className="text-sm font-medium text-gray-600">Description</label>
                <p className="text-sm">{selectedModel.description}</p>
              </div>
            )}
            <div>
              <label className="text-sm font-medium text-gray-600">Format</label>
              <p>{selectedModel.modelFormat}</p>
            </div>
          </div>
        ) : (
          <p className="text-gray-500 text-sm">Select a model to view specifications</p>
        )}
      </div>
    </div>
  );
}
