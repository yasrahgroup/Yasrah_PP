import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Lock,
  Save,
} from 'lucide-react';
import { customersApi, productsApi, salesApi } from '@/shared/api/endpoints';
import { useAuth } from '../../../platform/authentication/auth-context';
import { hasModulePermission } from '../../../platform/authorization/permissions';
import { glass3dApi } from '../api';
import { Glass3DViewer, type Glass3DViewerHandle } from '../components/Glass3DViewer';
import { buildDefaultLayersForConfig, computeSolidStackThicknessMm } from '../engine/glassGeometry';
import { calculateOpticalThermalMetrics } from '../engine/glassOptics';
import { downloadBlobFile } from '../engine/glbExporter';
import { generateTemplatedDownload, TemplateUnavailableError } from '../../../shared/templates';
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

export const GlassConfigurator: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const viewerRef = useRef<Glass3DViewerHandle>(null);

  const canCreate = hasModulePermission(user?.role, 'glass3d:create', user?.username);
  const canEdit = hasModulePermission(user?.role, 'glass3d:edit', user?.username);
  const canApprove = hasModulePermission(user?.role, 'glass3d:approve', user?.username);
  const canExport = hasModulePermission(user?.role, 'glass3d:export', user?.username);
  const canManageTemplates =
    hasModulePermission(user?.role, 'glass3d:manage-templates', user?.username) || canCreate;

  const [selectedConfigId, setSelectedConfigId] = useState<string | null>(null);
  const [configStatus, setConfigStatus] = useState<'DRAFT' | 'APPROVED' | 'ARCHIVED'>('DRAFT');
  const [code, setCode] = useState(`CFG-${Date.now().toString().slice(-5)}`);
  const [name, setName] = useState('Commercial Double-Glazed Facade Panel');
  const [description, setDescription] = useState('');
  const [glassType, setGlassType] = useState<GlassType>('DOUBLE_GLAZED');
  const [widthMm, setWidthMm] = useState(1200);
  const [heightMm, setHeightMm] = useState(1800);
  const [thicknessMm, setThicknessMm] = useState(12);
  const [shape, setShape] = useState<GlassShape>('RECTANGULAR');
  const [customShapePreset, setCustomShapePreset] = useState<CustomShapePreset>('ARCH_TOP');
  const [cornerRadiusMm, setCornerRadiusMm] = useState(0);
  const [bendRadiusMm, setBendRadiusMm] = useState(1600);
  const [arcAngleDeg, setArcAngleDeg] = useState(45);
  const [edgeType, setEdgeType] = useState<EdgeType>('POLISHED');
  const [surfaceTreatment, setSurfaceTreatment] = useState<SurfaceTreatment>('NONE');
  const [interlayerType, setInterlayerType] = useState<InterlayerType>('PVB');
  const [interlayerThicknessMm, setInterlayerThicknessMm] = useState(1.52);
  const [spacerThicknessMm, setSpacerThicknessMm] = useState(12);
  const [spacerMaterial, setSpacerMaterial] = useState<SpacerMaterial>('ALUMINUM');
  const [gasFill, setGasFill] = useState<GasFillType>('ARGON');
  const [drillHoles, setDrillHoles] = useState<GlassDrillHole[]>([]);
  const [colorHex, setColorHex] = useState('#cce7f2');
  const [transparency, setTransparency] = useState(0.86);
  const [unit, setUnit] = useState<MeasurementUnit>('mm');
  const [viewMode, setViewMode] = useState<ViewerMode>('assembled');

  // ERP Associations & 3D Library Model Link (wired to real backend APIs)
  const [modelId, setModelId] = useState('');
  const [productId, setProductId] = useState('');
  const [quotationId, setQuotationId] = useState('');
  const [customerId, setCustomerId] = useState('');

  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null
  );

  // Fetch saved configurations, 3D models, and live ERP reference lists
  const { data: configurations = [] } = useQuery({
    queryKey: ['glass3d-configurations'],
    queryFn: () => glass3dApi.getConfigurations(),
    retry: false,
  });

  const { data: libraryModels = [] } = useQuery({
    queryKey: ['glass3d-models'],
    queryFn: () => glass3dApi.getModels(),
    retry: false,
  });

  const { data: products = [] } = useQuery({
    queryKey: ['erp-products-picker'],
    queryFn: () => productsApi.list(),
    retry: false,
  });

  const { data: customers = [] } = useQuery({
    queryKey: ['erp-customers-picker'],
    queryFn: () => customersApi.list(),
    retry: false,
  });

  const { data: quotations = [] } = useQuery({
    queryKey: ['erp-quotations-picker'],
    queryFn: () => salesApi.listQuotations(),
    retry: false,
  });

  const isApproved = configStatus === 'APPROVED';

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
      interlayerType,
      interlayerThicknessMm,
      spacerThicknessMm,
      spacerMaterial,
      gasFill,
      bendRadiusMm: glassType === 'CURVED' ? bendRadiusMm : undefined,
      arcAngleDeg: glassType === 'CURVED' ? arcAngleDeg : undefined,
      customShapePreset: shape === 'CUSTOM' ? customShapePreset : undefined,
      drillHoles,
      colorHex,
      transparency,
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
      interlayerType,
      interlayerThicknessMm,
      spacerThicknessMm,
      spacerMaterial,
      gasFill,
      bendRadiusMm,
      arcAngleDeg,
      customShapePreset,
      drillHoles,
      colorHex,
      transparency,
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

  const validate = (): boolean => {
    const errors: string[] = [];
    if (!name.trim()) errors.push('Configuration name is required.');
    if (!code.trim()) errors.push('Configuration code is required.');
    if (widthMm < 150 || widthMm > 6000) errors.push('Width must be between 150 mm and 6000 mm.');
    if (heightMm < 150 || heightMm > 6000) errors.push('Height must be between 150 mm and 6000 mm.');
    if (thicknessMm < 3 || thicknessMm > 60) errors.push('Glass thickness sum must be between 3 mm and 60 mm.');
    if (cornerRadiusMm < 0 || cornerRadiusMm > Math.min(widthMm, heightMm) / 2) {
      errors.push('Corner radius cannot exceed half the smallest dimension.');
    }
    setValidationErrors(errors);
    return errors.length === 0;
  };

  const buildPayload = (isTemplate: boolean): Partial<Glass3dConfiguration> => {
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
      code: code.trim(),
      name: name.trim(),
      description: description.trim() || undefined,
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
      modelId: modelId || undefined,
      productId: productId || undefined,
      quotationId: quotationId || undefined,
      customerId: customerId || undefined,
      isTemplate,
      customProperties: JSON.stringify(customProps),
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
      const payload = buildPayload(isTemplate);
      if (selectedConfigId && !isTemplate && !isApproved) {
        return glass3dApi.updateConfiguration(selectedConfigId, payload);
      }
      return glass3dApi.createConfiguration(payload);
    },
    onSuccess: (saved, isTemplate) => {
      setSelectedConfigId(saved.id);
      setConfigStatus(saved.status);
      setCode(saved.code);
      queryClient.invalidateQueries({ queryKey: ['glass3d-configurations'] });
      setFeedback({
        type: 'success',
        message: isTemplate
          ? `Template "${saved.name}" saved.`
          : `Configuration "${saved.name}" (${saved.code}) saved to database.`,
      });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string; message?: string } } })?.response?.data
          ?.detail ||
        (err as Error)?.message ||
        'Failed to save configuration.';
      setFeedback({ type: 'error', message: detail });
    },
  });

  const approveMutation = useMutation({
    mutationFn: async () => {
      let id = selectedConfigId;
      if (!id) {
        const created = await glass3dApi.createConfiguration(buildPayload(false));
        id = created.id;
      }
      return glass3dApi.approveConfiguration(id, 'Approved from Glass 3D Configurator');
    },
    onSuccess: (approved) => {
      setSelectedConfigId(approved.id);
      setConfigStatus(approved.status);
      queryClient.invalidateQueries({ queryKey: ['glass3d-configurations'] });
      setFeedback({
        type: 'success',
        message: `Configuration "${approved.code}" is now APPROVED and locked as immutable.`,
      });
    },
    onError: (err: unknown) => {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        (err as Error)?.message ||
        'Approval failed.';
      setFeedback({ type: 'error', message: detail });
    },
  });

  const cloneMutation = useMutation({
    mutationFn: async () => {
      if (!selectedConfigId) throw new Error('Select a saved configuration to clone.');
      return glass3dApi.cloneConfiguration(selectedConfigId);
    },
    onSuccess: (cloned) => {
      loadConfiguration(cloned);
      queryClient.invalidateQueries({ queryKey: ['glass3d-configurations'] });
      setFeedback({
        type: 'success',
        message: `Created editable draft revision "${cloned.code}".`,
      });
    },
    onError: (err: unknown) => {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to clone configuration.',
      });
    },
  });

  const loadConfiguration = (cfg: Glass3dConfiguration) => {
    setSelectedConfigId(cfg.id);
    setConfigStatus(cfg.status);
    setCode(cfg.code);
    setName(cfg.name);
    setDescription(cfg.description || '');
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
    if (cfg.interlayerType) setInterlayerType(cfg.interlayerType as InterlayerType);
    if (cfg.spacerThicknessMm) setSpacerThicknessMm(Number(cfg.spacerThicknessMm));
    if (cfg.colorHex) setColorHex(cfg.colorHex);
    if (cfg.transparency != null) setTransparency(Number(cfg.transparency));
    setModelId(cfg.modelId || '');
    setProductId(cfg.productId || '');
    setQuotationId(cfg.quotationId || '');
    setCustomerId(cfg.customerId || '');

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
      setDrillHoles(Array.isArray(parsedProps.drillHoles) ? parsedProps.drillHoles : []);
    } else {
      setDrillHoles([]);
    }
  };

  // Auto-load configuration or model link when arriving via query parameters
  useEffect(() => {
    const queryConfigId = searchParams.get('configId');
    const queryModelId = searchParams.get('modelId');
    if (queryModelId && !modelId) {
      setModelId(queryModelId);
    }
    if (queryConfigId && queryConfigId !== selectedConfigId) {
      const fromList = configurations.find((c) => c.id === queryConfigId);
      if (fromList) {
        loadConfiguration(fromList);
      } else {
        glass3dApi
          .getConfiguration(queryConfigId)
          .then((cfg) => loadConfiguration(cfg))
          .catch(() => {
            // Keep form clean if config is inaccessible
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, configurations]);

  const handleSave = (isTemplate = false) => {
    if (!validate()) return;
    saveMutation.mutate(isTemplate);
  };

  const handleExportPdf = async () => {
    try {
      if (!selectedConfigId && !validate()) return;
      const { template, filename } = generateTemplatedDownload({
        category: 'GLASS_SPEC',
        format: 'PDF',
        payload: {
          filenameBase: `glass3d-spec-${code || 'config'}`,
          title: `3D Glass Engineering Specification — ${name || code}`,
          subtitle: `${glassType} · ${shape} · ${widthMm} × ${heightMm} mm`,
          documentNumber: code || 'DRAFT-SPEC',
          metadata: [
            { label: 'Status', value: String(configStatus) },
            { label: 'Glass Type', value: String(glassType) },
            { label: 'Shape', value: String(shape) },
            { label: 'Dimensions', value: `${widthMm} × ${heightMm} mm` },
            { label: 'Total Thickness', value: `${metrics.totalThicknessMm} mm` },
            { label: 'Surface Area', value: `${metrics.areaM2} m²` },
            { label: 'Estimated Weight', value: `${metrics.weightKg} kg` },
            { label: 'Est. U-Value', value: `${metrics.uValueWm2K} W/m²K` },
            { label: 'Est. SHGC', value: String(metrics.shgc) },
          ],
          columns: [
            { key: 'seq', label: '#', align: 'right' },
            { key: 'layerType', label: 'Layer Type' },
            { key: 'label', label: 'Specification' },
            { key: 'thicknessMm', label: 'Thickness (mm)', align: 'right' },
            { key: 'material', label: 'Glass / Spacer / Gas' },
          ],
          rows: resolvedLayers.map((l) => ({
            seq: l.layerSequence,
            layerType: l.layerType,
            label: l.label || l.layerType,
            thicknessMm: l.thicknessMm,
            material: [l.glassType, l.interlayerType, l.spacerMaterial, l.gasFill].filter(Boolean).join(' · ') || '—',
          })),
          notes: metrics.estimateDisclaimer,
        },
      });
      setFeedback({
        type: 'success',
        message: `Downloaded ${filename} using template "${template.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof TemplateUnavailableError
            ? err.reason
            : err instanceof Error
              ? err.message
              : 'Failed to generate PDF report.',
      });
    }
  };

  const handleExportGlb = async () => {
    try {
      if (viewerRef.current) {
        const blob = await viewerRef.current.exportGlb();
        downloadBlobFile(blob, `${code || 'glass-config'}.glb`);
        setFeedback({ type: 'success', message: `Exported client binary GLB (${code}.glb).` });
        return;
      }
      if (selectedConfigId) {
        const blob = await glass3dApi.exportConfigurationAsGlb(selectedConfigId);
        downloadBlobFile(blob, `${code || selectedConfigId}.glb`);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export GLB.',
      });
    }
  };

  const handleExportBackendGlb = async () => {
    try {
      let id = selectedConfigId;
      if (!id) {
        if (!validate()) return;
        const created = await glass3dApi.createConfiguration(buildPayload(false));
        setSelectedConfigId(created.id);
        id = created.id;
      }
      const blob = await glass3dApi.exportConfigurationAsGlb(id);
      downloadBlobFile(blob, `${code || id}-server.glb`);
      setFeedback({
        type: 'success',
        message: `Downloaded backend parametric GLB (${code || id}-server.glb).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export backend GLB.',
      });
    }
  };

  const handleExportJson = async () => {
    try {
      if (selectedConfigId) {
        const blob = await glass3dApi.exportConfigurationAsJson(selectedConfigId);
        downloadBlobFile(blob, `${code || selectedConfigId}.json`);
      } else {
        const jsonBlob = new Blob([JSON.stringify(buildPayload(false), null, 2)], {
          type: 'application/json',
        });
        downloadBlobFile(jsonBlob, `${code || 'glass-config'}.json`);
      }
      setFeedback({ type: 'success', message: 'Exported JSON configuration specification.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to export JSON.',
      });
    }
  };

  const handleExportCsv = async () => {
    try {
      const { template, filename } = generateTemplatedDownload({
        category: 'GLASS_SPEC',
        format: 'CSV',
        payload: {
          filenameBase: `glass3d-spec-${code || 'config'}`,
          title: `3D Glass Engineering Specification — ${name || code}`,
          documentNumber: code || 'DRAFT-SPEC',
          metadata: [
            { label: 'Glass Type', value: String(glassType) },
            { label: 'Shape', value: String(shape) },
            { label: 'Status', value: String(configStatus) },
          ],
          columns: [
            { key: 'Code', label: 'Code' },
            { key: 'Name', label: 'Name' },
            { key: 'GlassType', label: 'GlassType' },
            { key: 'Shape', label: 'Shape' },
            { key: 'WidthMm', label: 'WidthMm', align: 'right' },
            { key: 'HeightMm', label: 'HeightMm', align: 'right' },
            { key: 'TotalThicknessMm', label: 'TotalThicknessMm', align: 'right' },
            { key: 'AreaM2', label: 'AreaM2', align: 'right' },
            { key: 'WeightKg', label: 'WeightKg', align: 'right' },
            { key: 'UValue', label: 'UValue', align: 'right' },
            { key: 'SHGC', label: 'SHGC', align: 'right' },
          ],
          rows: [
            {
              Code: code,
              Name: name,
              GlassType: glassType,
              Shape: shape,
              WidthMm: widthMm,
              HeightMm: heightMm,
              TotalThicknessMm: metrics.totalThicknessMm,
              AreaM2: metrics.areaM2,
              WeightKg: metrics.weightKg,
              UValue: metrics.uValueWm2K,
              SHGC: metrics.shgc,
            },
          ],
        },
      });
      setFeedback({
        type: 'success',
        message: `Exported ${filename} using template "${template.name}".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof TemplateUnavailableError
            ? err.reason
            : err instanceof Error
              ? err.message
              : 'Failed to export CSV.',
      });
    }
  };

  const handleExportPng = () => {
    const dataUrl = viewerRef.current?.captureSnapshot();
    if (!dataUrl) {
      setFeedback({ type: 'error', message: 'Could not capture 3D viewport image.' });
      return;
    }
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `${code || 'glass-config'}-preview.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setFeedback({ type: 'success', message: 'Exported PNG preview image.' });
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 lg:p-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-bold text-slate-900">Glass Engineering Configurator</h1>
            <span
              className={`px-2 py-0.5 rounded text-xs font-semibold ${
                isApproved
                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                  : 'bg-blue-100 text-blue-800 border border-blue-200'
              }`}
            >
              {configStatus}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Configure dimensions, glazing stack, ERP associations, approvals, and engineering exports
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Select saved configuration"
            value={selectedConfigId || ''}
            onChange={(e) => {
              const found = configurations.find((c) => c.id === e.target.value);
              if (found) loadConfiguration(found);
            }}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-700"
          >
            <option value="">Saved Configurations ({configurations.length})</option>
            {configurations.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name} [{c.status}]
              </option>
            ))}
          </select>

          {selectedConfigId && (
            <button
              type="button"
              onClick={() => navigate(`/glass3d/structural?configId=${selectedConfigId}`)}
              className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
            >
              Inspect Stack <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}

          {isApproved ? (
            canCreate && (
              <button
                type="button"
                disabled={cloneMutation.isPending}
                onClick={() => cloneMutation.mutate()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-indigo-600 rounded-lg hover:bg-indigo-700"
              >
                <Copy className="w-3.5 h-3.5" /> Clone as Editable Revision
              </button>
            )
          ) : (
            <>
              {((selectedConfigId && canEdit) || (!selectedConfigId && canCreate)) && (
                <button
                  type="button"
                  disabled={saveMutation.isPending}
                  onClick={() => handleSave(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />{' '}
                  {saveMutation.isPending ? 'Saving...' : selectedConfigId ? 'Update' : 'Save'}
                </button>
              )}
              {canApprove && (
                <button
                  type="button"
                  disabled={approveMutation.isPending}
                  onClick={() => {
                    if (validate()) approveMutation.mutate();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Lock
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {isApproved && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 shrink-0" />
          <span>
            This configuration is <strong>APPROVED</strong> and immutable for production traceability.
            Click <strong>Clone as Editable Revision</strong> to create a new draft version.
          </span>
        </div>
      )}

      {validationErrors.length > 0 && (
        <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs space-y-1">
          {validationErrors.map((err) => (
            <div key={err}>• {err}</div>
          ))}
        </div>
      )}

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

      {/* 3-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Configuration Form */}
        <div className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Specification &amp; ERP Associations
          </h2>

          <fieldset disabled={isApproved} className="space-y-3 disabled:opacity-70">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Code</label>
                <input
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Unit</label>
                <select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
                  className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="mm">mm</option>
                  <option value="cm">cm</option>
                  <option value="in">in</option>
                  <option value="m">m</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Name</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes / Scope</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Engineering tolerance notes, heat-soak requirements..."
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Glass Type</label>
                <select
                  value={glassType}
                  onChange={(e) => setGlassType(e.target.value as GlassType)}
                  className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="TEMPERED">Tempered</option>
                  <option value="LAMINATED">Laminated</option>
                  <option value="DOUBLE_GLAZED">Double Glazed</option>
                  <option value="TRIPLE_GLAZED">Triple Glazed</option>
                  <option value="LOW_E">Low-E</option>
                  <option value="REFLECTIVE">Reflective</option>
                  <option value="TINTED">Tinted</option>
                  <option value="FROSTED">Frosted</option>
                  <option value="CURVED">Curved</option>
                  <option value="CLEAR_FLOAT">Clear Float</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shape</label>
                <select
                  value={shape}
                  onChange={(e) => setShape(e.target.value as GlassShape)}
                  className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="RECTANGULAR">Rectangular</option>
                  <option value="CIRCULAR">Circular</option>
                  <option value="OVAL">Oval</option>
                  <option value="CUSTOM">Custom Profile</option>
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
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="ARCH_TOP">Arch Top</option>
                  <option value="NOTCHED_SHOWER">Notched Shower Panel</option>
                  <option value="TRAPEZOID">Trapezoid</option>
                  <option value="L_CUTOUT">L-Cutout Panel</option>
                  <option value="OCTAGON">Chamfered Octagon</option>
                </select>
              </div>
            )}

            {glassType === 'CURVED' && (
              <div className="grid grid-cols-2 gap-2 p-2.5 bg-sky-50 border border-sky-200 rounded-lg">
                <div>
                  <label className="block text-[11px] font-medium text-sky-900 mb-0.5">
                    Bend Radius (mm)
                  </label>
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
                  <label className="block text-[11px] font-medium text-sky-900 mb-0.5">
                    Arc Angle (°)
                  </label>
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
            )}

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">W (mm)</label>
                <input
                  type="number"
                  min={150}
                  max={6000}
                  value={widthMm}
                  onChange={(e) => setWidthMm(Number(e.target.value) || 150)}
                  className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">H (mm)</label>
                <input
                  type="number"
                  min={150}
                  max={6000}
                  value={heightMm}
                  onChange={(e) => setHeightMm(Number(e.target.value) || 150)}
                  className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">
                  Solid stack (glass + interlayer; excludes cavities) (mm)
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

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Corner R</label>
                <input
                  type="number"
                  min={0}
                  max={300}
                  value={cornerRadiusMm}
                  onChange={(e) => setCornerRadiusMm(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Edge</label>
                <select
                  value={edgeType}
                  onChange={(e) => setEdgeType(e.target.value as EdgeType)}
                  className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="FLAT">Flat</option>
                  <option value="POLISHED">Polished</option>
                  <option value="BEVELED">Beveled</option>
                  <option value="PENCIL">Pencil</option>
                  <option value="OGEE">Ogee</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-700 mb-1">Surface</label>
                <select
                  value={surfaceTreatment}
                  onChange={(e) => setSurfaceTreatment(e.target.value as SurfaceTreatment)}
                  className="w-full px-2 py-1.5 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="NONE">Clear</option>
                  <option value="FROSTED">Frosted</option>
                  <option value="ETCHED">Etched</option>
                  <option value="SILK_SCREEN">Silk Screen</option>
                  <option value="DIGITAL_PRINT">Digital Print</option>
                </select>
              </div>
            </div>

            {(glassType === 'DOUBLE_GLAZED' ||
              glassType === 'TRIPLE_GLAZED' ||
              glassType === 'IGU') && (
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Spacer (mm)
                  </label>
                  <select
                    value={spacerThicknessMm}
                    onChange={(e) => setSpacerThicknessMm(Number(e.target.value))}
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value={6}>6 mm</option>
                    <option value={9}>9 mm</option>
                    <option value={12}>12 mm</option>
                    <option value={16}>16 mm</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">
                    Spacer Mat
                  </label>
                  <select
                    value={spacerMaterial}
                    onChange={(e) => setSpacerMaterial(e.target.value as SpacerMaterial)}
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="ALUMINUM">Aluminum</option>
                    <option value="WARM_EDGE">Warm Edge</option>
                    <option value="STAINLESS_STEEL">Stainless</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-700 mb-1">Gas</label>
                  <select
                    value={gasFill}
                    onChange={(e) => setGasFill(e.target.value as GasFillType)}
                    className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="ARGON">Argon</option>
                    <option value="AIR">Air</option>
                    <option value="KRYPTON">Krypton</option>
                  </select>
                </div>
              </div>
            )}

            {glassType === 'LAMINATED' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Interlayer Material
                  </label>
                  <select
                    value={interlayerType}
                    onChange={(e) => setInterlayerType(e.target.value as InterlayerType)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="PVB">PVB</option>
                    <option value="SGP">SentryGlas (SGP)</option>
                    <option value="EVA">EVA</option>
                    <option value="ACOUSTIC_PVB">Acoustic PVB</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Interlayer (mm)
                  </label>
                  <select
                    value={interlayerThicknessMm}
                    onChange={(e) => setInterlayerThicknessMm(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value={0.38}>0.38 mm</option>
                    <option value={0.76}>0.76 mm</option>
                    <option value={1.52}>1.52 mm</option>
                    <option value={2.28}>2.28 mm</option>
                  </select>
                </div>
              </div>
            )}

            {/* Real ERP Association Pickers */}
            <div className="pt-2 border-t border-slate-100 space-y-2">
              <div className="text-xs font-semibold text-slate-800">ERP &amp; 3D Asset Links</div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">3D Library Model</label>
                <select
                  value={modelId}
                  onChange={(e) => setModelId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Parametric Only ({libraryModels.length} library models) --</option>
                  {libraryModels.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.code} — {m.name} (v{m.version})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">ERP Product</label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Unlinked ({products.length} products available) --</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">Customer</label>
                <select
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Unlinked ({customers.length} customers available) --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code ? `${c.code} — ` : ''}
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-600 mb-0.5">Sales Quotation</label>
                <select
                  value={quotationId}
                  onChange={(e) => setQuotationId(e.target.value)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">-- Unlinked ({quotations.length} quotations available) --</option>
                  {quotations.map((q: { id: string; quotation_no?: string; quotationNo?: string; customer_name?: string; status?: string }) => (
                    <option key={q.id} value={q.id}>
                      {q.quotation_no || q.quotationNo || q.id} — {q.customer_name || q.status || 'Quotation'}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>
        </div>

        {/* Center: Live 3D Engineering Preview */}
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex items-center justify-between">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(['assembled', 'exploded', 'cross-section'] as ViewerMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setViewMode(m)}
                  className={`px-2.5 py-1 rounded text-xs font-medium capitalize ${
                    viewMode === m ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 text-xs">
              <input
                type="color"
                aria-label="Glass color tint"
                value={colorHex}
                onChange={(e) => !isApproved && setColorHex(e.target.value)}
                disabled={isApproved}
                className="w-6 h-6 rounded border border-slate-300"
              />
              <input
                type="range"
                aria-label="Transparency"
                min={0.25}
                max={0.95}
                step={0.01}
                value={transparency}
                disabled={isApproved}
                onChange={(e) => setTransparency(Number(e.target.value))}
                className="w-20"
              />
            </div>
          </div>

          <div className="flex-1 min-h-[460px]">
            <Glass3DViewer
              ref={viewerRef}
              {...engineeringParams}
              layers={resolvedLayers}
              viewMode={viewMode}
              unit={unit}
              showDimensions
            />
          </div>
        </div>

        {/* Right: Engineering Calculations & Export Actions */}
        <div className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Engineering Summary &amp; Exports
          </h2>

          <div className="space-y-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Exact Geometry &amp; Nominal Mass
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-[10px] text-slate-500">Net Area</div>
                  <div className="font-bold text-slate-900">{metrics.areaM2.toFixed(3)} m²</div>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-[10px] text-slate-500">Nominal Mass</div>
                  <div className="font-bold text-slate-900">{metrics.weightKg} kg</div>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-[10px] text-slate-500">Total Stack</div>
                  <div className="font-bold text-slate-900">{metrics.totalThicknessMm} mm</div>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-[10px] text-slate-500">Perimeter</div>
                  <div className="font-bold text-slate-900">{metrics.perimeterM.toFixed(2)} m</div>
                </div>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800 mb-1">
                Preliminary Estimates (Non-Certified)
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-amber-50/50 rounded-lg border border-amber-200">
                  <div className="text-[10px] text-slate-500">Est. U-Value</div>
                  <div className="font-bold text-blue-700">~{metrics.uValueWm2K} W/m²K</div>
                </div>
                <div className="p-2.5 bg-amber-50/50 rounded-lg border border-amber-200">
                  <div className="text-[10px] text-slate-500">Est. SHGC</div>
                  <div className="font-bold text-slate-900">~{metrics.shgc}</div>
                </div>
                <div className="col-span-2 p-2.5 bg-amber-50/50 rounded-lg border border-amber-200">
                  <div className="text-[10px] text-slate-500">Est. VT / Reflectance / Acoustic Rw</div>
                  <div className="font-bold text-emerald-700">
                    ~{metrics.visibleTransmittancePct}% / ~{metrics.reflectancePct}% / ~
                    {metrics.acousticRwDb} dB
                  </div>
                </div>
              </div>
              <p className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] leading-snug text-amber-900">
                {metrics.estimateDisclaimer}
              </p>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-800">Deliverables &amp; Exports</div>
            {canExport && (
              <>
                <button
                  type="button"
                  onClick={handleExportPdf}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800"
                >
                  <FileText className="w-3.5 h-3.5" /> Generate PDF Technical Report
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportGlb}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
                  >
                    <Download className="w-3.5 h-3.5" /> Client GLB
                  </button>
                  <button
                    type="button"
                    onClick={handleExportBackendGlb}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 border border-blue-200 rounded-lg hover:bg-blue-100"
                  >
                    <Download className="w-3.5 h-3.5" /> Server GLB
                  </button>
                </div>
                <button
                  type="button"
                  onClick={handleExportPng}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Export Preview Image (.PNG)
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <FileText className="w-3.5 h-3.5" /> JSON
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" /> CSV
                  </button>
                </div>
              </>
            )}
            {canManageTemplates && (
              <button
                type="button"
                disabled={saveMutation.isPending}
                onClick={() => handleSave(true)}
                className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200"
              >
                <Copy className="w-3.5 h-3.5" /> Save as Reusable Template
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default GlassConfigurator;
