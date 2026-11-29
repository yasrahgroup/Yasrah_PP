import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { glass3dApi } from '../api';
import type { Glass3dModel } from '../types';

export default function ModelLibrary() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedModel, setSelectedModel] = useState<Glass3dModel | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);

  const { data: models, isLoading } = useQuery({
    queryKey: ['glass3d-models'],
    queryFn: glass3dApi.getModels,
  });

  const filteredModels = models?.filter(model =>
    model.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    model.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
    model.tags?.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()))
  ) || [];

  return (
    <div className="flex h-screen">
      {/* Left Panel - Model List */}
      <div className="w-96 border-r bg-gray-50 p-4 overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Model Library</h2>
          <button
            onClick={() => setShowUploadModal(true)}
            className="px-3 py-1 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700 transition"
          >
            + Upload
          </button>
        </div>

        <div className="mb-4">
          <input
            type="text"
            placeholder="Search models..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div className="space-y-3">
          {isLoading ? (
            <p className="text-gray-500 text-sm">Loading models...</p>
          ) : filteredModels.length === 0 ? (
            <p className="text-gray-500 text-sm">No models found</p>
          ) : (
            filteredModels.map((model) => (
              <div
                key={model.id}
                onClick={() => setSelectedModel(model)}
                className={`cursor-pointer bg-white border rounded-lg p-3 hover:border-blue-500 transition ${
                  selectedModel?.id === model.id ? 'border-blue-500 bg-blue-50' : ''
                }`}
              >
                <div className="flex gap-3">
                  <div className="w-16 h-16 bg-gray-100 rounded flex items-center justify-center flex-shrink-0">
                    <span className="text-2xl">📦</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{model.name}</p>
                    <p className="text-xs text-gray-500">{model.code}</p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        model.status === 'PUBLISHED' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                      }`}>
                        {model.status}
                      </span>
                      {model.isTemplate && (
                        <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700">Template</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Center Panel - Model Preview */}
      <div className="flex-1 bg-gray-900 relative">
        <div className="absolute inset-0 flex items-center justify-center text-white">
          <div className="text-center">
            {selectedModel ? (
              <>
                <div className="text-6xl mb-4">🎬</div>
                <p className="text-xl">{selectedModel.name}</p>
                <p className="text-gray-400 mt-2">{selectedModel.description}</p>
                
                <div className="mt-6 flex justify-center gap-4">
                  <button className="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700 transition">
                    Full Screen
                  </button>
                  <button className="px-4 py-2 bg-gray-700 rounded-lg hover:bg-gray-600 transition">
                    Rotate 360°
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="text-6xl mb-4">📚</div>
                <p className="text-xl">3D Model Library</p>
                <p className="text-gray-400 mt-2">Select a model to preview</p>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Right Panel - Model Details */}
      <div className="w-80 border-l bg-gray-50 p-4 overflow-y-auto">
        <h2 className="text-lg font-semibold mb-4">Model Details</h2>
        
        {selectedModel ? (
          <div className="space-y-4">
            <div className="bg-white border rounded-lg p-4">
              <h3 className="font-medium mb-2">Basic Information</h3>
              <div className="space-y-2 text-sm">
                <div>
                  <span className="text-gray-600">Name:</span>
                  <p className="font-medium">{selectedModel.name}</p>
                </div>
                <div>
                  <span className="text-gray-600">Code:</span>
                  <p className="font-medium">{selectedModel.code}</p>
                </div>
                <div>
                  <span className="text-gray-600">Status:</span>
                  <p className="font-medium">{selectedModel.status}</p>
                </div>
                <div>
                  <span className="text-gray-600">Version:</span>
                  <p className="font-medium">{selectedModel.version}</p>
                </div>
              </div>
            </div>

            <div className="bg-white border rounded-lg p-4">
              <h3 className="font-medium mb-2">File Information</h3>
              <div className="space-y-2 text-sm">
                <div>
                  <span className="text-gray-600">Format:</span>
                  <p className="font-medium">{selectedModel.modelFormat}</p>
                </div>
                <div>
                  <span className="text-gray-600">File Size:</span>
                  <p className="font-medium">
                    {selectedModel.modelFileSize 
                      ? `${(selectedModel.modelFileSize / 1024 / 1024).toFixed(2)} MB`
                      : 'N/A'}
                  </p>
                </div>
              </div>
            </div>

            {selectedModel.tags && selectedModel.tags.length > 0 && (
              <div className="bg-white border rounded-lg p-4">
                <h3 className="font-medium mb-2">Tags</h3>
                <div className="flex flex-wrap gap-2">
                  {selectedModel.tags.map((tag, index) => (
                    <span key={index} className="px-2 py-1 bg-gray-100 rounded text-sm">
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="bg-white border rounded-lg p-4">
              <h3 className="font-medium mb-2">Actions</h3>
              <div className="space-y-2">
                <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                  ✏️ Edit Model
                </button>
                <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                  📤 Export Model
                </button>
                <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm">
                  📋 Create Copy
                </button>
                {selectedModel.status === 'DRAFT' && (
                  <button className="w-full text-left px-3 py-2 rounded hover:bg-gray-100 text-sm text-green-600">
                    ✅ Publish Model
                  </button>
                )}
                <button className="w-full text-left px-3 py-2 rounded hover:bg-red-50 text-sm text-red-600">
                  🗑️ Delete Model
                </button>
              </div>
            </div>

            <div className="bg-white border rounded-lg p-4">
              <h3 className="font-medium mb-2">Version History</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between items-center">
                  <span className="font-medium">v{selectedModel.version}</span>
                  <span className="text-gray-500">Current</span>
                </div>
                <div className="flex justify-between items-center text-gray-500">
                  <span>v{selectedModel.version - 1}</span>
                  <span>Previous</span>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <p className="text-gray-500 text-sm">Select a model to view details</p>
        )}
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-semibold mb-4">Upload 3D Model</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Model Name</label>
                <input type="text" className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Code</label>
                <input type="text" className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Model File (GLB/glTF)</label>
                <input type="file" accept=".glb,.gltf" className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Thumbnail</label>
                <input type="file" accept="image/*" className="w-full px-3 py-2 border rounded-lg" />
              </div>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowUploadModal(false)}
                  className="flex-1 px-4 py-2 bg-gray-200 rounded-lg hover:bg-gray-300 transition"
                >
                  Cancel
                </button>
                <button className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition">
                  Upload
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
