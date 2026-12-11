import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Download,
  Play,
  Plus,
  Recycle,
  RefreshCw,
  RotateCw,
  Scissors,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  cuttingOptimizationApi,
  type CuttingMachineExportResponse,
  type CuttingOptimizationRunRecord,
} from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import {
  evaluateStockSizes,
  optimizeCutting,
  STANDARD_GLASS_STOCKS,
  type CuttingPart,
  type SheetSize,
} from '../utilities/cuttingOptimizer';

const PART_PALETTE = [
  '#0d4a8c',
  '#0d9488',
  '#b45309',
  '#4338ca',
  '#0f766e',
  '#1d4ed8',
];

const DEFAULT_PARTS: CuttingPart[] = [
  { id: 'part-1', name: 'Curtain Wall Vision A', width: 1400, height: 2200, quantity: 3 },
  { id: 'part-2', name: 'Spandrel Panel B', width: 1400, height: 950, quantity: 3 },
  { id: 'part-3', name: 'Door Lite C', width: 920, height: 2100, quantity: 2 },
  { id: 'part-4', name: 'Transom Lite D', width: 1180, height: 540, quantity: 4 },
];

function triggerBlobDownload(exported: CuttingMachineExportResponse): void {
  const blob = new Blob([exported.payload], { type: exported.content_type || 'text/plain;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = exported.file_name || `cutting-run-${exported.run_id}.${exported.format.toLowerCase()}`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(objectUrl);
}

export function CuttingOptimizationStockPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [runName, setRunName] = useState('Jumbo Stock Batch — 8 mm Low-E');
  const [glassSpec, setGlassSpec] = useState('8 mm Clear Low-E Tempered');
  const [stockSheet, setStockSheet] = useState<SheetSize & { thickness: number }>({
    name: STANDARD_GLASS_STOCKS[0].name,
    width: STANDARD_GLASS_STOCKS[0].width,
    height: STANDARD_GLASS_STOCKS[0].height,
    thickness: 8,
    kerf: STANDARD_GLASS_STOCKS[0].kerf ?? 5,
    trimMargin: STANDARD_GLASS_STOCKS[0].trimMargin ?? 15,
    allowRotation: true,
  });
  const [useRemnants, setUseRemnants] = useState(true);
  const [createOffcuts, setCreateOffcuts] = useState(true);
  const [parts, setParts] = useState<CuttingPart[]>(DEFAULT_PARTS);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const runsQuery = useQuery({
    queryKey: ['cutting-optimization-runs'],
    queryFn: () => cuttingOptimizationApi.listRuns(),
  });

  const savedRuns = useMemo(() => runsQuery.data ?? [], [runsQuery.data]);
  const selectedRun: CuttingOptimizationRunRecord | null = useMemo(() => {
    if (!savedRuns.length) return null;
    if (selectedRunId) {
      const found = savedRuns.find((r) => r.id === selectedRunId);
      if (found) return found;
    }
    return savedRuns[0];
  }, [savedRuns, selectedRunId]);

  const livePlan = useMemo(() => {
    if (
      !Number.isFinite(stockSheet.width) ||
      !Number.isFinite(stockSheet.height) ||
      stockSheet.width < 100 ||
      stockSheet.height < 100
    ) {
      return null;
    }
    try {
      return optimizeCutting(parts, stockSheet);
    } catch {
      return null;
    }
  }, [parts, stockSheet]);

  const multiStockComparison = useMemo(() => {
    const validParts = parts.filter((p) => p.width > 0 && p.height > 0 && p.quantity > 0);
    if (!validParts.length) return [];
    return evaluateStockSizes(validParts, [...STANDARD_GLASS_STOCKS]);
  }, [parts]);

  const createRunMutation = useMutation({
    mutationFn: () =>
      cuttingOptimizationApi.createRun({
        name: runName.trim() || 'Stock Cutting Run',
        glass_type: glassSpec.trim(),
        glass_spec: glassSpec.trim() || `${stockSheet.thickness} mm float glass`,
        sheet_width_mm: stockSheet.width,
        sheet_height_mm: stockSheet.height,
        sheet_thickness_mm: stockSheet.thickness,
        kerf_mm: stockSheet.kerf ?? 5,
        trim_margin_mm: stockSheet.trimMargin ?? 15,
        allow_rotation: stockSheet.allowRotation !== false,
        engine_code: 'MAXRECTS_GUILLOTINE',
        use_remnants: useRemnants,
        apply_remnants: false,
        create_offcut_remnants: createOffcuts,
        min_remnant_width_mm: 300,
        min_remnant_height_mm: 300,
        parts: parts.map((part, idx) => ({
          order_ref: `LINE-${idx + 1}`,
          part_name: part.name.trim() || `Lite ${idx + 1}`,
          width_mm: part.width,
          height_mm: part.height,
          quantity: part.quantity,
          allow_rotation: stockSheet.allowRotation !== false,
        })),
      }),
    onSuccess: (created) => {
      void queryClient.invalidateQueries({ queryKey: ['cutting-optimization-runs'] });
      setSelectedRunId(created.id);
      toast.success(
        'Optimization run saved',
        `${created.name}: ${created.total_sheets_used} sheet(s), ${Number(created.waste_percent).toFixed(1)}% waste.`
      );
    },
    onError: (error: unknown) =>
      toast.error('Optimization failed', getApiErrorMessage(error, 'Unable to save cutting optimization run.')),
  });

  const matchRemnantsMutation = useMutation({
    mutationFn: (run: CuttingOptimizationRunRecord) =>
      cuttingOptimizationApi.matchRemnants(run.id, { apply: true, glass_type: run.glass_spec }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['cutting-optimization-runs'] });
      toast.success(
        'Remnant matching complete',
        `Matched ${result.matched_remnants.length} stock remnant(s) totaling ${Number(result.total_matched_area_sqm).toFixed(2)} m².`
      );
    },
    onError: (error: unknown) =>
      toast.error('Remnant matching failed', getApiErrorMessage(error, 'Could not match remnants for this run.')),
  });

  const exportMutation = useMutation({
    mutationFn: ({ runId, format }: { runId: string; format: 'DXF' | 'CSV' | 'GCODE' }) =>
      cuttingOptimizationApi.exportRun(runId, format),
    onSuccess: (exported) => {
      triggerBlobDownload(exported);
      toast.success('Machine file exported', `Downloaded ${exported.file_name} (${exported.format}).`);
    },
    onError: (error: unknown) =>
      toast.error('Export failed', getApiErrorMessage(error, 'Unable to export CNC cutting file.')),
  });

  const updatePart = (id: string, patch: Partial<CuttingPart>) => {
    setParts((prev) => prev.map((part) => (part.id === id ? { ...part, ...patch } : part)));
  };

  const addPart = () => {
    const nextIndex = parts.length + 1;
    setParts((prev) => [
      ...prev,
      { id: `part-${Date.now()}`, name: `Lite ${nextIndex}`, width: 800, height: 1200, quantity: 1 },
    ]);
  };

  const removePart = (id: string) => {
    setParts((prev) => (prev.length > 1 ? prev.filter((p) => p.id !== id) : prev));
  };

  const selectStockPreset = (preset: SheetSize) => {
    setStockSheet((prev) => ({
      ...prev,
      name: preset.name,
      width: preset.width,
      height: preset.height,
      kerf: preset.kerf ?? prev.kerf,
      trimMargin: preset.trimMargin ?? prev.trimMargin,
    }));
    setActiveSheetIdx(0);
  };

  const safeSheetIndex = livePlan && livePlan.sheets.length > 0
    ? Math.min(activeSheetIdx, livePlan.sheets.length - 1)
    : 0;
  const activeSheet = livePlan?.sheets[safeSheetIndex] ?? null;

  const totalWasteM2 = livePlan ? (livePlan.totalWasteArea ?? 0) / 1_000_000 : 0;
  const totalRemnants = livePlan?.usableRemnants?.length ?? 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-[var(--color-border-subtle)] pb-4">
        <div>
          <h1 className="text-display-sm text-[var(--color-text-primary)]">
            Stock Sheet Cutting Optimizer
          </h1>
          <p className="text-body-sm text-[var(--color-text-secondary)] mt-1">
            Compare jumbo &amp; standard stock sheet yields, match remnant inventory, and export CNC cutting files.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/cutting-optimization"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)]"
          >
            <Scissors className="h-3.5 w-3.5" />
            Pattern Catalog
          </Link>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Play className="w-4 h-4" />}
            loading={createRunMutation.isPending}
            disabled={!livePlan || livePlan.placedParts === 0}
            onClick={() => createRunMutation.mutate()}
          >
            Run &amp; Save Optimization
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Material Yield</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-status-success-text)]">
            {livePlan ? `${(livePlan.utilization * 100).toFixed(1)}%` : '0.0%'}
          </div>
          <div className="mt-1 text-caption text-[var(--color-text-secondary)]">
            {livePlan ? `${livePlan.placedParts} / ${livePlan.totalParts} lites nested` : 'Enter valid stock dimensions'}
          </div>
        </div>

        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Sheets Required</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
            {livePlan?.sheets.length ?? 0}
          </div>
          <div className="mt-1 font-mono text-xs tabular-nums text-[var(--color-text-secondary)]">
            {stockSheet.width} × {stockSheet.height} mm
          </div>
        </div>

        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Gross Waste Area</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-text-primary)]">
            {totalWasteM2.toFixed(2)}
            <span className="ml-1 text-xs font-normal text-[var(--color-text-muted)]">m²</span>
          </div>
          <div className="mt-1 text-caption text-[var(--color-text-secondary)]">
            Kerf {stockSheet.kerf ?? 0} mm · Trim {stockSheet.trimMargin ?? 0} mm
          </div>
        </div>

        <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4">
          <div className="text-overline text-[var(--color-text-muted)]">Usable Remnants</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular-nums text-[var(--color-brand-primary-text)]">
            {totalRemnants}
          </div>
          <div className="mt-1 text-caption text-[var(--color-text-secondary)]">
            Offcuts ≥ 300 × 300 mm recoverable
          </div>
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Column: Stock Configuration + Cut List */}
        <div className="xl:col-span-5 space-y-6">
          {/* Stock Sheet Parameters */}
          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4 space-y-4">
            <h2 className="text-heading-sm text-[var(--color-text-primary)]">
              Stock Sheet &amp; Run Parameters
            </h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="run-name">
                  Run Name
                </label>
                <input
                  id="run-name"
                  type="text"
                  value={runName}
                  onChange={(e) => setRunName(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 text-body-sm"
                />
              </div>
              <div>
                <label className="block text-caption text-[var(--color-text-secondary)] mb-1" htmlFor="glass-spec">
                  Glass Specification
                </label>
                <input
                  id="glass-spec"
                  type="text"
                  value={glassSpec}
                  onChange={(e) => setGlassSpec(e.target.value)}
                  className="h-9 w-full rounded-md border border-[var(--color-border-default)] px-3 text-body-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <label className="block text-caption text-[var(--color-text-muted)] mb-1" htmlFor="sheet-w">
                  Width (mm)
                </label>
                <input
                  id="sheet-w"
                  type="number"
                  min={100}
                  value={stockSheet.width}
                  onChange={(e) => setStockSheet((prev) => ({ ...prev, name: 'Custom', width: Number(e.target.value) }))}
                  className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-caption text-[var(--color-text-muted)] mb-1" htmlFor="sheet-h">
                  Height (mm)
                </label>
                <input
                  id="sheet-h"
                  type="number"
                  min={100}
                  value={stockSheet.height}
                  onChange={(e) => setStockSheet((prev) => ({ ...prev, name: 'Custom', height: Number(e.target.value) }))}
                  className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-caption text-[var(--color-text-muted)] mb-1" htmlFor="sheet-t">
                  Thick (mm)
                </label>
                <input
                  id="sheet-t"
                  type="number"
                  min={2}
                  value={stockSheet.thickness}
                  onChange={(e) => setStockSheet((prev) => ({ ...prev, thickness: Number(e.target.value) }))}
                  className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-caption text-[var(--color-text-muted)] mb-1" htmlFor="sheet-kerf">
                  Kerf (mm)
                </label>
                <input
                  id="sheet-kerf"
                  type="number"
                  min={0}
                  value={stockSheet.kerf ?? 5}
                  onChange={(e) => setStockSheet((prev) => ({ ...prev, kerf: Number(e.target.value) }))}
                  className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-caption text-[var(--color-text-muted)] mb-1" htmlFor="sheet-trim">
                  Trim (mm)
                </label>
                <input
                  id="sheet-trim"
                  type="number"
                  min={0}
                  value={stockSheet.trimMargin ?? 15}
                  onChange={(e) => setStockSheet((prev) => ({ ...prev, trimMargin: Number(e.target.value) }))}
                  className="h-8 w-full rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 text-caption text-[var(--color-text-secondary)]">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={stockSheet.allowRotation !== false}
                  onChange={(e) => setStockSheet((prev) => ({ ...prev, allowRotation: e.target.checked }))}
                />
                Allow 90° Rotation
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={useRemnants}
                  onChange={(e) => setUseRemnants(e.target.checked)}
                />
                Prioritize Remnant Stock
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={createOffcuts}
                  onChange={(e) => setCreateOffcuts(e.target.checked)}
                />
                Track Offcut Remnants
              </label>
            </div>
          </div>

          {/* Multi-Stock Size Evaluator */}
          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] overflow-hidden">
            <div className="border-b border-[var(--color-border-subtle)] px-4 py-3">
              <h2 className="text-heading-sm text-[var(--color-text-primary)]">
                Multi-Stock Yield Comparison
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-body-sm">
                <thead>
                  <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-neutral-50)] text-caption text-[var(--color-text-secondary)]">
                    <th className="px-3 py-2">Stock Sheet</th>
                    <th className="px-3 py-2 text-right">Sheets</th>
                    <th className="px-3 py-2 text-right">Yield</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {multiStockComparison.map((evalItem, idx) => {
                    const isActive =
                      evalItem.stock.width === stockSheet.width &&
                      evalItem.stock.height === stockSheet.height;
                    return (
                      <tr
                        key={evalItem.stock.name ?? idx}
                        className={isActive ? 'bg-[var(--color-brand-primary-light)]' : ''}
                      >
                        <td className="px-3 py-2">
                          <div className="font-medium text-[var(--color-text-primary)]">
                            {evalItem.stock.name}
                          </div>
                          {idx === 0 && evalItem.unplacedCount === 0 && (
                            <span className="text-xs font-medium text-[var(--color-status-success-text)]">
                              Highest yield
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs tabular-nums">
                          {evalItem.sheetCount}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-xs font-semibold tabular-nums">
                          {(evalItem.utilization * 100).toFixed(1)}%
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button
                            variant={isActive ? 'primary' : 'secondary'}
                            size="sm"
                            onClick={() => selectStockPreset(evalItem.stock)}
                          >
                            {isActive ? 'Selected' : 'Use'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Cut List Editor */}
          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-heading-sm text-[var(--color-text-primary)]">
                Cut List Demand ({parts.reduce((s, p) => s + Math.max(0, p.quantity), 0)} pcs)
              </h2>
              <Button variant="secondary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={addPart}>
                Add Lite
              </Button>
            </div>
            <div className="space-y-2">
              {parts.map((part) => (
                <div
                  key={part.id}
                  className="grid grid-cols-12 gap-2 items-center rounded border border-[var(--color-border-subtle)] p-2"
                >
                  <input
                    type="text"
                    aria-label="Part name"
                    value={part.name}
                    onChange={(e) => updatePart(part.id, { name: e.target.value })}
                    className="col-span-4 h-8 rounded border border-[var(--color-border-default)] px-2 text-xs"
                  />
                  <input
                    type="number"
                    aria-label="Part width mm"
                    min={10}
                    value={part.width}
                    onChange={(e) => updatePart(part.id, { width: Number(e.target.value) })}
                    className="col-span-3 h-8 rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    aria-label="Part height mm"
                    min={10}
                    value={part.height}
                    onChange={(e) => updatePart(part.id, { height: Number(e.target.value) })}
                    className="col-span-3 h-8 rounded border border-[var(--color-border-default)] px-2 font-mono text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    aria-label="Part quantity"
                    min={1}
                    value={part.quantity}
                    onChange={(e) => updatePart(part.id, { quantity: Math.max(1, Number(e.target.value)) })}
                    className="col-span-1 h-8 rounded border border-[var(--color-border-default)] px-1 text-center font-mono text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    aria-label={`Remove ${part.name}`}
                    disabled={parts.length <= 1}
                    onClick={() => removePart(part.id)}
                    className="col-span-1 inline-flex h-8 items-center justify-center rounded text-[var(--color-text-muted)] hover:text-[var(--color-status-danger-text)] disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Interactive SVG Nesting Preview + Saved Optimization Runs */}
        <div className="xl:col-span-7 space-y-6">
          {/* Interactive Nesting Canvas */}
          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-subtle)] px-4 py-3">
              <div>
                <h2 className="text-heading-sm text-[var(--color-text-primary)]">
                  Nesting Layout Preview
                </h2>
                <p className="font-mono text-xs tabular-nums text-[var(--color-text-muted)]">
                  {activeSheet
                    ? `Sheet #${safeSheetIndex + 1} · ${(activeSheet.utilization * 100).toFixed(1)}% yield · ${activeSheet.placements.length} part(s)`
                    : 'No placements generated'}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="Zoom out"
                  onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <span className="font-mono text-xs tabular-nums px-1.5 text-[var(--color-text-secondary)]">
                  {Math.round(zoom * 100)}%
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  aria-label="Zoom in"
                  onClick={() => setZoom((z) => Math.min(2, Number((z + 0.2).toFixed(2))))}
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
                <Button variant="secondary" size="sm" aria-label="Reset zoom" onClick={() => setZoom(1)}>
                  <RotateCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            {livePlan && livePlan.sheets.length > 1 && (
              <div className="flex items-center gap-1 border-b border-[var(--color-border-subtle)] bg-[var(--color-neutral-50)] px-4 py-2 overflow-x-auto">
                {livePlan.sheets.map((sheetItem, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSheetIdx(idx)}
                    className={`rounded px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors ${
                      idx === safeSheetIndex
                        ? 'bg-[var(--color-brand-primary)] text-white'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)]'
                    }`}
                  >
                    Sheet {idx + 1} ({(sheetItem.utilization * 100).toFixed(0)}%)
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-auto bg-[var(--color-neutral-50)] p-4">
              {!activeSheet ? (
                <div className="py-12 text-center text-body-sm text-[var(--color-text-secondary)]">
                  Add valid cut parts that fit within the stock sheet dimensions to preview nesting.
                </div>
              ) : (
                <div style={{ width: `${Math.round(zoom * 100)}%`, minWidth: '100%' }}>
                  <svg
                    viewBox={`0 0 ${stockSheet.width} ${stockSheet.height}`}
                    className="w-full h-auto rounded border border-[var(--color-border-strong)] bg-white"
                    role="img"
                    aria-label={`Cutting layout for sheet ${safeSheetIndex + 1}`}
                  >
                    {/* Edge trim frame */}
                    {(stockSheet.trimMargin ?? 0) > 0 && (
                      <rect
                        x={stockSheet.trimMargin}
                        y={stockSheet.trimMargin}
                        width={Math.max(0, stockSheet.width - 2 * (stockSheet.trimMargin ?? 0))}
                        height={Math.max(0, stockSheet.height - 2 * (stockSheet.trimMargin ?? 0))}
                        fill="none"
                        stroke="#cbd5e1"
                        strokeDasharray="24 16"
                        strokeWidth={Math.max(6, stockSheet.width * 0.002)}
                      />
                    )}

                    {/* Usable Remnants */}
                    {(activeSheet.remnants ?? []).map((rem, idx) => (
                      <g key={`rem-${idx}`}>
                        <rect
                          x={rem.x}
                          y={rem.y}
                          width={rem.width}
                          height={rem.height}
                          fill="#ecfdf5"
                          stroke="#0d9488"
                          strokeDasharray="28 16"
                          strokeWidth={Math.max(8, stockSheet.width * 0.0025)}
                        />
                        <text
                          x={rem.x + rem.width / 2}
                          y={rem.y + rem.height / 2}
                          textAnchor="middle"
                          dominantBaseline="middle"
                          fill="#0f766e"
                          fontSize={Math.max(54, stockSheet.width * 0.015)}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          REM {rem.width}×{rem.height}
                        </text>
                      </g>
                    ))}

                    {/* Placed Lites */}
                    {activeSheet.placements.map((item, idx) => {
                      const drawW = item.rotated ? item.height : item.width;
                      const drawH = item.rotated ? item.width : item.height;
                      const color = PART_PALETTE[idx % PART_PALETTE.length];
                      const fontSize = Math.max(56, Math.min(drawW, drawH) * 0.12);
                      return (
                        <g key={item.id}>
                          <rect
                            x={item.x}
                            y={item.y}
                            width={drawW}
                            height={drawH}
                            fill={color}
                            fillOpacity={0.14}
                            stroke={color}
                            strokeWidth={Math.max(10, stockSheet.width * 0.003)}
                          />
                          <text
                            x={item.x + drawW / 2}
                            y={item.y + drawH / 2 - fontSize * 0.45}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill="#0f172a"
                            fontWeight="600"
                            fontSize={fontSize}
                            fontFamily="IBM Plex Sans, sans-serif"
                          >
                            {item.name}
                          </text>
                          <text
                            x={item.x + drawW / 2}
                            y={item.y + drawH / 2 + fontSize * 0.65}
                            textAnchor="middle"
                            dominantBaseline="middle"
                            fill="#334155"
                            fontSize={fontSize * 0.85}
                            fontFamily="IBM Plex Mono, monospace"
                          >
                            {drawW}×{drawH}{item.rotated ? ' ↻' : ''}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}

              {livePlan && livePlan.unplaced.length > 0 && (
                <div className="mt-3 flex items-center gap-2 rounded border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] px-3 py-2 text-xs text-[var(--color-status-warning-text)]">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>
                    {livePlan.unplaced.length} part(s) exceed usable sheet dimensions and could not be nested.
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Persisted Optimization Runs & CNC Export */}
          <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] px-4 py-3">
              <h2 className="text-heading-sm text-[var(--color-text-primary)]">
                Saved Optimization Runs &amp; CNC Export
              </h2>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                onClick={() => void runsQuery.refetch()}
                disabled={runsQuery.isFetching}
              >
                Refresh
              </Button>
            </div>

            {runsQuery.isLoading ? (
              <div className="p-6 text-center text-body-sm text-[var(--color-text-secondary)]">
                Loading optimization runs...
              </div>
            ) : runsQuery.isError ? (
              <div className="p-5 text-body-sm text-[var(--color-status-danger-text)] flex items-center justify-between">
                <span>{getApiErrorMessage(runsQuery.error, 'Could not load saved optimization runs.')}</span>
                <Button variant="secondary" size="sm" onClick={() => void runsQuery.refetch()}>
                  Retry
                </Button>
              </div>
            ) : savedRuns.length === 0 ? (
              <div className="p-6 text-center text-body-sm text-[var(--color-text-secondary)]">
                No saved optimization runs yet. Click <strong>Run &amp; Save Optimization</strong> to persist a batch and unlock CNC exports.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-body-sm">
                    <thead>
                      <tr className="border-b border-[var(--color-border-subtle)] bg-[var(--color-neutral-50)] text-caption text-[var(--color-text-secondary)]">
                        <th className="px-4 py-2">Run Name</th>
                        <th className="px-3 py-2">Stock</th>
                        <th className="px-3 py-2 text-right">Sheets</th>
                        <th className="px-3 py-2 text-right">Waste</th>
                        <th className="px-4 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border-subtle)]">
                      {savedRuns.map((run) => {
                        const isSelected = selectedRun?.id === run.id;
                        return (
                          <tr
                            key={run.id}
                            onClick={() => setSelectedRunId(run.id)}
                            className={`cursor-pointer ${
                              isSelected
                                ? 'bg-[var(--color-brand-primary-light)]'
                                : 'hover:bg-[var(--color-bg-surface-hover)]'
                            }`}
                          >
                            <td className="px-4 py-2.5">
                              <div className="font-medium text-[var(--color-text-primary)]">{run.name}</div>
                              <div className="text-xs text-[var(--color-text-muted)]">{run.glass_spec}</div>
                            </td>
                            <td className="px-3 py-2.5 font-mono text-xs tabular-nums">
                              {run.sheet_width_mm}×{run.sheet_height_mm}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                              {run.total_sheets_used}
                            </td>
                            <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                              {Number(run.waste_percent).toFixed(1)}%
                            </td>
                            <td className="px-4 py-2.5 text-xs font-medium text-[var(--color-text-secondary)]">
                              {run.status}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {selectedRun && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-subtle)] bg-[var(--color-neutral-50)] px-4 py-3">
                    <div className="text-caption text-[var(--color-text-secondary)]">
                      Selected: <strong className="text-[var(--color-text-primary)]">{selectedRun.name}</strong> ·{' '}
                      <span className="font-mono tabular-nums">
                        Score {Number(selectedRun.optimization_score).toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<Recycle className="w-3.5 h-3.5" />}
                        loading={matchRemnantsMutation.isPending}
                        onClick={() => matchRemnantsMutation.mutate(selectedRun)}
                      >
                        Match Remnants
                      </Button>
                      {(['DXF', 'CSV', 'GCODE'] as const).map((format) => (
                        <Button
                          key={format}
                          variant="secondary"
                          size="sm"
                          leftIcon={<Download className="w-3.5 h-3.5" />}
                          loading={exportMutation.isPending}
                          onClick={() => exportMutation.mutate({ runId: selectedRun.id, format })}
                        >
                          {format}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default CuttingOptimizationStockPage;
