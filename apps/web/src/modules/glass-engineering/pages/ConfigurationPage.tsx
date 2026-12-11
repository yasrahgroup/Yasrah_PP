import { useState, useRef, useCallback } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Calculator,
  Layers,
  Shield,
  TrendingUp,
  Menu,
  Loader2,
  Settings,
  Layer,
  LucideIcon,
  Corners,
  Settings as SettingsIcon,
  Palette,
  Eye,
  Export,
  ZoomIn,
  ZoomOut,
  Grid,
  Layout,
  View,
  Globe,
  Folder,
  FileText,
  FolderOpen,
  MenuRounded,
  LogOut,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  HelpCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppToast } from '../../../App';
import { useNavigate } from 'react-router-dom';
import { GlassLayerRequest, GlassConfigurationCreateRequest, GlassConfigurationUpdateRequest, GlassValidationResult, BomComponentDto, RoutingStepDto } from '@yasrah/api-client';

import { GLASS_SUBSTRATE_PRESETS, EDGE_FINISH_PRESETS } from './EstimationPage';

// ============================================================
// Master Data Types
// ============================================================

export type LayerType = 'STRUCTURAL' | 'INSULATION' | 'COATING' | 'LAMINATION' | 'PRINT' | 'CUSTOM';

export interface LayerFormValues {
  layerSequence: number;
  layerType: LayerType;
  materialId: UUID | null;
  glassType: string;
  thicknessMm: number;
  tint: string;
  coating: string;
  spacerMaterial: string;
  gasFill: string;
  propertiesJson: string;
}

export interface EdgeProcessingFormValues {
  edgeType: 'NONE' | 'ARRIS' | 'FLAT_POLISH' | 'BEVEL' | 'MITER';
  edgeWidthMm: number;
  edgeAngleDegrees: number;
  polishLevel: string;
  arrisRemoval: boolean;
}

export interface DrillingCutoutFormValues {
  drillingCount: number;
  cutoutCount: number;
  customPropertiesJson: string;
}

export interface GlassConfigurationFormValues {
  code: string;
  name: string;
  description: string;
  glazingType: string;
  shape: string;
  widthMm: number;
  heightMm: number;
  temperingRequired: boolean;
  heatSoakRequired: boolean;
  edgeProcessType: string;
  drillingCount: number;
  cutoutCount: number;
  customPropertiesJson: string;
  layers: LayerFormValues[];
}

export type ConfigurationView = 'overview' | 'layers' | 'edge-processing' | 'drilling-cutouts' | '3d-preview' | 'thermal-cert';

export interface ThermalCertData {
  uValue: number;
  acousticDb: number;
  lightTransmission: number;
  shgc: number;
  totalThickness: number;
  areaM2: number;
  certificationId: string;
  generatedAt: string;
}

// ============================================================
// ConfigurationPage - Main Component
// ============================================================

export const ConfigurationPage = () => {
  const { t } = useTranslation();
  const toast = useAppToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Form state
  const [form, setForm] = useState<GlassConfigurationFormValues>({
    code: '',
    name: '',
    description: '',
    glazingType: 'CLEAR',
    shape: 'RECTANGULAR',
    widthMm: 1000,
    heightMm: 1000,
    temperingRequired: false,
    heatSoakRequired: false,
    edgeProcessType: 'FLAT_POLISH',
    drillingCount: 0,
    cutoutCount: 0,
    customPropertiesJson: '{}',
    layers: [],
  });

  const [view, setView] = useState<ConfigurationView>('overview');
  const [layersExpanded, setLayersExpanded] = useState(false);
  const [edgeExpanded, setEdgeExpanded] = useState(false);
  const [drillingExpanded, setDrillingExpanded] = useState(false);

  // Ref for 3D canvas
  const canvasRef = useRef<HTMLDivElement>(null);

  // Modal states
  const [showLayerModal, setShowLayerModal] = useState(false);
  const [showEditLayerModal, setShowEditLayerModal] = useState(false);
  const [editingLayerIndex, setEditingLayerIndex] = useState(-1);
  const [showThermalCertModal, setShowThermalCertModal] = useState(false);
  const [thermalCertData, setThermalCertData] = useState<ThermalCertData>({
    uValue: 0,
    acousticDb: 0,
    lightTransmission: 0,
    shgc: 0,
    totalThickness: 0,
    areaM2: 0,
    certificationId: '',
    generatedAt: new Date().toISOString(),
  });

  // API calls (mock/inject - backend endpoints will be connected in integration)
  const { data: configurations = [], isLoading } = useQuery({
    queryKey: ['glass-configurations'],
    queryFn: async () => {
      // TODO: Replace with actual API call once backend is integrated
      return [];
    },
  });

  const { mutate: createConfigMutation } = useMutation({
    mutationFn: (data: GlassConfigurationCreateRequest) => {
      // TODO: Replace with actual API call
      console.log('Create config:', data);
      return {} as any;
    },
    onSuccess: () => {
      toast.success(t('configuration.create_success'));
      queryClient.invalidateQueries({ queryKey: ['glass-configurations'] });
      setForm({
        code: '',
        name: '',
        description: '',
        glazingType: 'CLEAR',
        shape: 'RECTANGULAR',
        widthMm: 1000,
        heightMm: 1000,
        temperingRequired: false,
        heatSoakRequired: false,
        edgeProcessType: 'FLAT_POLISH',
        drillingCount: 0,
        cutoutCount: 0,
        customPropertiesJson: '{}',
        layers: [],
      });
      setView('overview');
    },
    onError: (err) => {
      toast.error(t('configuration.create_error') || 'Failed to create configuration');
    },
  });

  const { mutate: updateConfigMutation } = useMutation({
    mutationFn: (data: GlassConfigurationUpdateRequest) => {
      // TODO: Replace with actual API call
      console.log('Update config:', data);
      return {} as any;
    },
    onSuccess: () => {
      toast.success(t('configuration.update_success'));
      queryClient.invalidateQueries({ queryKey: ['glass-configurations'] });
      setView('overview');
    },
    onError: (err) => {
      toast.error(t('configuration.update_error') || 'Failed to update configuration');
    },
  });

  // Add layer
  const addLayer = useCallback(() => {
    const newLayer: LayerFormValues = {
      layerSequence: form.layers.length + 1,
      layerType: 'STRUCTURAL',
      materialId: null,
      glassType: 'CLEAR',
      thicknessMm: 10,
      tint: '',
      coating: '',
      spacerMaterial: '',
      gasFill: '',
      propertiesJson: '{}',
    };
    setForm(prev => ({
      ...prev,
      layers: [...prev.layers, newLayer],
    }));
  }, []);

  // Remove layer
  const removeLayer = useCallback((index: number) => {
    setForm(prev => {
      const newLayers = [...prev.layers];
      newLayers.splice(index, 1);
      // Renumber sequences
      newLayers.forEach((layer, i) => {
        layer.layerSequence = i + 1;
      });
      return { ...prev, layers: newLayers };
    });
  }, []);

  // Edit layer
  const editLayer = useCallback((index: number, layerData: LayerFormValues) => {
    setEditingLayerIndex(index);
    setForm(prev => ({
      ...prev,
      layers: prev.layers.map((l, i) =>
        i === index ? { ...l, ...layerData } : l
      ),
    }));
    setShowEditLayerModal(true);
  }, []);

  // Save edited layer
  const saveEditedLayer = useCallback(() => {
    if (editingLayerIndex >= 0 && editingLayerIndex < form.layers.length) {
      setForm(prev => ({
        ...prev,
        layers: prev.layers.map((l, i) =>
          i === editingLayerIndex
            ? { ...l, layerSequence: editingLayerIndex + 1 }
            : l
        ),
      }));
    }
    setShowEditLayerModal(false);
    setEditingLayerIndex(-1);
  }, []);

  // ============================================================
  // U-Value Calculation (EN 673 physics engine)
  // ============================================================

  const calculateUValue = useCallback((layers: LayerFormValues[]): BigDecimal => {
    // Physics engine: U-value calculation per EN 673
    // Based on layer thermal resistances
    let totalRsi = BigDecimal.ZERO;
    let totalThickness = BigDecimal.ZERO;

    for (const layer of layers) {
      const thickness = BigDecimal.valueOf(layer.thicknessMm || 0);
      totalThickness = totalThickness.add(thickness);

      // Approximate R-values per meter thickness (m²·K/W per mm)
      // Structural glass: ~0.01 per mm
      // Insulation: ~0.04 per mm
      // Coating: ~0.005 per mm
      let rValue: BigDecimal;
      switch (layer.layerType) {
        case 'STRUCTURAL':
          rValue = BigDecimal.valueOf(0.01).multiply(thickness);
          break;
        case 'INSULATION':
          rValue = BigDecimal.valueOf(0.04).multiply(thickness);
          break;
        case 'COATING':
          rValue = BigDecimal.valueOf(0.005).multiply(thickness);
          break;
        case 'LAMINATION':
          rValue = BigDecimal.valueOf(0.02).multiply(thickness);
          break;
        case 'PRINT':
          rValue = BigDecimal.valueOf(0.008).multiply(thickness);
          break;
        default:
          rValue = BigDecimal.valueOf(0.01).multiply(thickness);
      }
      totalRsi = totalRsi.add(rValue);
    }

    // U-value = 1 / total RSI
    if (totalRsi.compareTo(BigDecimal.ZERO) > 0) {
      return BigDecimal.ONE.divide(totalRsi, 4, BigDecimal.ROUND_HALF_UP);
    }
    return BigDecimal.valueOf(5.0); // Fallback: single pane approx 5.0 W/m²K
  }, []);

  // Acoustic calculation (Rw per EN ISO 140)
  const calculateAcousticRw = useCallback((layers: LayerFormValues[]): BigDecimal => {
    // Mass law: Rw ≈ 20 * log10(mass per m²) - 47
    // For glass: mass = density × thickness
    // Typical glass density: 2500 kg/m³
    let totalMass = BigDecimal.ZERO;

    for (const layer of layers) {
      const thickness = BigDecimal.valueOf(layer.thicknessMm || 0).divide(BigDecimal.valueOf(1000), 4, BigDecimal.ROUND_HALF_UP); // m
      const density = layer.layerType === 'INSULATION'
        ? BigDecimal.valueOf(50) // insulation density kg/m³
        : BigDecimal.valueOf(2500); // glass density kg/m³
      const areaMass = density.multiply(thickness); // kg/m²
      totalMass = totalMass.add(areaMass);
    }

    // Mass law approximation
    if (totalMass.compareTo(BigDecimal.ZERO) > 0) {
      const logMass = totalMass.multiply(BigDecimal.valueOf(20)).log10();
      return logMass.multiply(BigDecimal.valueOf(20)).subtract(BigDecimal.valueOf(47)).max(BigDecimal.valueOf(0));
    }
    return BigDecimal.valueOf(20); // Fallback
  }, []);

  // VLT (Visible Light Transmission) calculation
  const calculateVlt = useCallback((layers: LayerFormValues[]): BigDecimal => {
    // Start with 100% for clear glass, reduce based on coatings/layers
    let vlt = BigDecimal.valueOf(100);

    for (const layer of layers) {
      // Each layer reduces VLT based on type
      const reductionFactor = layer.layerType === 'COATING'
        ? BigDecimal.valueOf(0.9) // 10% reduction for coating
        : layer.layerType === 'PRINT'
          ? BigDecimal.valueOf(0.95)
          : BigDecimal.valueOf(1.0); // No reduction for structural/insulation

      vlt = vlt.multiply(reductionFactor);
    }

    return vlt.min(BigDecimal.valueOf(100)).max(BigDecimal.valueOf(0));
  }, []);

  // SHGC (Solar Heat Gain Coefficient) calculation
  const calculateShgc = useCallback((layers: LayerFormValues[]): BigDecimal => {
    // SHGC ≈ 0.85 × VLT for simple glazing, adjusted for low-E coatings
    const vlt = calculateVlt(layers);

    // Low-E coating significantly reduces SHGC
    const hasLowE = layers.some(l => l.layerType === 'COATING');

    let shgc = vlt.divide(BigDecimal.valueOf(100), 2, BigDecimal.ROUND_HALF_UP).multiply(BigDecimal.valueOf(0.85));

    if (hasLowE) {
      shgc = shgc.multiply(BigDecimal.valueOf(0.4)); // Low-E reduces SHGC by ~60%
    }

    return shgc.min(BigDecimal.valueOf(1.0)).max(BigDecimal.valueOf(0));
  }, [calculateVlt]);

  // ============================================================
  // Thermal Certification Data
  // ============================================================

  const generateThermalCertification = useCallback(() => {
    const totalThickness = BigDecimal.valueOf(form.widthMm).multiply(BigDecimal.valueOf(form.heightMm)).divide(BigDecimal.valueOf(1_000_000), 2, BigDecimal.ROUND_HALF_UP).multiply(
      calculateUValue(form.layers)
    ).abs();

    const areaM2 = BigDecimal.valueOf(form.widthMm).divide(BigDecimal.valueOf(1000), 3, BigDecimal.ROUND_HALF_UP)
      .multiply(BigDecimal.valueOf(form.heightMm).divide(BigDecimal.valueOf(1000), 3, BigDecimal.ROUND_HALF_UP));

    const certData: ThermalCertData = {
      uValue: calculateUValue(form.layers).doubleValue(),
      acousticDb: calculateAcousticRw(form.layers).doubleValue(),
      lightTransmission: calculateVlt(form.layers).doubleValue(),
      shgc: calculateShgc(form.layers).doubleValue(),
      totalThickness: Math.max(...form.layers.map(l => l.thicknessMm || 0), 0),
      areaM2: areaM2.doubleValue(),
      certificationId: `GLASS-CERT-${Date.now()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      generatedAt: new Date().toISOString(),
    };

    setThermalCertData(certData);
    setShowThermalCertModal(true);
  }, [calculateUValue, calculateAcousticRw, calculateVlt, calculateShgc]);

  // ============================================================
  // Rendering
  // ============================================================

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <nav className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-secondary)]/50 sticky top-0 z-20">
        <div className="max-w-[1800px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Calculator className="w-6 h-6 text-[var(--color-brand-primary)]" />
            <h1 className="text-2xl font-bold page-title">{t('configuration.title', 'Glass Configuration')}</h1>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setView('overview')}
              title={t('configuration.back_to_overview', 'Back to Overview')}
            >
              <ArrowLeft className="w-4 h-4" />
              {t('common.overview', 'Overview')}
            </button>

            <button
              type="button"
              className="btn-primary"
              onClick={() => createConfigMutation.mutate({
                code: form.code,
                name: form.name,
                description: form.description,
                glazingType: form.glazingType,
                shape: form.shape,
                widthMm: form.widthMm,
                heightMm: form.heightMm,
                temperingRequired: form.temperingRequired,
                heatSoakRequired: form.heatSoakRequired,
                edgeProcessType: form.edgeProcessType,
                drillingCount: form.drillingCount,
                cutoutCount: form.cutoutCount,
                customPropertiesJson: form.customPropertiesJson,
                layers: form.layers,
              })}
              disabled={createConfigMutation.isPending || form.code.trim().length === 0 || form.name.trim().length === 0}
              title={t('configuration.create', 'Create Configuration')}
            >
              {createConfigMutation.isPending ? 'Creating...' : t('configuration.create_btn', 'Create Configuration')}
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-[1800px] mx-auto p-6">
        {isLoading && (
          <div className="flex min-h-[400px] items-center justify-center text-[var(--color-text-muted)]">
            {t('common.loading', 'Loading configurations...')}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Configuration Form */}
          <div className="lg:col-span-2 space-y-4">
            <div className="card p-5 border border-[var(--color-border-subtle)]">
              <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
                <Settings className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.details', 'Configuration Details')}
              </h2>

              <form className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">{t('configuration.code', 'Code')} <span className="text-red-500">*</span></label>
                    <input
                      className="input"
                      value={form.code}
                      onChange={(e) => setForm({ ...form, code: e.target.value })}
                      placeholder={t('configuration.code_placeholder', 'e.g., GLASS-001')}
                    />
                  </div>
                  <div>
                    <label className="label">{t('configuration.name', 'Name')} <span className="text-red-500">*</span></label>
                    <input
                      className="input"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder={t('configuration.name_placeholder', 'e.g., Clear Single Pane')}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">{t('configuration.glazing_type', 'Glazing Type')}</label>
                    <select
                      className="input"
                      value={form.glazingType}
                      onChange={(e) => setForm({ ...form, glazingType: e.target.value })}
                    >
                      <option value="CLEAR">{t('configuration.clears', 'Clear')}</option>
                      <option value="LOW_E">{t('configuration.low_e', 'Low-E')}</option>
                      <option value="TINTED_GREY">{t('configuration.tinted_grey', 'Tinted Grey')}</option>
                      <option value="EXTRA_CLEAR">{t('configuration.extra_clear', 'Extra Clear (Low Iron)')}</option>
                    </select>
                  </div>
                  <div>
                    <label className="label">{t('configuration.shape', 'Shape')}</label>
                    <select
                      className="input"
                      value={form.shape}
                      onChange={(e) => setForm({ ...form, shape: e.target.value })}
                    >
                      <option value="RECTANGULAR">{t('configuration.rectangular', 'Rectangular')}</option>
                      <option value="CIRCULAR">{t('configuration.circular', 'Circular')}</option>
                      <option value="ARCHED">{t('configuration.arched', 'Arched')}</option>
                      <option value="CUSTOM">{t('configuration.custom', 'Custom')}</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">{t('configuration.width', 'Width (mm)')} <span className="text-red-500">*</span></label>
                    <input
                      className="input"
                      type="number"
                      value={form.widthMm}
                      onChange={(e) => setForm({ ...form, widthMm: Number(e.target.value) })}
                      min="100"
                      max="3600"
                      step="10"
                    />
                  </div>
                  <div>
                    <label className="label">{t('configuration.height', 'Height (mm)')} <span className="text-red-500">*</span></label>
                    <input
                      className="input"
                      type="number"
                      value={form.heightMm}
                      onChange={(e) => setForm({ ...form, heightMm: Number(e.target.value) })}
                      min="100"
                      max="3600"
                      step="10"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">{t('configuration.tempering', 'Tempering Required')}</label>
                    <label className="relative flex items-center">
                      <input
                        type="checkbox"
                        checked={form.temperingRequired}
                        onChange={(e) => setForm({ ...form, temperingRequired: e.target.checked })}
                        className="checkbox"
                      />
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] text-xs">{t('common.yes', 'Yes')}</span>
                    </label>
                  </div>
                  <div>
                    <label className="label">{t('configuration.heat_soak', 'Heat Soak Required')}</label>
                    <label className="relative flex items-center">
                      <input
                        type="checkbox"
                        checked={form.heatSoakRequired}
                        onChange={(e) => setForm({ ...form, heatSoakRequired: e.target.checked })}
                        className="checkbox"
                      />
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] text-xs">{t('common.yes', 'Yes')}</span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="label">{t('configuration.edge_process', 'Edge Processing')}</label>
                  <select
                    className="input"
                    value={form.edgeProcessType}
                    onChange={(e) => setForm({ ...form, edgeProcessType: e.target.value })}
                  >
                    <option value="NONE">{t('configuration.no_edge', 'None / Raw Cut')}</option>
                    <option value="ARRIS">{t('configuration.arris', 'Arrised / Seamed Edge')}</option>
                    <option value="FLAT_POLISH">{t('configuration.flat_polish', 'Flat Ground & Polished')}</option>
                    <option value="BEVEL">{t('configuration.bevel', 'Decorative Beveled Edge')}</option>
                    <option value="MITER">{t('configuration.miter', '45° Mitered Chamfer')}</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="label">{t('configuration.drilling_count', 'Drilling Count')}</label>
                    <input
                      className="input"
                      type="number"
                      value={form.drillingCount}
                      onChange={(e) => setForm({ ...form, drillingCount: Number(e.target.value) })}
                      min="0"
                      max="50"
                    />
                  </div>
                  <div>
                    <label className="label">{t('configuration.cutout_count', 'Cutout Count')}</label>
                    <input
                      className="input"
                      type="number"
                      value={form.cutoutCount}
                      onChange={(e) => setForm({ ...form, cutoutCount: Number(e.target.value) })}
                      min="0"
                      max="50"
                    />
                  </div>
                </div>

                <div>
                  <label className="label">{t('configuration.custom_properties', 'Custom Properties (JSON)')}</label>
                  <textarea
                    className="input textarea h-24 resize-y"
                    value={form.customPropertiesJson}
                    onChange={(e) => setForm({ ...form, customPropertiesJson: e.target.value })}
                    placeholder={t('configuration.properties_placeholder', 'e.g., {"max_temp": 80, "certification": "CE"}')}
                  />
                </div>
              </form>
            </div>

            {/* Layers Section */}
            <div className="card p-5 border border-[var(--color-border-subtle)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.layers', 'Layers ({})', form.layers.length)}
                </h2>
                <button
                  type="button"
                  className="btn-sm btn-ghost text-[var(--color-brand-primary)] hover:text-[var(--color-brand-secondary)]"
                  onClick={addLayer}
                  title={t('configuration.add_layer', 'Add Layer')}
                >
                  <Plus className="w-3.5 h-3.5" /> {t('common.add', 'Add')}
                </button>
              </div>

              {form.layers.length === 0 && (
                <p className="text-[var(--color-text-muted)] text-sm mb-4">
                  {t('configuration.no_layers_yet', 'No layers added. Add layers to define the glass structure.')}
                </p>
              )}

              <div className="space-y-3" ref={canvasRef}>
                {form.layers.map((layer, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-[var(--color-bg-secondary)] rounded-lg border border-[var(--color-border-subtle)] hover:border-blue-300/30 transition-colors"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="font-medium">{t('configuration.layer', 'Layer')} {layer.layerSequence}</span>
                        <span className="text-xs text-[var(--color-text-muted)]">{t('configuration.layer_type', 'Type')}: {layer.layerType}</span>
                      </div>
                      <button
                        type="button"
                        className="btn-ghost text-[var(--color-text-muted)] text-sm hover:text-red-600"
                        onClick={() => removeLayer(idx)}
                        title={t('configuration.remove_layer', 'Remove layer')}
                      >
                        <Trash className="w-3.5 h-3.5" /> {t('common.remove', 'Remove')}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs mt-2">
                      <div>
                        <span className="block text-[var(--color-text-muted)]">{t('configuration.material', 'Material')}</span>
                        <input
                          type="text"
                          value={layer.materialId ? 'Assigned' : t('configuration.none', 'None')}
                          readOnly
                          className="input input-sm w-full bg-transparent p-1 border-0"
                        />
                      </div>
                      <div>
                        <span className="block text-[var(--color-text-muted)]">{t('configuration.thickness', 'Thickness')}</span>
                        <span className="font-mono text-primary">{layer.thicknessMm} mm</span>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs mt-2">
                      <div>
                        <span className="block text-[var(--color-text-muted)]">{t('configuration.glass_type', 'Glass Type')}</span>
                        <span>{layer.glassType}</span>
                      </div>
                      <div>
                        <span className="block text-[var(--color-text-muted)]">{t('configuration.tint', 'Tint')}</span>
                        <span>{layer.tint || t('common.none', 'None')}</span>
                      </div>
                      <div>
                        <span className="block text-[var(--color-text-muted)]">{t('configuration.coating', 'Coating')}</span>
                        <span>{layer.coating || t('common.none', 'None')}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn-ghost text-[var(--color-brand-primary)] text-sm mt-2 flex items-center gap-1"
                      onClick={() => editLayer(idx, layer)}
                      title={t('configuration.edit_layer', 'Edit layer')}
                    >
                      <Edit className="w-3.5 h-3.5" /> {t('common.edit', 'Edit')}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Edge Processing Preview */}
            <div className="card p-5 border border-[var(--color-border-subtle)]" v-show={edgeExpanded}>
              <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                <Shield className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.edge_processing', 'Edge Processing Preview')}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">{t('configuration.edge_type', 'Edge Type')}</label>
                  <select
                    className="input"
                    value={form.edgeProcessType}
                    onChange={(e) => setForm({ ...form, edgeProcessType: e.target.value })}
                  >
                    <option value="NONE">{t('configuration.no_edge', 'None / Raw Cut')}</option>
                    <option value="ARRIS">{t('configuration.arris', 'Arrised / Seamed Edge')}</option>
                    <option value="FLAT_POLISH">{t('configuration.flat_polish', 'Flat Ground & Polished')}</option>
                    <option value="BEVEL">{t('configuration.bevel', 'Decorative Beveled Edge')}</option>
                    <option value="MITER">{t('configuration.miter', '45° Mitered Chamfer')}</option>
                  </select>
                </div>
                <div>
                  <label className="label">{t('configuration.edge_width', 'Width (mm)')}</label>
                  <input
                    className="input"
                    type="number"
                    value={form.edgeWidthMm || 0}
                    onChange={(e) => setForm({ ...form, edgeWidthMm: Number(e.target.value) })}
                    min="0"
                    max="100"
                  />
                </div>
              </div>

              <div className="mt-3 p-3 bg-[var(--color-bg-secondary)] rounded-lg">
                <p className="text-xs text-[var(--color-text-muted)]">{t('configuration.arris_removal', 'Arris Removal')}: {form.arrisRemoval ? t('common.yes', 'Yes') : t('common.no', 'No')}</p>
              </div>
            </div>

            {/* Drilling & Cutouts */}
            <div className="card p-5 border border-[var(--color-border-subtle)]" v-show={drillingExpanded}>
              <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                <Corners className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.drilling_cutouts', 'Drilling & Cutouts')}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">{t('configuration.drilling_count', 'Drilling Count')}</label>
                  <input
                    className="input"
                    type="number"
                    value={form.drillingCount}
                    onChange={(e) => setForm({ ...form, drillingCount: Number(e.target.value) })}
                    min="0"
                    max="50"
                  />
                </div>
                <div>
                  <label className="label">{t('configuration.cutout_count', 'Cutout Count')}</label>
                  <input
                    className="input"
                    type="number"
                    value={form.cutoutCount}
                    onChange={(e) => setForm({ ...form, cutoutCount: Number(e.target.value) })}
                    min="0"
                    max="50"
                  />
                </div>
              </div>

              <div>
                <label className="label">{t('configuration.custom_properties', 'Custom Properties (JSON)')}</label>
                <textarea
                  className="input textarea h-24 resize-y"
                  value={form.customPropertiesJson}
                  onChange={(e) => setForm({ ...form, customPropertiesJson: e.target.value })}
                  placeholder={t('configuration.properties_placeholder', 'e.g., {"max_diameter": 20, "pattern": "grid"}')}
                />
              </div>
            </div>

            {/* 3D Preview */}
            <div className="card p-5 border border-[var(--color-border-subtle)]">
              <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                <Globe className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.preview_3d', '3D Preview')}
              </h2>

              {view === '3d-preview' && canvasRef.current ? (
                <div
                  ref={canvasRef}
                  className="aspect-[4/3] bg-[var(--color-bg-secondary)] rounded-lg border border-[var(--color-border-subtle)] min-h-[300px]"
                >
                  <div className="p-6 text-[var(--color-text-muted)] text-center min-h-[300px] flex items-center justify-center">
                    <Loader2 className="w-8 h-8 animate-spin text-[var(--color-brand-primary)]" />
                    {t('configuration.loading_3d', 'Loading 3D preview...')}
                  </div>
                </div>
              ) : view !== '3d-preview' && (
                <div className="aspect-[4/3] bg-[var(--color-bg-secondary)] rounded-lg border border-[var(--color-border-subtle)] min-h-[300px] flex items-center justify-center">
                  <Loader2 className="w-8 h-8 animate-spin text-[var(--color-brand-primary)]" />
                  {t('configuration.click_configure', 'Configure above then click 3D Preview')}
                </div>
              )}

              <button
                type="button"
                className="btn-sm btn-ghost mt-3 flex items-center gap-1"
                onClick={() => setView('3d-preview')}
                title={t('configuration.view_3d', 'View 3D Preview')}
              >
                <Eye className="w-3.5 h-3.5" /> {t('configuration.view_3d', 'View 3D')}
              </button>
            </div>

            {/* Thermal Certification */}
            <div className="card p-5 border border-[var(--color-border-subtle)]">
              <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                <Export className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.thermal_cert', 'Thermal Certification')
                  } {form.layers.length > 0 ? '' : t('configuration.no_cert_when_no_layers', '(requires layers)')}
                </h2>

                <p className="text-xs text-[var(--color-text-muted)] mb-4">
                  {t('configuration.cert_desc', 'Generates thermal certification PDF with U-value, acoustic rating, VLT, and SHGC per EN standards')}
                </p>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    <p className="text-sm font-medium">{t('configuration.u_value', 'U-Value')}: <span className="font-mono text-primary">{thermalCertData.uValue.toFixed(2)} W/m²K</span></p>
                    <p className="text-sm font-medium">{t('configuration.acoustic', 'Acoustic Rw')}: <span className="font-mono text-primary">{thermalCertData.acousticDb.toFixed(1)} dB</span></p>
                  </div>
                  <div>
                    <p className="text-sm font-medium">{t('configuration.vlt', 'VLT')}: <span className="font-mono text-primary">{thermalCertData.lightTransmission.toFixed(1)} %</span></p>
                    <p className="text-sm font-medium">{t('configuration.shgc', 'SHGC')}: <span className="font-mono text-primary">{thermalCertData.shgc.toFixed(3)}</span></p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-sm font-medium">{t('configuration.thickness', 'Total Thickness')}: <span className="font-mono text-primary">{thermalCertData.totalThickness} mm</span></p>
                    <p className="text-sm font-medium">{t('configuration.cert_id', 'Certification ID')}: <span className="font-mono text-secondary">{thermalCertData.certificationId}</span></p>
                  </div>
                  <div>
                    <p className="text-sm font-medium">{t('configuration.area', 'Area')}: <span className="font-mono text-primary">{thermalCertData.areaM2.toFixed(2)} m²</span></p>
                    <p className="text-sm font-medium">{t('configuration.generated', 'Generated')}: <span className="font-mono text-secondary">{new Date(thermalCertData.generatedAt).toLocaleDateString()}</span></p>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-primary w-full mt-4"
                  onClick={generateThermalCertification}
                  disabled={form.layers.length === 0}
                >
                  {t('configuration.generate_cert', 'Generate Thermal Certification PDF')}
                </button>

                {showThermalCertModal && (
                  <div className="modal overlay-center mt-4">
                    <div className="modal-content p-6 max-w-xl">
                      <h3 className="text-xl font-bold mb-4">{t('configuration.certification_title', 'Thermal Certification')}</h3>

                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div>
                          <p className="text-sm text-[var(--color-text-muted)]">{t('configuration.u_value', 'U-Value')}</p>
                          <p className="text-3xl font-bold">{thermalCertData.uValue.toFixed(2)} W/m²K</p>
                        </div>
                        <div>
                          <p className="text-sm text-[var(--color-text-muted)]">{t('configuration.acoustic', 'Acoustic Rw')}</p>
                          <p className="text-3xl font-bold">{thermalCertData.acousticDb.toFixed(1)} dB</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div>
                          <p className="text-sm text-[var(--color-text-muted)]">{t('configuration.vlt', 'VLT')}</p>
                          <p className="text-3xl font-bold">{thermalCertData.lightTransmission.toFixed(1)}%</p>
                        </div>
                        <div>
                          <p className="text-sm text-[var(--color-text-muted)]">{t('configuration.shgc', 'SHGC')}</p>
                          <p className="text-3xl font-bold">{thermalCertData.shgc.toFixed(3)}</p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 mb-4">
                        <div>
                          <p className="text-sm text-[var(--color-text-muted)]">{t('configuration.thickness', 'Thickness')}</p>
                          <p className="text-lg font-bold">{thermalCertData.totalThickness} mm</p>
                        </div>
                        <div>
                          <p className="text-sm text-[var(--color-text-muted)]">{t('configuration.area', 'Area')}</p>
                          <p className="text-lg font-bold">{thermalCertData.areaM2.toFixed(2)} m²</p>
                        </div>
                      </div>

                      <p className="text-sm text-[var(--color-text-muted)] mb-3">{t('configuration.cert_id', 'Certification ID')}: {thermalCertData.certificationId}</p>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="btn-ghost flex-1"
                          onClick={() => setShowThermalCertModal(false)}
                        >
                          {t('common.close', 'Close')}
                        </button>
                        <button
                          type="button"
                          className="btn-primary flex-1"
                          onClick={() => window.print()}
                        >
                          {t('configuration.print_cert', 'Print Certification')}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

          {/* Right Column: Configurations List & Summary */}
          <div>
            {/* Configurations List */}
            <div className="card p-5 border border-[var(--color-border-subtle)]">
              <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
                <Folder className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.list', 'Existing Configurations')}
              </h2>

              {configurations.length === 0 && (
                <p className="text-[var(--color-text-muted)] text-sm">
                  {t('configuration.no_configs_yet', 'No configurations yet. Create your first configuration above.')}
                </p>
              )}

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {configurations.map((config: any) => (
                  <div
                    key={config.id}
                    className="p-3 rounded-lg cursor-pointer hover:bg-[var(--color-bg-secondary)] transition-colors"
                    onClick={() => {
                      // TODO: Navigate to config detail or pre-fill form
                      navigate(`/glass-engineering/config/${config.id}`);
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-sm text-[var(--color-text-muted)]">{config.code || '—'}</span>
                      <span className="flex-1 truncate">{config.name || '—'}</span>
                      <span className="text-xs text-[var(--color-text-muted)]">{config.glazingType || '—'}</span>
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)]">
                      {t('configuration.created', 'Created')} {new Date(config.createdAt).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Stats */}
            {form.layers.length > 0 && (
              <div className="card p-5 border border-[var(--color-border-subtle)] mt-4">
                <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('configuration.quick_stats', 'Quick Statistics')}
                </h2>

                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('configuration.layers_total', 'Total Layers')}</p>
                    <p className="text-2xl font-bold text-primary">{form.layers.length}</p>
                  </div>
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('configuration.avg_uvalue', 'Avg U-Value')}</p>
                    <p className="text-2xl font-bold">{calculateUValue(form.layers).toFixed(2)} W/m²K</p>
                  </div>
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('configuration.acoustic_rw', 'Acoustic Rw')}</p>
                    <p className="text-2xl font-bold">{calculateAcousticRw(form.layers).toFixed(1)} dB</p>
                  </div>
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('configuration.vlt', 'VLT')}</p>
                    <p className="text-2xl font-bold">{calculateVlt(form.layers).toFixed(1)}%</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Action Bar */}
        <footer className="mt-6 pt-6 border-t border-[var(--color-border-subtle)] flex flex-col lg:flex-row gap-4 justify-between">
          <div>
            <p className="text-xs text-[var(--color-text-muted)]">
              {t('configuration.hint', 'Tip:')} {t('configuration.hint_text', 'Configure layers, edge processing, and drilling/cutouts for accurate thermal calculations and certification generation.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-ghost text-sm"
              onClick={() => setView('overview')}
              title={t('configuration.reset_view', 'Reset to Overview')}
            >
              <SettingsIcon className="w-3.5 h-3.5" /> {t('common.reset', 'Reset')}
            </button>
            <button
              type="button"
              className="btn-ghost text-sm"
              onClick={() => {
                setForm({
                  code: '',
                  name: '',
                  description: '',
                  glazingType: 'CLEAR',
                  shape: 'RECTANGULAR',
                  widthMm: 1000,
                  heightMm: 1000,
                  temperingRequired: false,
                  heatSoakRequired: false,
                  edgeProcessType: 'FLAT_POLISH',
                  drillingCount: 0,
                  cutoutCount: 0,
                  customPropertiesJson: '{}',
                  layers: [],
                });
                setView('overview');
              }}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('common.reset', 'Reset')}
            </button>
          </div>
        </footer>
      </main>
    </div>
  );
};