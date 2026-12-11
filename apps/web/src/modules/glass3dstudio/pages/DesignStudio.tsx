import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Box,
  Camera,
  Copy,
  Download,
  FolderOpen,
  Layers,
  Lock,
  RotateCw,
  Ruler,
  Save,
  Sliders,
} from 'lucide-react';
import { useAuth } from '../../../platform/authentication/auth-context';
import { hasModulePermission } from '../../../platform/authorization/permissions';
import { glass3dApi } from '../api';
import { Glass3DViewer, type Glass3DViewerHandle } from '../components/Glass3DViewer';
import { buildDefaultLayersForConfig, computeSolidStackThicknessMm } from '../engine/glassGeometry';
import { calculateOpticalThermalMetrics, formatDimension } from '../engine/glassOptics';
import { downloadBlobFile } from '../engine/glbExporter';
import type {
  CustomShapePreset,
  EdgeType,
  GasFillType,
  Glass3dConfiguration,
  Glass3dCustomProperties,
  GlassDrillHole,
  GlassShape,
  GlassType,
  InterlayerType,
  MeasurementUnit,
  SpacerMaterial,
  SurfaceTreatment,
  ViewerMode,
} from '../types';

const GLASS_TYPES: Array<{ value: GlassType; label: string }> = [
  { value: 'TEMPERED', label: 'Tempered / Toughened' },
  { value: 'LAMINATED', label: 'Laminated Safety' },
  { value: 'DOUBLE_GLAZED', label: 'Double Glazed (IGU)' },
  { value: 'TRIPLE_GLAZED', label: 'Triple Glazed (IGU)' },
  { value: 'LOW_E', label: 'Low-E Coated' },
  { value: 'REFLECTIVE', label: 'Solar Reflective' },
  { value: 'TINTED', label: 'Body Tinted' },
  { value: 'FROSTED', label: 'Acid-Etched Frosted' },
  { value: 'CURVED', label: 'Curved / Bent Glass' },
  { value: 'PATTERNED', label: 'Patterned / Textured' },
  { value: 'CLEAR_FLOAT', label: 'Clear Float' },
];

const GLASS_SHAPES: Array<{ value: GlassShape; label: string }> = [
  { value: 'RECTANGULAR', label: 'Rectangular' },
  { value: 'CIRCULAR', label: 'Circular' },
  { value: 'OVAL', label: 'Oval / Elliptical' },
  { value: 'CUSTOM', label: 'Custom Profile' },
];

const CUSTOM_PRESETS: Array<{ value: CustomShapePreset; label: string }> = [
  { value: 'ARCH_TOP', label: 'Arch Top' },
  { value: 'NOTCHED_SHOWER', label: 'Notched Shower Panel' },
  { value: 'TRAPEZOID', label: 'Trapezoid' },
  { value: 'L_CUTOUT', label: 'L-Cutout Panel' },
  { value: 'OCTAGON', label: 'Chamfered Octagon' },
];

const EDGE_TYPES: Array<{ value: EdgeType; label: string }> = [
  { value: 'FLAT', label: 'Flat Ground' },
  { value: 'POLISHED', label: 'Flat Polished' },
  { value: 'BEVELED', label: 'Beveled Edge' },
  { value: 'PENCIL', label: 'Pencil Round' },
  { value: 'OGEE', label: 'Ogee Profile' },
];

const SURFACE_TREATMENTS: Array<{ value: SurfaceTreatment; label: string }> = [
  { value: 'NONE', label: 'None (Clear)' },
  { value: 'FROSTED', label: 'Frosted' },
  { value: 'ETCHED', label: 'Acid Etched' },
  { value: 'SILK_SCREEN', label: 'Silk Screen Frit' },
  { value: 'DIGITAL_PRINT', label: 'Ceramic Digital Print' },
];

export const DesignStudio: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const viewerRef = useRef<Glass3DViewerHandle>(null);

  const canCreate = hasModulePermission(user?.role, 'glass3d:create', user?.username);
  const canEdit = hasModulePermission(user?.role, 'glass3d:edit', user?.username);
  const canExport = hasModulePermission(user?.role, 'glass3d:export', user?.username);
  const canManageTemplates =
    hasModulePermission(user?.role, 'glass3d:manage-templates', user?.username) || canCreate;

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingStatus, setEditingStatus] = useState<'DRAFT' | 'APPROVED' | 'ARCHIVED'>('DRAFT');
  const [name, setName] = useState('Architectural Curtain Wall Lite');
  const [code, setCode] = useState(`DES-${Date.now().toString().slice(-5)}`);
  const [glassType, setGlassType] = useState<GlassType>('DOUBLE_GLAZED');
  const [shape, setShape] = useState<GlassShape>('RECTANGULAR');
  const [customShapePreset, setCustomShapePreset] = useState<CustomShapePreset>('ARCH_TOP');
  const [widthMm, setWidthMm] = useState(1200);
  const [heightMm, setHeightMm] = useState(1800);
  const [thicknessMm, setThicknessMm] = useState(12);
  const [cornerRadiusMm, setCornerRadiusMm] = useState(0);
  const [bendRadiusMm, setBendRadiusMm] = useState(1600);
  const [arcAngleDeg, setArcAngleDeg] = useState(45);
  const [edgeType, setEdgeType] = useState<EdgeType>('POLISHED');
  const [surfaceTreatment, setSurfaceTreatment] = useState<SurfaceTreatment>('NONE');
  const [colorHex, setColorHex] = useState('#cce7f2');
  const [transparency, setTransparency] = useState(0.86);
  const [interlayerType, setInterlayerType] = useState<InterlayerType>('PVB');
  const [interlayerThicknessMm, setInterlayerThicknessMm] = useState(1.52);
  const [spacerThicknessMm, setSpacerThicknessMm] = useState(12);
  const [spacerMaterial, setSpacerMaterial] = useState<SpacerMaterial>('WARM_EDGE');
  const [gasFill, setGasFill] = useState<GasFillType>('ARGON');
  const [includeHardwareHoles, setIncludeHardwareHoles] = useState(false);

  // Viewport options
  const [viewMode, setViewMode] = useState<ViewerMode>('assembled');
  const [explosionFactor, setExplosionFactor] = useState(1.0);
  const [showDimensions, setShowDimensions] = useState(true);
  const [unit, setUnit] = useState<MeasurementUnit>('mm');
  const [wireframe, setWireframe] = useState(false);
  const [autoRotate, setAutoRotate] = useState(false);

  const [statusBanner, setStatusBanner] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const { data: savedConfigs = [] } = useQuery({
    queryKey: ['glass3d-configurations'],
    queryFn: () => glass3dApi.getConfigurations(),
    retry: false,
  });

  const drillHoles: GlassDrillHole[] = useMemo(() => {
    if (!includeHardwareHoles) return [];
    const offsetX = Math.max(80, widthMm / 2 - 90);
    const offsetY = Math.max(80, heightMm / 2 - 120);
    return [
      { xMm: -offsetX, yMm: offsetY, diameterMm: 24 },
      { xMm: -offsetX, yMm: -offsetY, diameterMm: 24 },
    ];
  }, [includeHardwareHoles, widthMm, heightMm]);

  const engineeringParams = useMemo(
    () => ({
      widthMm,
      heightMm,
      thicknessMm,
      glassType,
      shape,
      cornerRadiusMm,
      edgeType,
      surfaceTreatment,
      colorHex,
      transparency,
      interlayerType,
      interlayerThicknessMm,
      spacerThicknessMm,
      spacerMaterial,
      gasFill,
      bendRadiusMm: glassType === 'CURVED' ? bendRadiusMm : undefined,
      arcAngleDeg: glassType === 'CURVED' ? arcAngleDeg : undefined,
      customShapePreset: shape === 'CUSTOM' ? customShapePreset : undefined,
      drillHoles,
    }),
    [
      widthMm,
      heightMm,
      thicknessMm,
      glassType,
      shape,
      cornerRadiusMm,
      edgeType,
      surfaceTreatment,
      colorHex,
      transparency,
      interlayerType,
      interlayerThicknessMm,
      spacerThicknessMm,
      spacerMaterial,
      gasFill,
      bendRadiusMm,
      arcAngleDeg,
      customShapePreset,
      drillHoles,
    ]
  );

  const resolvedLayers = useMemo(
    () => buildDefaultLayersForConfig(engineeringParams),
    [engineeringParams]
  );

  const metrics = useMemo(
    () => calculateOpticalThermalMetrics(engineeringParams, resolvedLayers),
    [engineeringParams, resolvedLayers]
  );

  const buildConfigurationPayload = (isTemplate: boolean): Partial<Glass3dConfiguration> => {
    const solidStackThicknessMm = computeSolidStackThicknessMm(resolvedLayers);
    const customProps: Glass3dCustomProperties & { glassThicknessMm?: number } = {
      bendRadiusMm: glassType === 'CURVED' ? bendRadiusMm : undefined,
      arcAngleDeg: glassType === 'CURVED' ? arcAngleDeg : undefined,
      customShapePreset: shape === 'CUSTOM' ? customShapePreset : undefined,
      drillHoles,
      interlayerThicknessMm,
      spacerMaterial,
      gasFill,
      unit,
      solidStackThicknessMm,
    };

    return {
      code: code.trim() || `DES-${Date.now().toString().slice(-6)}`,
      name: name.trim() || 'Untitled Glass Design',
      glassType,
      widthMm,
      heightMm,
      thicknessMm: solidStackThicknessMm,
      numLayers: resolvedLayers.length,
      colorHex,
      transparency,
      shape,
      cornerRadiusMm,
      edgeType,
      surfaceTreatment,
      interlayerType,
      spacerThicknessMm,
      customProperties: JSON.stringify(customProps),
      isTemplate,
      layers: resolvedLayers.map((l) => ({
        layerSequence: l.layerSequence,
        layerType: l.layerType,
        thicknessMm: l.thicknessMm,
        glassType: l.glassType,
        colorHex: l.colorHex,
        transparency: l.transparency,
        properties: JSON.stringify({
          label: l.label,
          spacerMaterial: l.spacerMaterial,
          gasFill: l.gasFill,
          interlayerType: l.interlayerType,
        }),
      })),
    };
  };

  const saveMutation = useMutation({
    mutationFn: async (isTemplate: boolean) => {
      const payload = buildConfigurationPayload(isTemplate);
      if (editingId && !isTemplate && editingStatus !== 'APPROVED') {
        return glass3dApi.updateConfiguration(editingId, payload);
      }
      return glass3dApi.createConfiguration(payload);
    },
    onSuccess: (saved, isTemplate) => {
      setEditingId(saved.id);
      setEditingStatus(saved.status);
      setCode(saved.code);
      queryClient.invalidateQueries({ queryKey: ['glass3d-configurations'] });
      setStatusBanner({
        type: 'success',
        message: isTemplate
          ? `Saved template "${saved.name}" (${saved.code})`
          : `Saved design "${saved.name}" (${saved.code})`,
      });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { detail?: string; message?: string } } })?.response?.data
          ?.detail ||
        (err as Error)?.message ||
        'Could not save design to backend';
      setStatusBanner({ type: 'error', message: msg });
    },
  });

  const cloneMutation = useMutation({
    mutationFn: async () => {
      if (!editingId) throw new Error('Select a saved design to clone.');
      return glass3dApi.cloneConfiguration(editingId);
    },
    onSuccess: (cloned) => {
      handleLoadConfiguration(cloned);
      queryClient.invalidateQueries({ queryKey: ['glass3d-configurations'] });
      setStatusBanner({
        type: 'success',
        message: `Cloned approved design into editable draft "${cloned.code}".`,
      });
    },
    onError: (err: unknown) => {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err as Error)?.message ||
        'Failed to clone design.';
      setStatusBanner({ type: 'error', message: msg });
    },
  });

  const handleLoadConfiguration = (cfg: Glass3dConfiguration) => {
    setEditingId(cfg.id);
    setEditingStatus(cfg.status);
    setName(cfg.name);
    setCode(cfg.code);
    if (cfg.glassType) setGlassType(cfg.glassType as GlassType);
    if (cfg.widthMm) setWidthMm(Number(cfg.widthMm));
    if (cfg.heightMm) setHeightMm(Number(cfg.heightMm));

    let parsedProps: (Glass3dCustomProperties & { glassThicknessMm?: number }) | null = null;
    if (cfg.customProperties) {
      try {
        parsedProps = JSON.parse(cfg.customProperties) as Glass3dCustomProperties & {
          glassThicknessMm?: number;
        };
      } catch {
        parsedProps = null;
      }
    }

    // The nominal thickness contract includes glass and interlayers, excluding cavities.
    const persistedSolidStackThickness =
      cfg.layers && cfg.layers.length > 0
        ? computeSolidStackThicknessMm(cfg.layers)
        : 0;
    if (persistedSolidStackThickness > 0) {
      setThicknessMm(persistedSolidStackThickness);
    } else if (parsedProps?.solidStackThicknessMm && parsedProps.solidStackThicknessMm > 0) {
      setThicknessMm(Number(parsedProps.solidStackThicknessMm));
    } else if (parsedProps?.glassThicknessMm && parsedProps.glassThicknessMm > 0) {
      setThicknessMm(Number(parsedProps.glassThicknessMm));
    } else if (cfg.thicknessMm) {
      const total = Number(cfg.thicknessMm);
      const spacer = Number(cfg.spacerThicknessMm || 12);
      const il = Number(parsedProps?.interlayerThicknessMm || 1.52);
      if (cfg.glassType === 'DOUBLE_GLAZED' || cfg.glassType === 'IGU') {
        setThicknessMm(Number((total - spacer).toFixed(2)));
      } else if (cfg.glassType === 'TRIPLE_GLAZED') {
        setThicknessMm(Number((total - 2 * spacer).toFixed(2)));
      } else if (cfg.glassType === 'LAMINATED') {
        setThicknessMm(total - il);
      } else {
        setThicknessMm(total);
      }
    }

    if (cfg.shape) setShape(cfg.shape);
    setCornerRadiusMm(Number(cfg.cornerRadiusMm || 0));
    if (cfg.edgeType) setEdgeType(cfg.edgeType as EdgeType);
    if (cfg.surfaceTreatment) setSurfaceTreatment(cfg.surfaceTreatment as SurfaceTreatment);
    if (cfg.colorHex) setColorHex(cfg.colorHex);
    if (cfg.transparency != null) setTransparency(Number(cfg.transparency));
    if (cfg.interlayerType) setInterlayerType(cfg.interlayerType as InterlayerType);
    if (cfg.spacerThicknessMm) setSpacerThicknessMm(Number(cfg.spacerThicknessMm));

    if (parsedProps) {
      if (parsedProps.bendRadiusMm) setBendRadiusMm(parsedProps.bendRadiusMm);
      if (parsedProps.arcAngleDeg) setArcAngleDeg(parsedProps.arcAngleDeg);
      if (parsedProps.customShapePreset) setCustomShapePreset(parsedProps.customShapePreset);
      if (parsedProps.interlayerThicknessMm) {
        setInterlayerThicknessMm(parsedProps.interlayerThicknessMm);
      }
      if (parsedProps.spacerMaterial) setSpacerMaterial(parsedProps.spacerMaterial);
      if (parsedProps.gasFill) setGasFill(parsedProps.gasFill);
      if (parsedProps.unit) setUnit(parsedProps.unit);
      setIncludeHardwareHoles(
        Boolean(parsedProps.drillHoles && parsedProps.drillHoles.length > 0)
      );
    } else {
      setIncludeHardwareHoles(false);
    }
    setStatusBanner({ type: 'success', message: `Loaded design "${cfg.name}"` });
  };

  const handleExportGlb = async () => {
    try {
      if (!viewerRef.current) return;
      const blob = await viewerRef.current.exportGlb();
      downloadBlobFile(blob, `${code || 'glass-design'}.glb`);
      setStatusBanner({ type: 'success', message: `Exported client 3D model ${code}.glb` });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export GLB',
      });
    }
  };

  const handleExportBackendGlb = async () => {
    try {
      if (!editingId) {
        setStatusBanner({
          type: 'error',
          message: 'Save the design first to generate the server-side parametric GLB export.',
        });
        return;
      }
      const blob = await glass3dApi.exportConfigurationAsGlb(editingId);
      downloadBlobFile(blob, `${code || editingId}-server.glb`);
      setStatusBanner({
        type: 'success',
        message: `Downloaded backend parametric GLB (${code}-server.glb)`,
      });
    } catch (err) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err as Error)?.message ||
        'Failed to download backend GLB';
      setStatusBanner({ type: 'error', message: msg });
    }
  };

  const handleExportPng = () => {
    const dataUrl = viewerRef.current?.captureSnapshot();
    if (!dataUrl) {
      setStatusBanner({ type: 'error', message: 'Viewport snapshot unavailable' });
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${code || 'glass-design'}-preview.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const isMultiLayerIGU =
    glassType === 'DOUBLE_GLAZED' || glassType === 'TRIPLE_GLAZED' || glassType === 'IGU';
  const isApproved = editingStatus === 'APPROVED';

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Studio Action Bar */}
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Glass 3D Design Studio</h1>
          <p className="text-xs text-slate-500">
            Parametric engineering CAD modeling with optical &amp; thermal glazing calculation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Load saved design"
            value={editingId || ''}
            onChange={(e) => {
              const found = savedConfigs.find((c) => c.id === e.target.value);
              if (found) handleLoadConfiguration(found);
            }}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-700"
          >
            <option value="">
              Load Saved Design ({savedConfigs.length})
            </option>
            {savedConfigs.map((cfg) => (
              <option key={cfg.id} value={cfg.id}>
                {cfg.code} — {cfg.name} ({cfg.status})
              </option>
            ))}
          </select>

          {canExport && (
            <>
              <button
                type="button"
                onClick={handleExportPng}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Camera className="w-3.5 h-3.5" /> PNG
              </button>

              <button
                type="button"
                onClick={handleExportGlb}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                <Download className="w-3.5 h-3.5" /> Client GLB
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={handleExportBackendGlb}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> Server GLB
                </button>
              )}
            </>
          )}

          {editingId && (
            <>
              <button
                type="button"
                onClick={() => navigate(`/glass3d/configurator?configId=${editingId}`)}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100"
              >
                Configure &amp; Approve <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => navigate(`/glass3d/structural?configId=${editingId}`)}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
              >
                Inspect Stack <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {canManageTemplates && (
            <button
              type="button"
              disabled={saveMutation.isPending}
              onClick={() => saveMutation.mutate(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 disabled:opacity-50"
            >
              <FolderOpen className="w-3.5 h-3.5" /> Save Template
            </button>
          )}

          {isApproved ? (
            canCreate && (
              <button
                type="button"
                disabled={cloneMutation.isPending}
                onClick={() => cloneMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              >
                <Copy className="w-3.5 h-3.5" /> Clone Draft Revision
              </button>
            )
          ) : (
            ((editingId && canEdit) || (!editingId && canCreate)) && (
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => saveMutation.mutate(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />{' '}
                {saveMutation.isPending ? 'Saving...' : editingId ? 'Update Design' : 'Save Design'}
              </button>
            )
          )}
        </div>
      </header>

      {isApproved && (
        <div className="px-6 py-2 text-xs font-medium bg-amber-50 text-amber-900 border-b border-amber-200 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            Loaded design is <strong>APPROVED</strong> and immutable. Click{' '}
            <strong>Clone Draft Revision</strong> to create an editable revision.
          </span>
        </div>
      )}

      {statusBanner && (
        <div
          className={`px-6 py-2 text-xs font-medium flex items-center justify-between border-b ${
            statusBanner.type === 'success'
              ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
              : 'bg-red-50 text-red-900 border-red-200'
          }`}
        >
          <span>{statusBanner.message}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="underline text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main 3-Column Engineering Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4">
        {/* Left Controls Panel */}
        <aside className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-140px)]">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Sliders className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">Parametric Controls</h2>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Design Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">Design Code</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Glass Product Type</label>
            <select
              value={glassType}
              onChange={(e) => setGlassType(e.target.value as GlassType)}
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
            >
              {GLASS_TYPES.map((g) => (
                <option key={g.value} value={g.value}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Shape</label>
              <select
                value={shape}
                onChange={(e) => setShape(e.target.value as GlassShape)}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              >
                {GLASS_SHAPES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Display Unit</label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              >
                <option value="mm">Millimeters (mm)</option>
                <option value="cm">Centimeters (cm)</option>
                <option value="in">Inches (in)</option>
                <option value="m">Meters (m)</option>
              </select>
            </div>
          </div>

          {shape === 'CUSTOM' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Custom Architectural Profile
              </label>
              <select
                value={customShapePreset}
                onChange={(e) => setCustomShapePreset(e.target.value as CustomShapePreset)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
              >
                {CUSTOM_PRESETS.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Dimensions */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Width (mm)</label>
              <input
                type="number"
                min={150}
                max={6000}
                value={widthMm}
                onChange={(e) => setWidthMm(Math.max(150, Number(e.target.value) || 150))}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Height (mm)</label>
              <input
                type="number"
                min={150}
                max={6000}
                value={heightMm}
                onChange={(e) => setHeightMm(Math.max(150, Number(e.target.value) || 150))}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isMultiLayerIGU ? 'Solid Stack (glass + interlayer; excludes cavities)' : 'Thickness (mm)'}
              </label>
              <input
                type="number"
                min={3}
                max={60}
                step={0.5}
                value={thicknessMm}
                onChange={(e) => {
                  if (e.currentTarget.validity.valid) setThicknessMm(Number(e.target.value));
                }}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          {shape === 'RECTANGULAR' && (
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Corner Radius</span>
                <span className="font-mono text-slate-600">{cornerRadiusMm} mm</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.min(250, Math.floor(Math.min(widthMm, heightMm) / 2))}
                value={cornerRadiusMm}
                onChange={(e) => setCornerRadiusMm(Number(e.target.value))}
                className="w-full"
              />
            </div>
          )}

          {glassType === 'CURVED' && (
            <div className="p-3 bg-sky-50 border border-sky-200 rounded-lg space-y-2">
              <div className="text-xs font-semibold text-sky-900">Cylindrical Bend Parameters</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-sky-800 mb-0.5">Bend Radius (mm)</label>
                  <input
                    type="number"
                    min={400}
                    max={8000}
                    value={bendRadiusMm}
                    onChange={(e) => {
                      if (e.currentTarget.validity.valid) setBendRadiusMm(Number(e.target.value));
                    }}
                    className="w-full px-2 py-1 text-xs border border-sky-300 rounded bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-sky-800 mb-0.5">Arc Angle (°)</label>
                  <input
                    type="number"
                    min={10}
                    max={150}
                    value={arcAngleDeg}
                    onChange={(e) => {
                      if (e.currentTarget.validity.valid) setArcAngleDeg(Number(e.target.value));
                    }}
                    className="w-full px-2 py-1 text-xs border border-sky-300 rounded bg-white"
                  />
                </div>
              </div>
            </div>
          )}

          {glassType === 'LAMINATED' && (
            <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg space-y-2">
              <div className="text-xs font-semibold text-indigo-900">Lamination Interlayer</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-indigo-800 mb-0.5">Interlayer</label>
                  <select
                    value={interlayerType}
                    onChange={(e) => setInterlayerType(e.target.value as InterlayerType)}
                    className="w-full px-2 py-1 text-xs border border-indigo-300 rounded bg-white"
                  >
                    <option value="PVB">PVB</option>
                    <option value="SGP">SentryGlas (SGP)</option>
                    <option value="EVA">EVA</option>
                    <option value="ACOUSTIC_PVB">Acoustic PVB</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-indigo-800 mb-0.5">Thickness (mm)</label>
                  <select
                    value={interlayerThicknessMm}
                    onChange={(e) => setInterlayerThicknessMm(Number(e.target.value))}
                    className="w-full px-2 py-1 text-xs border border-indigo-300 rounded bg-white"
                  >
                    <option value={0.38}>0.38 mm</option>
                    <option value={0.76}>0.76 mm</option>
                    <option value={1.52}>1.52 mm</option>
                    <option value={2.28}>2.28 mm</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {isMultiLayerIGU && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg space-y-2">
              <div className="text-xs font-semibold text-emerald-900">IGU Cavity &amp; Spacer</div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-emerald-800 mb-0.5">Cavity (mm)</label>
                  <select
                    value={spacerThicknessMm}
                    onChange={(e) => setSpacerThicknessMm(Number(e.target.value))}
                    className="w-full px-1.5 py-1 text-xs border border-emerald-300 rounded bg-white"
                  >
                    <option value={6}>6 mm</option>
                    <option value={9}>9 mm</option>
                    <option value={12}>12 mm</option>
                    <option value={16}>16 mm</option>
                    <option value={20}>20 mm</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-emerald-800 mb-0.5">Spacer</label>
                  <select
                    value={spacerMaterial}
                    onChange={(e) => setSpacerMaterial(e.target.value as SpacerMaterial)}
                    className="w-full px-1.5 py-1 text-xs border border-emerald-300 rounded bg-white"
                  >
                    <option value="ALUMINUM">Aluminum</option>
                    <option value="WARM_EDGE">Warm Edge</option>
                    <option value="STAINLESS_STEEL">Stainless</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-emerald-800 mb-0.5">Gas Fill</label>
                  <select
                    value={gasFill}
                    onChange={(e) => setGasFill(e.target.value as GasFillType)}
                    className="w-full px-1.5 py-1 text-xs border border-emerald-300 rounded bg-white"
                  >
                    <option value="ARGON">Argon</option>
                    <option value="AIR">Air</option>
                    <option value="KRYPTON">Krypton</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Edge Profile</label>
              <select
                value={edgeType}
                onChange={(e) => setEdgeType(e.target.value as EdgeType)}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              >
                {EDGE_TYPES.map((e) => (
                  <option key={e.value} value={e.value}>
                    {e.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Surface</label>
              <select
                value={surfaceTreatment}
                onChange={(e) => setSurfaceTreatment(e.target.value as SurfaceTreatment)}
                className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
              >
                {SURFACE_TREATMENTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Glass Tint</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="w-8 h-8 rounded border border-slate-300 cursor-pointer"
                />
                <span className="text-xs font-mono text-slate-600">{colorHex}</span>
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-700">Clarity</span>
                <span className="font-mono text-slate-600">{Math.round(transparency * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={0.95}
                step={0.01}
                value={transparency}
                onChange={(e) => setTransparency(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={includeHardwareHoles}
              onChange={(e) => setIncludeHardwareHoles(e.target.checked)}
              className="rounded border-slate-300"
            />
            <span>Include 2× Ø24mm hardware hinge drill holes</span>
          </label>
        </aside>

        {/* Center Live 3D Engineering Viewport */}
        <section className="lg:col-span-6 flex flex-col gap-3">
          {/* Viewport Mode Bar */}
          <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(
                [
                  ['assembled', 'Assembled'],
                  ['exploded', 'Exploded'],
                  ['cross-section', 'Cross-Section'],
                ] as Array<[ViewerMode, string]>
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
                    viewMode === m
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {viewMode === 'exploded' && (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>Gap</span>
                <input
                  type="range"
                  min={0.2}
                  max={1.8}
                  step={0.1}
                  value={explosionFactor}
                  onChange={(e) => setExplosionFactor(Number(e.target.value))}
                  className="w-20"
                />
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowDimensions((d) => !d)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                  showDimensions
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" /> Dims
              </button>
              <button
                type="button"
                onClick={() => setWireframe((w) => !w)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                  wireframe
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <Box className="w-3.5 h-3.5" /> Wire
              </button>
              <button
                type="button"
                onClick={() => setAutoRotate((r) => !r)}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border ${
                  autoRotate
                    ? 'bg-blue-50 border-blue-300 text-blue-700'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" /> 360°
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-[480px]">
            <Glass3DViewer
              ref={viewerRef}
              {...engineeringParams}
              layers={resolvedLayers}
              viewMode={viewMode}
              explosionFactor={explosionFactor}
              showDimensions={showDimensions}
              unit={unit}
              wireframe={wireframe}
              autoRotate={autoRotate}
            />
          </div>
        </section>

        {/* Right Engineering Stack & Optical Properties Panel */}
        <aside className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-4 overflow-y-auto max-h-[calc(100vh-140px)]">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Layers className="w-4 h-4 text-emerald-600" />
            <h2 className="text-sm font-semibold text-slate-900">Engineering Stack &amp; Optics</h2>
          </div>

          {/* Exact Geometric & Nominal Mass Section */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
              Exact Geometry &amp; Nominal Mass
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] uppercase text-slate-500">Total Thickness</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {formatDimension(metrics.totalThicknessMm, unit)}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] uppercase text-slate-500">Net Surface Area</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {metrics.areaM2.toFixed(3)} m²
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] uppercase text-slate-500">Nominal Mass</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">{metrics.weightKg} kg</div>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[10px] uppercase text-slate-500">Perimeter</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {metrics.perimeterM.toFixed(2)} m
                </div>
              </div>
            </div>
          </div>

          {/* Preliminary Analytical Estimates (Non-Certified) */}
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 mb-1.5">
              Preliminary Analytical Estimates (Non-Certified)
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-200">
                <div className="text-[10px] uppercase text-slate-500">Est. U-Value (1D)</div>
                <div className="text-sm font-bold text-blue-700 mt-0.5">
                  ~{metrics.uValueWm2K} W/m²K
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-200">
                <div className="text-[10px] uppercase text-slate-500">Est. SHGC / g-Value</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">~{metrics.shgc}</div>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-200">
                <div className="text-[10px] uppercase text-slate-500">Est. Visible Light</div>
                <div className="text-sm font-bold text-emerald-700 mt-0.5">
                  ~{metrics.visibleTransmittancePct}%
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-200">
                <div className="text-[10px] uppercase text-slate-500">Est. Reflectance</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  ~{metrics.reflectancePct}%
                </div>
              </div>
            </div>
            <p className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] leading-snug text-amber-900">
              {metrics.estimateDisclaimer}
            </p>
          </div>

          {/* Layer Breakdown */}
          <div>
            <div className="text-xs font-semibold text-slate-800 mb-2">
              Assembly Layers ({resolvedLayers.length})
            </div>
            <div className="space-y-2">
              {resolvedLayers.map((layer) => (
                <div
                  key={layer.layerSequence}
                  className="p-2.5 rounded-lg border border-slate-200 bg-slate-50 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      L{layer.layerSequence}: {layer.label || layer.layerType}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {layer.layerType}
                      {layer.glassType ? ` • ${layer.glassType}` : ''}
                      {layer.interlayerType ? ` • ${layer.interlayerType}` : ''}
                      {layer.gasFill ? ` • ${layer.gasFill}` : ''}
                    </div>
                  </div>
                  <span className="text-xs font-mono font-semibold text-slate-800 shrink-0">
                    {formatDimension(layer.thicknessMm, unit)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="text-[11px] text-slate-500 border-t border-slate-100 pt-3 space-y-1">
            <div>Est. Acoustic Attenuation (Non-Certified): Rw ≈ {metrics.acousticRwDb} dB</div>
            <div>Refractive Index (Soda-Lime): n = {metrics.refractiveIndex}</div>
            <div>Specific Mass: {metrics.weightPerM2Kg} kg/m²</div>
            {metrics.validDrillHoleCount > 0 && (
              <div>Valid Hardware Drill Holes: {metrics.validDrillHoleCount}</div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};

export default DesignStudio;
