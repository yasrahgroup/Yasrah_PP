import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Box, ExternalLink, Layers, RotateCw, Search } from 'lucide-react';
import { glass3dApi } from '../api';
import { Glass3DViewer } from '../components/Glass3DViewer';
import type { Glass3dCategory, Glass3dModel, GlassShape, GlassType } from '../types';

function parseModelParametricHints(model: Glass3dModel | null): {
  glassType: GlassType;
  widthMm: number;
  heightMm: number;
  thicknessMm: number;
  shape: GlassShape;
  colorHex: string;
} {
  const defaults = {
    glassType: 'TEMPERED' as GlassType,
    widthMm: 1200,
    heightMm: 1600,
    thicknessMm: 10,
    shape: 'RECTANGULAR' as GlassShape,
    colorHex: '#d4eef7',
  };
  if (!model) return defaults;

  if (model.metadata) {
    try {
      const parsed = JSON.parse(model.metadata) as Record<string, unknown>;
      return {
        glassType: (parsed.glassType as GlassType) || defaults.glassType,
        widthMm: Number(parsed.widthMm) || defaults.widthMm,
        heightMm: Number(parsed.heightMm) || defaults.heightMm,
        thicknessMm: Number(parsed.thicknessMm) || defaults.thicknessMm,
        shape: (parsed.shape as GlassShape) || defaults.shape,
        colorHex: (parsed.colorHex as string) || defaults.colorHex,
      };
    } catch {
      // Fall through to keyword inference
    }
  }

  const label = `${model.name} ${model.code} ${(model.tags || []).join(' ')}`.toUpperCase();
  if (label.includes('TRIPLE')) return { ...defaults, glassType: 'TRIPLE_GLAZED', thicknessMm: 12 };
  if (label.includes('DOUBLE') || label.includes('IGU'))
    return { ...defaults, glassType: 'DOUBLE_GLAZED', thicknessMm: 12 };
  if (label.includes('LAMINAT')) return { ...defaults, glassType: 'LAMINATED', thicknessMm: 11.5 };
  if (label.includes('CURV')) return { ...defaults, glassType: 'CURVED', thicknessMm: 10 };
  if (label.includes('FROST')) return { ...defaults, glassType: 'FROSTED', colorHex: '#edf4f7' };
  if (label.includes('REFLECT'))
    return { ...defaults, glassType: 'REFLECTIVE', colorHex: '#7da0b8' };
  if (label.includes('LOW')) return { ...defaults, glassType: 'LOW_E', colorHex: '#c7e3ee' };
  return defaults;
}

export const ProductCatalogue: React.FC = () => {
  const navigate = useNavigate();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');
  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRotate, setAutoRotate] = useState(false);
  const [activeModelBlob, setActiveModelBlob] = useState<Blob | null>(null);

  const { data: categories = [] } = useQuery<Glass3dCategory[]>({
    queryKey: ['glass3d-categories'],
    queryFn: () => glass3dApi.getCategories(),
    retry: false,
  });

  const { data: models = [], isLoading } = useQuery<Glass3dModel[]>({
    queryKey: ['glass3d-catalogue-models', selectedCategoryId],
    queryFn: () =>
      selectedCategoryId
        ? glass3dApi.getModelsByCategory(selectedCategoryId)
        : glass3dApi.getModels(),
    retry: false,
  });

  const filteredModels = models.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.code.toLowerCase().includes(q) ||
      (m.description || '').toLowerCase().includes(q)
    );
  });

  const selectedModel =
    filteredModels.find((m) => m.id === selectedModelId) || filteredModels[0] || null;

  // Load real uploaded GLB binary if the selected catalogue model has one
  useEffect(() => {
    let active = true;
    setActiveModelBlob(null);
    if (!selectedModel?.id || !selectedModel.modelFilePath) return;

    glass3dApi
      .fetchModelFileBlob(selectedModel.id)
      .then((blob) => {
        if (active && blob && blob.size > 12) {
          setActiveModelBlob(blob);
        }
      })
      .catch(() => {
        if (active) setActiveModelBlob(null);
      });

    return () => {
      active = false;
    };
  }, [selectedModel?.id, selectedModel?.modelFilePath, selectedModel?.version]);

  const hints = parseModelParametricHints(selectedModel);

  return (
    <div className="min-h-screen bg-slate-50 p-4 lg:p-6">
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Glass 3D Product Catalogue</h1>
          <p className="text-xs text-slate-500">
            Browse published architectural glass models and inspect interactive 3D assemblies
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
            />
          </div>
          <select
            value={selectedCategoryId}
            onChange={(e) => setSelectedCategoryId(e.target.value)}
            className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Catalogue List */}
        <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-2 max-h-[calc(100vh-170px)] overflow-y-auto">
          <div className="text-xs font-semibold text-slate-700 pb-2 border-b border-slate-100">
            Catalogue Items ({filteredModels.length})
          </div>
          {isLoading ? (
            <div className="text-xs text-slate-500 py-8 text-center">Loading catalogue...</div>
          ) : filteredModels.length === 0 ? (
            <div className="text-xs text-slate-500 py-8 text-center">
              No glass models match your filter. Upload models in the 3D Model Library.
            </div>
          ) : (
            filteredModels.map((model) => (
              <button
                key={model.id}
                type="button"
                onClick={() => setSelectedModelId(model.id)}
                className={`w-full text-left p-3 rounded-lg border transition-colors ${
                  selectedModel?.id === model.id
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">
                    {model.name}
                  </span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                    {model.modelFilePath ? model.modelFormat || 'GLB' : 'PARAM'}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                  {model.description || model.code}
                </p>
              </button>
            ))
          )}
        </aside>

        {/* Right: Interactive 3D Showcase */}
        <section className="lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Box className="w-4 h-4 text-blue-600" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {selectedModel ? selectedModel.name : 'Architectural Glass Showcase'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {activeModelBlob
                    ? `Uploaded ${selectedModel?.modelFormat || 'GLB'} Asset (${(
                        activeModelBlob.size / 1024
                      ).toFixed(1)} KB)`
                    : `Parametric ${hints.glassType.replace(/_/g, ' ')} • ${hints.widthMm} × ${
                        hints.heightMm
                      } × ${hints.thicknessMm} mm`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                  autoRotate
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" /> 360°
              </button>
              <button
                type="button"
                onClick={() => navigate('/glass3d/structural')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
              >
                <Layers className="w-3.5 h-3.5" /> Inspect Structure
              </button>
              <button
                type="button"
                onClick={() => navigate('/glass3d/configurator')}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700"
              >
                <ExternalLink className="w-3.5 h-3.5" /> Configure Product
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[480px]">
            <Glass3DViewer
              modelBlob={activeModelBlob}
              glassType={hints.glassType}
              widthMm={hints.widthMm}
              heightMm={hints.heightMm}
              thicknessMm={hints.thicknessMm}
              shape={hints.shape}
              colorHex={hints.colorHex}
              autoRotate={autoRotate}
              showDimensions={!activeModelBlob}
              className="rounded-none border-0"
            />
          </div>
        </section>
      </div>
    </div>
  );
};

export default ProductCatalogue;
