import { useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Cog,
  Edit3,
  Layers,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  glassConfigurationApi,
  type GlassConfigurationCreatePayload,
  type GlassConfigurationRecord,
  type GlassLayerPayload,
} from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

type GlazingType = GlassConfigurationRecord['glazing_type'];
type LayerType = GlassLayerPayload['layer_type'];
type InspectorTab = 'buildup' | 'bom' | 'routing';

const GLAZING_TYPES: ReadonlyArray<GlazingType> = ['SINGLE', 'DOUBLE', 'TRIPLE', 'LAMINATED', 'CUSTOM'];
const LAYER_TYPES: ReadonlyArray<{ value: LayerType; label: string }> = [
  { value: 'GLASS_PANE', label: 'Glass Pane' },
  { value: 'SPACER_CAVITY', label: 'Spacer Cavity' },
  { value: 'PVB_INTERLAYER', label: 'PVB Interlayer' },
  { value: 'SGP_INTERLAYER', label: 'SGP Interlayer' },
  { value: 'COATING', label: 'Coating' },
];
const EDGE_PROCESS_OPTIONS = ['SEAMED', 'FLAT_POLISHED', 'BEVELED', 'MITERED', 'PENCIL_POLISHED'] as const;

interface ConfigurationFormState {
  code: string;
  name: string;
  description: string;
  glazing_type: GlazingType;
  shape: string;
  width_mm: number;
  height_mm: number;
  tempering_required: boolean;
  heat_soak_required: boolean;
  edge_process_type: string;
  drilling_count: number;
  cutout_count: number;
  layers: GlassLayerPayload[];
}

function createDefaultForm(): ConfigurationFormState {
  return {
    code: '',
    name: '',
    description: '',
    glazing_type: 'DOUBLE',
    shape: 'RECTANGLE',
    width_mm: 1200,
    height_mm: 2400,
    tempering_required: true,
    heat_soak_required: false,
    edge_process_type: 'FLAT_POLISHED',
    drilling_count: 0,
    cutout_count: 0,
    layers: [
      {
        layer_sequence: 1,
        layer_type: 'GLASS_PANE',
        glass_type: 'CLEAR_FLOAT',
        thickness_mm: 6,
        tint: 'CLEAR',
        coating: 'LOW_E',
      },
      {
        layer_sequence: 2,
        layer_type: 'SPACER_CAVITY',
        thickness_mm: 16,
        spacer_material: 'WARM_EDGE',
        gas_fill: 'ARGON_90',
      },
      {
        layer_sequence: 3,
        layer_type: 'GLASS_PANE',
        glass_type: 'CLEAR_FLOAT',
        thickness_mm: 6,
        tint: 'CLEAR',
      },
    ],
  };
}

function formFromRecord(record: GlassConfigurationRecord): ConfigurationFormState {
  return {
    code: record.code,
    name: record.name,
    description: record.description ?? '',
    glazing_type: record.glazing_type,
    shape: record.shape || 'RECTANGLE',
    width_mm: Number(record.width_mm) || 1200,
    height_mm: Number(record.height_mm) || 2400,
    tempering_required: Boolean(record.tempering_required),
    heat_soak_required: Boolean(record.heat_soak_required),
    edge_process_type: record.edge_process_type ?? 'FLAT_POLISHED',
    drilling_count: record.drilling_count ?? 0,
    cutout_count: record.cutout_count ?? 0,
    layers: record.layers.length
      ? record.layers.map((layer, index) => ({
          layer_sequence: layer.layer_sequence || index + 1,
          layer_type: layer.layer_type,
          material_id: layer.material_id ?? null,
          glass_type: layer.glass_type ?? '',
          thickness_mm: Number(layer.thickness_mm) || 0,
          tint: layer.tint ?? '',
          coating: layer.coating ?? '',
          spacer_material: layer.spacer_material ?? '',
          gas_fill: layer.gas_fill ?? '',
          interlayer_type: layer.interlayer_type ?? '',
        }))
      : createDefaultForm().layers,
  };
}

function statusBadgeStyle(status: string): string {
  switch (status) {
    case 'APPROVED':
    case 'VALID':
      return 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)] border-[var(--color-status-success-border)]';
    case 'VALIDATED':
    case 'PENDING':
      return 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)] border-[var(--color-status-info-border)]';
    case 'WARNING':
      return 'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)] border-[var(--color-status-warning-border)]';
    case 'INVALID':
      return 'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)] border-[var(--color-status-danger-border)]';
    default:
      return 'bg-[var(--color-status-neutral-bg)] text-[var(--color-status-neutral-text)] border-[var(--color-status-neutral-border)]';
  }
}

function layerColorClass(type: LayerType): string {
  switch (type) {
    case 'GLASS_PANE':
      return 'bg-[#dbeafe] border-[#60a5fa] text-[#1e3a8a]';
    case 'SPACER_CAVITY':
      return 'bg-[#f1f5f9] border-[#94a3b8] text-[#334155]';
    case 'PVB_INTERLAYER':
    case 'SGP_INTERLAYER':
      return 'bg-[#fef3c7] border-[#f59e0b] text-[#78350f]';
    case 'COATING':
      return 'bg-[#ccfbf1] border-[#14b8a6] text-[#134e4a]';
  }
}

export function ConfigurationPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [glazingFilter, setGlazingFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('buildup');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<GlassConfigurationRecord | null>(null);
  const [formState, setFormState] = useState<ConfigurationFormState>(createDefaultForm);
  const [formError, setFormError] = useState<string | null>(null);

  const configsQuery = useQuery({
    queryKey: ['glass-configurations'],
    queryFn: () => glassConfigurationApi.list(),
  });

  const configurations = useMemo(() => configsQuery.data ?? [], [configsQuery.data]);

  const filteredConfigurations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return configurations.filter((cfg) => {
      if (glazingFilter !== 'ALL' && cfg.glazing_type !== glazingFilter) return false;
      if (statusFilter !== 'ALL' && cfg.status !== statusFilter) return false;
      if (!q) return true;
      return (
        cfg.code.toLowerCase().includes(q) ||
        cfg.name.toLowerCase().includes(q) ||
        (cfg.description ?? '').toLowerCase().includes(q)
      );
    });
  }, [configurations, searchQuery, glazingFilter, statusFilter]);

  const selectedConfig = useMemo(() => {
    if (!filteredConfigurations.length) return null;
    if (selectedId) {
      const exact = filteredConfigurations.find((c) => c.id === selectedId);
      if (exact) return exact;
    }
    return filteredConfigurations[0];
  }, [filteredConfigurations, selectedId]);

  const metrics = useMemo(() => {
    const total = configurations.length;
    const approved = configurations.filter((c) => c.status === 'APPROVED').length;
    const withUValue = configurations.filter((c) => typeof c.u_value_wm2k === 'number' && c.u_value_wm2k > 0);
    const avgUValue = withUValue.length
      ? withUValue.reduce((sum, c) => sum + Number(c.u_value_wm2k ?? 0), 0) / withUValue.length
      : 0;
    const temperedCount = configurations.filter((c) => c.tempering_required).length;
    return { total, approved, avgUValue, temperedCount };
  }, [configurations]);

  const saveMutation = useMutation({
    mutationFn: async (payload: ConfigurationFormState) => {
      const normalizedLayers: GlassLayerPayload[] = payload.layers.map((layer, index) => ({
        layer_sequence: index + 1,
        layer_type: layer.layer_type,
        glass_type: layer.glass_type?.trim() || undefined,
        thickness_mm: Number(layer.thickness_mm),
        tint: layer.tint?.trim() || undefined,
        coating: layer.coating?.trim() || undefined,
        spacer_material: layer.spacer_material?.trim() || undefined,
        gas_fill: layer.gas_fill?.trim() || undefined,
        interlayer_type: layer.interlayer_type?.trim() || undefined,
      }));

      if (editingRecord) {
        return glassConfigurationApi.update(editingRecord.id, {
          name: payload.name.trim(),
          description: payload.description.trim() || undefined,
          glazing_type: payload.glazing_type,
          shape: payload.shape.trim() || 'RECTANGLE',
          width_mm: Number(payload.width_mm),
          height_mm: Number(payload.height_mm),
          tempering_required: payload.tempering_required,
          heat_soak_required: payload.heat_soak_required,
          edge_process_type: payload.edge_process_type || undefined,
          drilling_count: Number(payload.drilling_count) || 0,
          cutout_count: Number(payload.cutout_count) || 0,
          layers: normalizedLayers,
          expected_version: editingRecord.version,
        });
      }

      const createPayload: GlassConfigurationCreatePayload = {
        code: payload.code.trim().toUpperCase(),
        name: payload.name.trim(),
        description: payload.description.trim() || undefined,
        glazing_type: payload.glazing_type,
        shape: payload.shape.trim() || 'RECTANGLE',
        width_mm: Number(payload.width_mm),
        height_mm: Number(payload.height_mm),
        tempering_required: payload.tempering_required,
        heat_soak_required: payload.heat_soak_required,
        edge_process_type: payload.edge_process_type || undefined,
        drilling_count: Number(payload.drilling_count) || 0,
        cutout_count: Number(payload.cutout_count) || 0,
        layers: normalizedLayers,
      };
      return glassConfigurationApi.create(createPayload);
    },
    onSuccess: (saved) => {
      void queryClient.invalidateQueries({ queryKey: ['glass-configurations'] });
      setSelectedId(saved.id);
      setModalOpen(false);
      setEditingRecord(null);
      toast.success(
        editingRecord ? 'Configuration updated' : 'Configuration created',
        `${saved.code} — ${saved.name} saved with ${saved.layers.length} layer(s).`
      );
    },
    onError: (error: unknown) => {
      const message = getApiErrorMessage(error, 'Unable to save glass configuration.');
      setFormError(message);
      toast.error('Save failed', message);
    },
  });

  const validateMutation = useMutation({
    mutationFn: (id: string) => glassConfigurationApi.validate(id),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['glass-configurations'] });
      if (result.valid) {
        toast.success(
          'Engineering validation passed',
          `Total thickness ${Number(result.total_thickness_mm).toFixed(1)} mm · U-value ${Number(result.estimated_u_value_wm2k).toFixed(2)} W/m²K.`
        );
      } else {
        toast.error(
          'Validation issues detected',
          `${result.issues.length} engineering issue(s) flagged on this buildup.`
        );
      }
    },
    onError: (error: unknown) =>
      toast.error('Validation failed', getApiErrorMessage(error, 'Could not validate configuration.')),
  });

  const bomRoutingMutation = useMutation({
    mutationFn: (id: string) => glassConfigurationApi.generateBomAndRouting(id),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['glass-configurations'] });
      setInspectorTab('bom');
      toast.success(
        'BOM & routing generated',
        `${result.bom.length} BOM item(s) and ${result.routing.length} routing step(s) calculated.`
      );
    },
    onError: (error: unknown) =>
      toast.error(
        'Generation failed',
        getApiErrorMessage(error, 'Could not generate BOM and routing.')
      ),
  });

  const approveMutation = useMutation({
    mutationFn: (cfg: GlassConfigurationRecord) =>
      glassConfigurationApi.approve(cfg.id, cfg.version),
    onSuccess: (approved) => {
      void queryClient.invalidateQueries({ queryKey: ['glass-configurations'] });
      toast.success(
        'Configuration approved',
        `${approved.code} is now approved for estimation and production release.`
      );
    },
    onError: (error: unknown) =>
      toast.error('Approval failed', getApiErrorMessage(error, 'Could not approve configuration.')),
  });

  const openCreateModal = () => {
    setEditingRecord(null);
    setFormState(createDefaultForm());
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (record: GlassConfigurationRecord) => {
    setEditingRecord(record);
    setFormState(formFromRecord(record));
    setFormError(null);
    setModalOpen(true);
  };

  const updateLayer = (index: number, patch: Partial<GlassLayerPayload>) => {
    setFormState((prev) => ({
      ...prev,
      layers: prev.layers.map((layer, idx) => (idx === index ? { ...layer, ...patch } : layer)),
    }));
  };

  const addLayer = () => {
    setFormState((prev) => ({
      ...prev,
      layers: [
        ...prev.layers,
        {
          layer_sequence: prev.layers.length + 1,
          layer_type: 'GLASS_PANE',
          glass_type: 'CLEAR_FLOAT',
          thickness_mm: 6,
          tint: 'CLEAR',
        },
      ],
    }));
  };

  const removeLayer = (index: number) => {
    setFormState((prev) => {
      if (prev.layers.length <= 1) return prev;
      return {
        ...prev,
        layers: prev.layers
          .filter((_, idx) => idx !== index)
          .map((layer, idx) => ({ ...layer, layer_sequence: idx + 1 })),
      };
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!editingRecord && !formState.code.trim()) {
      setFormError('Configuration code is required.');
      return;
    }
    if (!formState.name.trim()) {
      setFormError('Configuration name is required.');
      return;
    }
    if (formState.width_mm < 10 || formState.height_mm < 10) {
      setFormError('Width and height must be at least 10 mm.');
      return;
    }
    if (formState.layers.length === 0) {
      setFormError('At least one glass or spacer layer is required.');
      return;
    }
    if (formState.layers.some((l) => !Number.isFinite(l.thickness_mm) || l.thickness_mm <= 0)) {
      setFormError('Every layer must have a positive thickness in mm.');
      return;
    }

    saveMutation.mutate(formState);
  };

  const formTotalThickness = useMemo(
    () => formState.layers.reduce((sum, l) => sum + (Number(l.thickness_mm) || 0), 0),
    [formState.layers]
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-border-subtle)] pb-4">
        <div>
          <h1 className="text-display-sm text-[var(--color-text-primary)]">
            Glass Configurations
          </h1>
          <p className="text-body-sm text-[var(--color-text-secondary)] mt-1">
            Define glazing buildups, run thermal &amp; structural validation, and generate manufacturing BOM and routing.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={() => void configsQuery.refetch()}
            disabled={configsQuery.isFetching}
          >
            Refresh
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={openCreateModal}
          >
            New Configuration
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Total Buildups</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
            {metrics.total}
          </div>
          <div className="mt-1 text-caption text-[var(--color-text-secondary)]">
            Active tenant specifications
          </div>
        </div>

        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Approved for Production</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-status-success-text)]">
            {metrics.approved}
          </div>
          <div className="mt-1 text-caption text-[var(--color-text-secondary)]">
            {metrics.total > 0 ? `${Math.round((metrics.approved / metrics.total) * 100)}% release-ready` : 'No specifications yet'}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Avg. U-Value</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
            {metrics.avgUValue > 0 ? metrics.avgUValue.toFixed(2) : '—'}
            <span className="ml-1 text-xs font-normal text-[var(--color-text-muted)]">W/m²K</span>
          </div>
          <div className="mt-1 text-caption text-[var(--color-text-secondary)]">
            Thermal transmittance across catalog
          </div>
        </div>

        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Tempered Specs</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
            {metrics.temperedCount}
          </div>
          <div className="mt-1 text-caption text-[var(--color-text-secondary)]">
            Require furnace tempering stage
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--color-text-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by code, name, or specification..."
            aria-label="Search glass configurations"
            className="h-9 w-full rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] pl-9 pr-3 text-body-sm text-[var(--color-text-primary)] focus:border-[var(--color-border-focus)] focus:outline-none"
          />
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Filter by glazing type"
            value={glazingFilter}
            onChange={(e) => setGlazingFilter(e.target.value)}
            className="h-9 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-body-sm text-[var(--color-text-primary)]"
          >
            <option value="ALL">All Glazing Types</option>
            {GLAZING_TYPES.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-body-sm text-[var(--color-text-primary)]"
          >
            <option value="ALL">All Statuses</option>
            <option value="DRAFT">Draft</option>
            <option value="VALIDATED">Validated</option>
            <option value="APPROVED">Approved</option>
          </select>
        </div>
      </div>

      {/* Main Content: Loading / Error / Empty / Split Master-Detail */}
      {configsQuery.isLoading ? (
        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-8 text-center">
          <p className="text-body-sm text-[var(--color-text-secondary)]">
            Loading glass configurations...
          </p>
        </div>
      ) : configsQuery.isError ? (
        <div className="rounded-lg border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 text-[var(--color-status-danger-text)]" />
              <div>
                <h2 className="text-heading-sm text-[var(--color-status-danger-text)]">
                  Unable to load glass configurations
                </h2>
                <p className="mt-1 text-body-sm text-[var(--color-text-secondary)]">
                  {getApiErrorMessage(configsQuery.error, 'The configuration catalog could not be retrieved.')}
                </p>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void configsQuery.refetch()}>
              Retry
            </Button>
          </div>
        </div>
      ) : filteredConfigurations.length === 0 ? (
        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-10 text-center">
          <Layers className="mx-auto h-10 w-10 text-[var(--color-text-muted)]" />
          <h2 className="mt-3 text-heading-md text-[var(--color-text-primary)]">
            No glass configurations found
          </h2>
          <p className="mt-1 text-body-sm text-[var(--color-text-secondary)]">
            {configurations.length === 0
              ? 'Create your first DGU, laminated, or monolithic glazing buildup to begin BOM and routing engineering.'
              : 'Adjust your search or status filters to see matching configurations.'}
          </p>
          <div className="mt-4">
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={openCreateModal}>
              New Configuration
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Specification Catalog Table */}
          <div className="xl:col-span-6 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--color-border-subtle)] px-4 py-3 flex items-center justify-between">
              <h2 className="text-heading-sm text-[var(--color-text-primary)]">
                Specification Catalog
              </h2>
              <span className="font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
                {filteredConfigurations.length} item(s)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-neutral-50)] text-caption text-[var(--color-text-secondary)]">
                    <th className="px-4 py-2.5 font-semibold">Code / Name</th>
                    <th className="px-3 py-2.5 font-semibold">Type</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Thickness</th>
                    <th className="px-3 py-2.5 font-semibold text-right">U-Value</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)] text-body-sm">
                  {filteredConfigurations.map((cfg) => {
                    const isSelected = selectedConfig?.id === cfg.id;
                    return (
                      <tr
                        key={cfg.id}
                        onClick={() => setSelectedId(cfg.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[var(--color-brand-primary-light)]'
                            : 'hover:bg-[var(--color-bg-surface-hover)]'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="font-mono text-xs font-semibold text-[var(--color-brand-primary-text)]">
                            {cfg.code}
                          </div>
                          <div className="font-medium text-[var(--color-text-primary)]">
                            {cfg.name}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-caption text-[var(--color-text-secondary)]">
                          {cfg.glazing_type}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[var(--color-text-primary)]">
                          {Number(cfg.total_thickness_mm).toFixed(1)} mm
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-xs tabular-nums text-[var(--color-text-primary)]">
                          {typeof cfg.u_value_wm2k === 'number' ? Number(cfg.u_value_wm2k).toFixed(2) : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${statusBadgeStyle(cfg.status)}`}
                          >
                            {cfg.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Engineering Inspector */}
          {selectedConfig && (
            <div className="xl:col-span-6 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] flex flex-col">
              <div className="border-b border-[var(--color-border-subtle)] px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--color-brand-primary-text)]">
                      {selectedConfig.code}
                    </span>
                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${statusBadgeStyle(selectedConfig.status)}`}
                    >
                      {selectedConfig.status}
                    </span>
                    <span
                      className={`inline-flex items-center rounded border px-2 py-0.5 text-xs font-medium ${statusBadgeStyle(selectedConfig.validation_status)}`}
                    >
                      {selectedConfig.validation_status}
                    </span>
                  </div>
                  <h2 className="mt-1 text-heading-md text-[var(--color-text-primary)]">
                    {selectedConfig.name}
                  </h2>
                  <p className="mt-0.5 text-caption text-[var(--color-text-secondary)]">
                    {selectedConfig.glazing_type} · {selectedConfig.width_mm} × {selectedConfig.height_mm} mm ·{' '}
                    {Number(selectedConfig.total_thickness_mm).toFixed(1)} mm total · v{selectedConfig.version}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Edit3 className="w-3.5 h-3.5" />}
                    onClick={() => openEditModal(selectedConfig)}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<ClipboardCheck className="w-3.5 h-3.5" />}
                    loading={validateMutation.isPending}
                    onClick={() => validateMutation.mutate(selectedConfig.id)}
                  >
                    Validate
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    leftIcon={<Cog className="w-3.5 h-3.5" />}
                    loading={bomRoutingMutation.isPending}
                    onClick={() => bomRoutingMutation.mutate(selectedConfig.id)}
                  >
                    Generate BOM
                  </Button>
                  {selectedConfig.status !== 'APPROVED' && (
                    <Button
                      variant="success"
                      size="sm"
                      leftIcon={<ShieldCheck className="w-3.5 h-3.5" />}
                      loading={approveMutation.isPending}
                      onClick={() => approveMutation.mutate(selectedConfig)}
                    >
                      Approve
                    </Button>
                  )}
                </div>
              </div>

              {/* Inspector Tabs */}
              <div className="border-b border-[var(--color-border-subtle)] px-5 flex gap-6 text-body-sm">
                {(
                  [
                    { key: 'buildup', label: `Buildup & Thermal (${selectedConfig.layers.length})` },
                    { key: 'bom', label: `BOM (${selectedConfig.bom.length})` },
                    { key: 'routing', label: `Routing (${selectedConfig.routing.length})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setInspectorTab(tab.key)}
                    className={`border-b-2 py-2.5 font-medium transition-colors ${
                      inspectorTab === tab.key
                        ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-primary)]'
                        : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="p-5 space-y-5">
                {inspectorTab === 'buildup' && (
                  <>
                    {/* Thermal & Optical Summary */}
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded border border-[var(--color-border-subtle)] px-3 py-2">
                        <div className="text-caption text-[var(--color-text-muted)]">U-Value</div>
                        <div className="font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {typeof selectedConfig.u_value_wm2k === 'number'
                            ? `${Number(selectedConfig.u_value_wm2k).toFixed(2)} W/m²K`
                            : '—'}
                        </div>
                      </div>
                      <div className="rounded border border-[var(--color-border-subtle)] px-3 py-2">
                        <div className="text-caption text-[var(--color-text-muted)]">Acoustic</div>
                        <div className="font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {typeof selectedConfig.acoustic_db === 'number'
                            ? `${Number(selectedConfig.acoustic_db).toFixed(1)} dB`
                            : '—'}
                        </div>
                      </div>
                      <div className="rounded border border-[var(--color-border-subtle)] px-3 py-2">
                        <div className="text-caption text-[var(--color-text-muted)]">Light Trans.</div>
                        <div className="font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {typeof selectedConfig.light_transmission_pct === 'number'
                            ? `${Number(selectedConfig.light_transmission_pct).toFixed(0)}%`
                            : '—'}
                        </div>
                      </div>
                      <div className="rounded border border-[var(--color-border-subtle)] px-3 py-2">
                        <div className="text-caption text-[var(--color-text-muted)]">SHGC</div>
                        <div className="font-mono text-sm font-semibold tabular-nums text-[var(--color-text-primary)]">
                          {typeof selectedConfig.shgc === 'number'
                            ? Number(selectedConfig.shgc).toFixed(2)
                            : '—'}
                        </div>
                      </div>
                    </div>

                    {/* Visual Cross-Section Layer Stack */}
                    <div>
                      <h3 className="text-heading-sm text-[var(--color-text-primary)] mb-2">
                        Cross-Section Layer Stack
                      </h3>
                      <div className="space-y-2">
                        {selectedConfig.layers.map((layer) => (
                          <div
                            key={layer.id}
                            className={`flex items-center justify-between rounded border px-3 py-2 text-body-sm ${layerColorClass(layer.layer_type)}`}
                          >
                            <div className="flex items-center gap-3">
                              <span className="font-mono text-xs font-semibold">
                                L{layer.layer_sequence}
                              </span>
                              <div>
                                <div className="font-semibold">{layer.layer_type.replace(/_/g, ' ')}</div>
                                <div className="text-xs opacity-85">
                                  {[
                                    layer.glass_type,
                                    layer.tint,
                                    layer.coating,
                                    layer.spacer_material,
                                    layer.gas_fill,
                                    layer.interlayer_type,
                                  ]
                                    .filter(Boolean)
                                    .join(' · ') || 'Standard material'}
                                </div>
                              </div>
                            </div>
                            <span className="font-mono text-xs font-semibold tabular-nums">
                              {Number(layer.thickness_mm).toFixed(2)} mm
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Process Attributes */}
                    <div className="grid grid-cols-2 gap-3 border-t border-[var(--color-border-subtle)] pt-4 text-body-sm sm:grid-cols-4">
                      <div>
                        <span className="block text-caption text-[var(--color-text-muted)]">Tempering</span>
                        <span className="font-medium text-[var(--color-text-primary)]">
                          {selectedConfig.tempering_required ? 'Required' : 'Annealed'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-caption text-[var(--color-text-muted)]">Heat Soak</span>
                        <span className="font-medium text-[var(--color-text-primary)]">
                          {selectedConfig.heat_soak_required ? 'Required' : 'No'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-caption text-[var(--color-text-muted)]">Edge Work</span>
                        <span className="font-medium text-[var(--color-text-primary)]">
                          {selectedConfig.edge_process_type ?? 'SEAMED'}
                        </span>
                      </div>
                      <div>
                        <span className="block text-caption text-[var(--color-text-muted)]">CNC Holes / Cutouts</span>
                        <span className="font-mono text-xs font-medium tabular-nums text-[var(--color-text-primary)]">
                          {selectedConfig.drilling_count} / {selectedConfig.cutout_count}
                        </span>
                      </div>
                    </div>

                    {/* Validation Issues */}
                    {selectedConfig.validation_issues.length > 0 && (
                      <div className="border-t border-[var(--color-border-subtle)] pt-4">
                        <h3 className="text-heading-sm text-[var(--color-text-primary)] mb-2">
                          Validation Findings
                        </h3>
                        <ul className="space-y-1.5">
                          {selectedConfig.validation_issues.map((issue, idx) => (
                            <li
                              key={`${issue.code}-${idx}`}
                              className="flex items-start gap-2 rounded border border-[var(--color-border-subtle)] px-3 py-2 text-body-sm"
                            >
                              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-warning-icon)]" />
                              <div>
                                <span className="font-mono text-xs font-semibold mr-2">
                                  [{issue.severity}] {issue.code}
                                </span>
                                <span className="text-[var(--color-text-secondary)]">{issue.message}</span>
                              </div>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </>
                )}

                {inspectorTab === 'bom' && (
                  <div>
                    {selectedConfig.bom.length === 0 ? (
                      <div className="rounded border border-dashed border-[var(--color-border-default)] p-6 text-center">
                        <p className="text-body-sm text-[var(--color-text-secondary)]">
                          No BOM generated yet. Run Generate BOM to calculate glass panes, spacer, desiccant, and sealant quantities.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-body-sm">
                          <thead>
                            <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-neutral-50)] text-caption text-[var(--color-text-secondary)]">
                              <th className="px-3 py-2">#</th>
                              <th className="px-3 py-2">Material</th>
                              <th className="px-3 py-2">Description</th>
                              <th className="px-3 py-2 text-right">Qty</th>
                              <th className="px-3 py-2">Unit</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border-subtle)]">
                            {selectedConfig.bom.map((item) => (
                              <tr key={`${item.line_no}-${item.material_code}`}>
                                <td className="px-3 py-2 font-mono text-xs tabular-nums">{item.line_no}</td>
                                <td className="px-3 py-2 font-mono text-xs font-medium">{item.material_code}</td>
                                <td className="px-3 py-2">{item.description}</td>
                                <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                                  {Number(item.quantity).toFixed(3)}
                                </td>
                                <td className="px-3 py-2 text-caption text-[var(--color-text-secondary)]">
                                  {item.unit}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {inspectorTab === 'routing' && (
                  <div>
                    {selectedConfig.routing.length === 0 ? (
                      <div className="rounded border border-dashed border-[var(--color-border-default)] p-6 text-center">
                        <p className="text-body-sm text-[var(--color-text-secondary)]">
                          No manufacturing routing generated yet. Run Generate BOM to compute work-center stages and cycle times.
                        </p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-body-sm">
                          <thead>
                            <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-neutral-50)] text-caption text-[var(--color-text-secondary)]">
                              <th className="px-3 py-2">Seq</th>
                              <th className="px-3 py-2">Operation</th>
                              <th className="px-3 py-2">Work Center</th>
                              <th className="px-3 py-2 text-right">Est. Min</th>
                              <th className="px-3 py-2 text-right">Rate</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border-subtle)]">
                            {selectedConfig.routing.map((step) => (
                              <tr key={`${step.sequence}-${step.operation_code}`}>
                                <td className="px-3 py-2 font-mono text-xs tabular-nums">{step.sequence}</td>
                                <td className="px-3 py-2">
                                  <div className="font-medium text-[var(--color-text-primary)]">
                                    {step.operation_name}
                                  </div>
                                  <div className="font-mono text-xs text-[var(--color-text-muted)]">
                                    {step.stage} · {step.operation_code}
                                  </div>
                                </td>
                                <td className="px-3 py-2 font-mono text-xs">{step.work_center_code ?? '—'}</td>
                                <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                                  {Number(step.estimated_minutes).toFixed(1)}
                                </td>
                                <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                                  {Number(step.rate_per_unit).toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                )}

                {selectedConfig.approved_by && (
                  <div className="flex items-center gap-2 border-t border-[var(--color-border-subtle)] pt-3 text-caption text-[var(--color-status-success-text)]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      Approved by <strong>{selectedConfig.approved_by}</strong>
                      {selectedConfig.approved_at ? ` on ${new Date(selectedConfig.approved_at).toLocaleDateString()}` : ''}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--color-bg-modal-backdrop)] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="glass-config-modal-title"
        >
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-6 py-4">
              <div>
                <h2 id="glass-config-modal-title" className="text-heading-lg text-[var(--color-text-primary)]">
                  {editingRecord ? `Edit Configuration — ${editingRecord.code}` : 'New Glass Configuration'}
                </h2>
                <p className="text-caption text-[var(--color-text-secondary)]">
                  Calculated stack thickness:{' '}
                  <span className="font-mono font-semibold tabular-nums">
                    {formTotalThickness.toFixed(2)} mm
                  </span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-primary)] hover:text-[var(--color-text-primary)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-6">
              {formError && (
                <div className="rounded border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-body-sm text-[var(--color-status-danger-text)]">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-code">
                    Specification Code *
                  </label>
                  <input
                    id="cfg-code"
                    type="text"
                    required
                    disabled={Boolean(editingRecord)}
                    value={formState.code}
                    onChange={(e) => setFormState((prev) => ({ ...prev, code: e.target.value }))}
                    placeholder="DGU-28-LOWE"
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 font-mono text-body-sm disabled:bg-[var(--color-neutral-100)]"
                  />
                </div>
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-name">
                    Configuration Name *
                  </label>
                  <input
                    id="cfg-name"
                    type="text"
                    required
                    value={formState.name}
                    onChange={(e) => setFormState((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="28mm Double Glazed Low-E Argon"
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 text-body-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-type">
                    Glazing Type
                  </label>
                  <select
                    id="cfg-type"
                    value={formState.glazing_type}
                    onChange={(e) =>
                      setFormState((prev) => ({ ...prev, glazing_type: e.target.value as GlazingType }))
                    }
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-2.5 text-body-sm"
                  >
                    {GLAZING_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-width">
                    Width (mm) *
                  </label>
                  <input
                    id="cfg-width"
                    type="number"
                    min={10}
                    required
                    value={formState.width_mm}
                    onChange={(e) => setFormState((prev) => ({ ...prev, width_mm: Number(e.target.value) }))}
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 font-mono text-body-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-height">
                    Height (mm) *
                  </label>
                  <input
                    id="cfg-height"
                    type="number"
                    min={10}
                    required
                    value={formState.height_mm}
                    onChange={(e) => setFormState((prev) => ({ ...prev, height_mm: Number(e.target.value) }))}
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 font-mono text-body-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-edge">
                    Edge Process
                  </label>
                  <select
                    id="cfg-edge"
                    value={formState.edge_process_type}
                    onChange={(e) => setFormState((prev) => ({ ...prev, edge_process_type: e.target.value }))}
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-2.5 text-body-sm"
                  >
                    {EDGE_PROCESS_OPTIONS.map((edge) => (
                      <option key={edge} value={edge}>
                        {edge.replace(/_/g, ' ')}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                <label className="flex items-center gap-2 text-body-sm text-[var(--color-text-primary)]">
                  <input
                    type="checkbox"
                    checked={formState.tempering_required}
                    onChange={(e) => setFormState((prev) => ({ ...prev, tempering_required: e.target.checked }))}
                  />
                  Tempering Required
                </label>
                <label className="flex items-center gap-2 text-body-sm text-[var(--color-text-primary)]">
                  <input
                    type="checkbox"
                    checked={formState.heat_soak_required}
                    onChange={(e) => setFormState((prev) => ({ ...prev, heat_soak_required: e.target.checked }))}
                  />
                  Heat Soak Test
                </label>
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-drills">
                    Drilling Holes
                  </label>
                  <input
                    id="cfg-drills"
                    type="number"
                    min={0}
                    value={formState.drilling_count}
                    onChange={(e) => setFormState((prev) => ({ ...prev, drilling_count: Number(e.target.value) }))}
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 font-mono text-body-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="cfg-cutouts">
                    CNC Cutouts
                  </label>
                  <input
                    id="cfg-cutouts"
                    type="number"
                    min={0}
                    value={formState.cutout_count}
                    onChange={(e) => setFormState((prev) => ({ ...prev, cutout_count: Number(e.target.value) }))}
                    className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 font-mono text-body-sm tabular-nums"
                  />
                </div>
              </div>

              {/* Layer Stack Editor */}
              <div className="border-t border-[var(--color-border-subtle)] pt-4">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-heading-sm text-[var(--color-text-primary)]">
                    Layer Stack ({formState.layers.length})
                  </h3>
                  <Button type="button" variant="secondary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={addLayer}>
                    Add Layer
                  </Button>
                </div>
                <div className="space-y-2.5">
                  {formState.layers.map((layer, index) => (
                    <div
                      key={index}
                      className="grid grid-cols-1 gap-2 rounded border border-[var(--color-border-subtle)] p-3 sm:grid-cols-12 sm:items-end"
                    >
                      <div className="sm:col-span-3">
                        <label className="block text-caption text-[var(--color-text-muted)] mb-1">
                          Layer {index + 1} Type
                        </label>
                        <select
                          value={layer.layer_type}
                          onChange={(e) => updateLayer(index, { layer_type: e.target.value as LayerType })}
                          className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 text-xs"
                        >
                          {LAYER_TYPES.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-caption text-[var(--color-text-muted)] mb-1">
                          Thickness (mm)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min={0.1}
                          value={layer.thickness_mm}
                          onChange={(e) => updateLayer(index, { thickness_mm: Number(e.target.value) })}
                          className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-caption text-[var(--color-text-muted)] mb-1">
                          {layer.layer_type === 'SPACER_CAVITY' ? 'Spacer / Gas' : 'Glass / Interlayer'}
                        </label>
                        {layer.layer_type === 'SPACER_CAVITY' ? (
                          <input
                            type="text"
                            value={layer.gas_fill ?? ''}
                            onChange={(e) => updateLayer(index, { gas_fill: e.target.value })}
                            placeholder="ARGON_90"
                            className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 text-xs"
                          />
                        ) : (
                          <input
                            type="text"
                            value={layer.glass_type ?? ''}
                            onChange={(e) => updateLayer(index, { glass_type: e.target.value })}
                            placeholder="CLEAR_FLOAT"
                            className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 text-xs"
                          />
                        )}
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block text-caption text-[var(--color-text-muted)] mb-1">
                          {layer.layer_type === 'SPACER_CAVITY' ? 'Spacer Material' : 'Coating / Tint'}
                        </label>
                        {layer.layer_type === 'SPACER_CAVITY' ? (
                          <input
                            type="text"
                            value={layer.spacer_material ?? ''}
                            onChange={(e) => updateLayer(index, { spacer_material: e.target.value })}
                            placeholder="WARM_EDGE"
                            className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 text-xs"
                          />
                        ) : (
                          <input
                            type="text"
                            value={layer.coating ?? ''}
                            onChange={(e) => updateLayer(index, { coating: e.target.value })}
                            placeholder="LOW_E"
                            className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 text-xs"
                          />
                        )}
                      </div>
                      <div className="sm:col-span-1 flex justify-end">
                        <button
                          type="button"
                          aria-label={`Remove layer ${index + 1}`}
                          disabled={formState.layers.length <= 1}
                          onClick={() => removeLayer(index)}
                          className="h-8 w-8 inline-flex items-center justify-center rounded border border-[var(--color-border-default)] text-[var(--color-text-muted)] hover:text-[var(--color-status-danger-text)] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-[var(--color-border-subtle)] pt-4">
                <Button type="button" variant="secondary" size="sm" onClick={() => setModalOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" loading={saveMutation.isPending}>
                  {editingRecord ? 'Save Changes' : 'Create Configuration'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default ConfigurationPage;
