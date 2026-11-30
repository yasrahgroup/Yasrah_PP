import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  History,
  Maximize2,
  RotateCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAuth } from '../../../platform/authentication/auth-context';
import { hasModulePermission } from '../../../platform/authorization/permissions';
import { glass3dApi } from '../api';
import { Glass3DViewer, type Glass3DViewerHandle } from '../components/Glass3DViewer';
import { downloadBlobFile } from '../engine/glbExporter';
import type { Glass3dModel } from '../types';

export const ModelLibrary: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const viewerRef = useRef<Glass3DViewerHandle>(null);
  const previewContainerRef = useRef<HTMLDivElement>(null);

  const canUpload = hasModulePermission(user?.role, 'glass3d:upload', user?.username);
  const canCreate = hasModulePermission(user?.role, 'glass3d:create', user?.username);
  const canEdit = hasModulePermission(user?.role, 'glass3d:edit', user?.username);
  const canPublish = hasModulePermission(user?.role, 'glass3d:publish', user?.username);
  const canExport = hasModulePermission(user?.role, 'glass3d:export', user?.username);
  const canDelete = canPublish || canEdit;

  const [selectedModelId, setSelectedModelId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'>('ALL');
  const [autoRotate, setAutoRotate] = useState(false);

  // Loaded GLB Blob for currently selected model
  const [loadedModelBlob, setLoadedModelBlob] = useState<Blob | null>(null);
  const [modelLoadState, setModelLoadState] = useState<'idle' | 'loading' | 'loaded' | 'none'>('idle');

  // Upload modal state
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadName, setUploadName] = useState('');
  const [uploadCode, setUploadCode] = useState('');
  const [uploadDescription, setUploadDescription] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadThumb, setUploadThumb] = useState<File | null>(null);
  const [uploadNotes, setUploadNotes] = useState('Initial 3D asset upload');

  // Edit modal state
  const [showEditModal, setShowEditModal] = useState(false);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editNewFile, setEditNewFile] = useState<File | null>(null);

  // Delete confirmation state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  const { data: models = [], isLoading } = useQuery({
    queryKey: ['glass3d-models'],
    queryFn: () => glass3dApi.getModels(),
    retry: false,
  });

  const selectedModel = models.find((m) => m.id === selectedModelId) || models[0] || null;

  const { data: versions = [] } = useQuery({
    queryKey: ['glass3d-model-versions', selectedModel?.id],
    queryFn: () => glass3dApi.getModelVersions(selectedModel!.id),
    enabled: Boolean(selectedModel?.id),
    retry: false,
  });

  // Fetch actual GLB binary from backend whenever selectedModel changes
  useEffect(() => {
    let active = true;
    setLoadedModelBlob(null);

    if (!selectedModel?.id || !selectedModel.modelFilePath) {
      setModelLoadState('none');
      return;
    }

    setModelLoadState('loading');
    glass3dApi
      .fetchModelFileBlob(selectedModel.id)
      .then((blob) => {
        if (!active) return;
        if (blob && blob.size > 12) {
          setLoadedModelBlob(blob);
          setModelLoadState('loaded');
        } else {
          setModelLoadState('none');
        }
      })
      .catch(() => {
        if (!active) return;
        setModelLoadState('none');
      });

    return () => {
      active = false;
    };
  }, [selectedModel?.id, selectedModel?.modelFilePath, selectedModel?.version]);

  const uploadMutation = useMutation({
    mutationFn: async () => {
      if (!uploadName.trim()) throw new Error('Model name is required.');
      if (!uploadFile) throw new Error('Please choose a .glb or .gltf 3D model file.');
      const ext = uploadFile.name.toLowerCase();
      if (!ext.endsWith('.glb') && !ext.endsWith('.gltf')) {
        throw new Error('Only .glb and .gltf files are supported.');
      }

      const created = await glass3dApi.createModel({
        code: uploadCode.trim() || `MDL-${Date.now().toString().slice(-5)}`,
        name: uploadName.trim(),
        description: uploadDescription.trim() || undefined,
        modelFormat: ext.endsWith('.glb') ? 'GLB' : 'GLTF',
        tags: uploadTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });

      return glass3dApi.uploadModelFile(created.id, uploadFile, uploadThumb, uploadNotes);
    },
    onSuccess: (uploaded) => {
      queryClient.invalidateQueries({ queryKey: ['glass3d-models'] });
      setSelectedModelId(uploaded.id);
      setShowUploadModal(false);
      setUploadName('');
      setUploadCode('');
      setUploadDescription('');
      setUploadTags('');
      setUploadFile(null);
      setUploadThumb(null);
      setFeedback({ type: 'success', message: `Uploaded 3D asset "${uploaded.name}" (v${uploaded.version}).` });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err as Error)?.message ||
        'Model upload failed.';
      setFeedback({ type: 'error', message: msg });
    },
  });

  const editMutation = useMutation({
    mutationFn: async () => {
      if (!selectedModel) throw new Error('No model selected.');
      const updated = await glass3dApi.updateModel(selectedModel.id, {
        name: editName.trim() || selectedModel.name,
        description: editDescription.trim(),
        tags: editTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      });
      if (editNewFile) {
        return glass3dApi.uploadModelFile(selectedModel.id, editNewFile, null, 'Uploaded new 3D asset revision');
      }
      return updated;
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['glass3d-models'] });
      queryClient.invalidateQueries({ queryKey: ['glass3d-model-versions', updated.id] });
      setShowEditModal(false);
      setEditNewFile(null);
      setFeedback({ type: 'success', message: `Updated "${updated.name}" (v${updated.version}).` });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to update model.',
      });
    },
  });

  const publishMutation = useMutation({
    mutationFn: (id: string) => glass3dApi.publishModel(id),
    onSuccess: (pub) => {
      queryClient.invalidateQueries({ queryKey: ['glass3d-models'] });
      setFeedback({ type: 'success', message: `Published "${pub.name}" to the Product Catalogue.` });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Publish failed.',
      });
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (model: Glass3dModel) =>
      glass3dApi.createModel({
        code: `${model.code}-COPY-${Date.now().toString().slice(-3)}`,
        name: `${model.name} (Copy)`,
        description: model.description,
        categoryId: model.categoryId,
        modelFormat: model.modelFormat || 'GLB',
        tags: model.tags,
        metadata: model.metadata,
      }),
    onSuccess: (copy) => {
      queryClient.invalidateQueries({ queryKey: ['glass3d-models'] });
      setSelectedModelId(copy.id);
      setFeedback({ type: 'success', message: `Duplicated model as "${copy.name}".` });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Duplicate failed.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => glass3dApi.deleteModel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['glass3d-models'] });
      setSelectedModelId(null);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', message: 'Deleted model from library.' });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Delete failed.',
      });
    },
  });

  const handleExportGlb = async (model: Glass3dModel) => {
    try {
      if (loadedModelBlob) {
        downloadBlobFile(loadedModelBlob, `${model.code || model.id}.glb`);
        return;
      }
      try {
        const blob = await glass3dApi.exportModelAsGlb(model.id);
        downloadBlobFile(blob, `${model.code || model.id}.glb`);
      } catch {
        if (viewerRef.current) {
          const fallbackBlob = await viewerRef.current.exportGlb();
          downloadBlobFile(fallbackBlob, `${model.code || model.id}.glb`);
        }
      }
      setFeedback({ type: 'success', message: `Downloaded GLB asset for "${model.name}".` });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export GLB.',
      });
    }
  };

  const handleFullscreen = () => {
    const el = previewContainerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else if (el.requestFullscreen) {
      void el.requestFullscreen();
    }
  };

  const openEditModal = (model: Glass3dModel) => {
    setEditName(model.name);
    setEditDescription(model.description || '');
    setEditTags((model.tags || []).join(', '));
    setEditNewFile(null);
    setShowEditModal(true);
  };

  const filteredModels = models.filter((m) => {
    const matchesStatus = statusFilter === 'ALL' || m.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchesSearch =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.code.toLowerCase().includes(q) ||
      (m.description || '').toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
  });

  return (
    <div className="min-h-screen bg-slate-50 p-4 lg:p-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">3D Model Asset Library</h1>
          <p className="text-xs text-slate-500">
            Upload, inspect, version, and publish validated GLB / glTF architectural glass models
          </p>
        </div>

        {canUpload && (
          <button
            type="button"
            onClick={() => setShowUploadModal(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            <Upload className="w-4 h-4" /> Upload 3D Model (.GLB/.GLTF)
          </button>
        )}
      </div>

      {feedback && (
        <div
          className={`mb-4 px-4 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          <span>{feedback.message}</span>
          <button type="button" onClick={() => setFeedback(null)} className="underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Asset List */}
        <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 flex flex-col gap-3 max-h-[calc(100vh-180px)]">
          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Search models..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
            >
              <option value="ALL">All</option>
              <option value="PUBLISHED">Published</option>
              <option value="DRAFT">Draft</option>
              <option value="ARCHIVED">Archived</option>
            </select>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2">
            {isLoading ? (
              <div className="text-xs text-slate-500 py-8 text-center">Loading 3D assets...</div>
            ) : filteredModels.length === 0 ? (
              <div className="text-xs text-slate-500 py-8 text-center border border-dashed border-slate-300 rounded-lg">
                No 3D models found. Click <strong>Upload 3D Model</strong> to add a .glb asset.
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
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        model.status === 'PUBLISHED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {model.status}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-1 flex items-center justify-between">
                    <span>
                      {model.code} • v{model.version}
                    </span>
                    <span>
                      {model.modelFileSize
                        ? `${(model.modelFileSize / 1024).toFixed(1)} KB`
                        : 'Parametric'}
                    </span>
                  </div>
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Right: Real Interactive GLB Viewer + Metadata & Actions */}
        <section className="lg:col-span-8 flex flex-col gap-4">
          <div
            ref={previewContainerRef}
            className="bg-white rounded-xl border border-slate-200 overflow-hidden flex flex-col"
          >
            <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  {selectedModel ? selectedModel.name : 'Interactive 3D Preview'}
                </h2>
                <p className="text-[11px] text-slate-500">
                  {modelLoadState === 'loading'
                    ? 'Streaming GLB asset...'
                    : loadedModelBlob
                      ? `Rendering uploaded ${selectedModel?.modelFormat || 'GLB'} binary (${(
                          loadedModelBlob.size / 1024
                        ).toFixed(1)} KB)`
                      : selectedModel
                        ? 'No uploaded binary attached yet — showing parametric glass fallback'
                        : 'Select or upload a 3D model to inspect'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAutoRotate((r) => !r)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border ${
                    autoRotate
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <RotateCw className="w-3.5 h-3.5" /> Rotate 360°
                </button>
                <button
                  type="button"
                  onClick={handleFullscreen}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white text-slate-700 border border-slate-300 hover:bg-slate-50"
                >
                  <Maximize2 className="w-3.5 h-3.5" /> Full Screen
                </button>
              </div>
            </div>

            <div className="h-[420px]">
              <Glass3DViewer
                ref={viewerRef}
                modelBlob={loadedModelBlob}
                autoRotate={autoRotate}
                widthMm={1200}
                heightMm={1600}
                thicknessMm={10}
                glassType="TEMPERED"
                className="rounded-none border-0"
              />
            </div>
          </div>

          {selectedModel && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Actions & Metadata */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900">Model Controls</h3>
                <p className="text-xs text-slate-600">
                  {selectedModel.description || 'No description provided.'}
                </p>
                {selectedModel.tags && selectedModel.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedModel.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-[11px]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 pt-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedModel)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit / New Rev
                    </button>
                  )}
                  {canExport && (
                    <button
                      type="button"
                      onClick={() => handleExportGlb(selectedModel)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-blue-600 text-white rounded-lg hover:bg-blue-700"
                    >
                      <Download className="w-3.5 h-3.5" /> Export GLB
                    </button>
                  )}
                  {canCreate && (
                    <button
                      type="button"
                      disabled={duplicateMutation.isPending}
                      onClick={() => duplicateMutation.mutate(selectedModel)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                    >
                      <Copy className="w-3.5 h-3.5" /> Create Copy
                    </button>
                  )}
                  {canPublish && (
                    <button
                      type="button"
                      disabled={
                        publishMutation.isPending || selectedModel.status === 'PUBLISHED'
                      }
                      onClick={() => publishMutation.mutate(selectedModel.id)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                      {selectedModel.status === 'PUBLISHED' ? 'Published' : 'Publish'}
                    </button>
                  )}
                </div>

                {canCreate && (
                  <button
                    type="button"
                    onClick={() => navigate(`/glass3d/configurator?modelId=${selectedModel.id}`)}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
                  >
                    Configure with this 3D Asset <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}

                {canDelete &&
                  (confirmDeleteId === selectedModel.id ? (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-2 text-xs">
                      <span className="text-red-800 font-medium">Confirm delete?</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => deleteMutation.mutate(selectedModel.id)}
                          className="px-2 py-1 rounded bg-red-600 text-white font-semibold"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedModel.id)}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete Model
                    </button>
                  ))}
              </div>

              {/* Version History */}
              <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-slate-600" />
                  <h3 className="text-sm font-semibold text-slate-900">Version History</h3>
                </div>
                {versions.length === 0 ? (
                  <div className="text-xs text-slate-500">
                    Current revision: v{selectedModel.version}. Upload a .glb revision to track
                    version checksums and change history.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {versions.map((v) => (
                      <div
                        key={v.id}
                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs"
                      >
                        <div className="flex items-center justify-between font-semibold text-slate-900">
                          <span>Version {v.versionNumber}</span>
                          <span className="font-mono text-[10px] text-slate-500">
                            {v.fileSize ? `${(v.fileSize / 1024).toFixed(1)} KB` : ''}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {v.changeNotes || 'Asset revision uploaded'}
                        </div>
                        {v.checksum && (
                          <div className="text-[10px] font-mono text-slate-400 truncate mt-0.5">
                            SHA-256: {v.checksum}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Upload Modal */}
      {showUploadModal && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Upload 3D Glass Model</h3>
              <button type="button" onClick={() => setShowUploadModal(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Model Name *</label>
                <input
                  type="text"
                  value={uploadName}
                  onChange={(e) => setUploadName(e.target.value)}
                  placeholder="e.g., Curtain Wall Mullion Unit"
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Model Code</label>
                <input
                  type="text"
                  value={uploadCode}
                  onChange={(e) => setUploadCode(e.target.value)}
                  placeholder="Auto-generated if blank"
                  className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={uploadDescription}
                  onChange={(e) => setUploadDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Tags (comma-separated)
                </label>
                <input
                  type="text"
                  value={uploadTags}
                  onChange={(e) => setUploadTags(e.target.value)}
                  placeholder="facade, igu, tempered"
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  3D Model File (.glb or .gltf) *
                </label>
                <input
                  type="file"
                  accept=".glb,.gltf"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="w-full text-xs border border-slate-300 rounded-lg p-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Optional Thumbnail (.png/.jpg/.webp)
                </label>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => setUploadThumb(e.target.files?.[0] || null)}
                  className="w-full text-xs border border-slate-300 rounded-lg p-1.5"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Change Notes</label>
                <input
                  type="text"
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUploadModal(false)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={uploadMutation.isPending}
                onClick={() => uploadMutation.mutate()}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {uploadMutation.isPending ? 'Uploading...' : 'Upload & Validate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Metadata / Upload Revision Modal */}
      {showEditModal && selectedModel && (
        <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900">Edit Model &amp; Upload Revision</h3>
              <button type="button" onClick={() => setShowEditModal(false)}>
                <X className="w-4 h-4 text-slate-500" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Name</label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Tags</label>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Replace / Add New GLB Revision (optional)
                </label>
                <input
                  type="file"
                  accept=".glb,.gltf"
                  onChange={(e) => setEditNewFile(e.target.files?.[0] || null)}
                  className="w-full text-xs border border-slate-300 rounded-lg p-1.5"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowEditModal(false)}
                className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={editMutation.isPending}
                onClick={() => editMutation.mutate()}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                {editMutation.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ModelLibrary;
