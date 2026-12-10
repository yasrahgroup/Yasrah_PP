import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Boxes, Plus, Recycle, RotateCw, Save, Scissors, Trash2 } from 'lucide-react';
import { cuttingPatternsApi, glassRemnantsApi, type CuttingPattern } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import {
  optimizeCutting,
  STANDARD_GLASS_STOCKS,
  type CuttingPart,
} from '../utilities/cuttingOptimizer';

const COLORS = ['#2563eb', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2'];

const INITIAL_PARTS: CuttingPart[] = [
  { id: 'lite-a', name: 'Door lite A', width: 900, height: 1900, quantity: 2 },
  { id: 'lite-b', name: 'Side lite B', width: 650, height: 1200, quantity: 3 },
  { id: 'lite-c', name: 'Transom C', width: 1100, height: 450, quantity: 2 },
  { id: 'lite-d', name: 'Vent lite D', width: 550, height: 700, quantity: 2 },
];

export function CuttingOptimizationPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [parts, setParts] = useState<CuttingPart[]>(INITIAL_PARTS);
  const [sheet, setSheet] = useState({
    width: 3210,
    height: 2250,
    thickness: 6,
    kerf: 5,
    trimMargin: 15,
    allowRotation: true,
  });
  const [selectedStockPreset, setSelectedStockPreset] = useState('Jumbo Split (3210 × 2250)');
  const [patternName, setPatternName] = useState('Door set — 6 mm clear');
  const [glassSpec, setGlassSpec] = useState('6 mm clear float');
  const [selectedPattern, setSelectedPattern] = useState('');
  const [activeSheet, setActiveSheet] = useState(0);

  const patternsQuery = useQuery({
    queryKey: ['cutting-patterns'],
    queryFn: () => cuttingPatternsApi.list(),
  });

  const plan = useMemo(
    () => {
      if (!Number.isFinite(sheet.width) || !Number.isFinite(sheet.height) || sheet.width <= 0 || sheet.height <= 0) {
        return {
          sheets: [],
          unplaced: [],
          totalParts: 0,
          placedParts: 0,
          utilization: 0,
          totalGrossArea: 0,
          totalUsedArea: 0,
          totalWasteArea: 0,
        };
      }
      return optimizeCutting(parts, {
        width: sheet.width,
        height: sheet.height,
        kerf: sheet.kerf,
        trimMargin: sheet.trimMargin,
        allowRotation: sheet.allowRotation,
      });
    },
    [parts, sheet]
  );

  const saveMutation = useMutation({
    mutationFn: () =>
      cuttingPatternsApi.create({
        name: patternName.trim(),
        glass_spec: glassSpec.trim(),
        sheet_width_mm: sheet.width,
        sheet_height_mm: sheet.height,
        sheet_thickness_mm: sheet.thickness,
        parts: parts.map((part, sequence) => ({
          part_name: part.name,
          width_mm: part.width,
          height_mm: part.height,
          quantity_per_pattern: part.quantity,
          sequence,
        })),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['cutting-patterns'] });
      toast.success('Pattern saved', 'The cutting list is now available in the pattern catalog.');
    },
    onError: (error: unknown) =>
      toast.error('Could not save pattern', getApiErrorMessage(error, 'Pattern catalog is unavailable.')),
  });

  const registerRemnantsMutation = useMutation({
    mutationFn: () => {
      const candidates = plan.usableRemnants || [];
      if (candidates.length === 0) {
        throw new Error('No usable remnants (>= 300 × 300 mm) extracted from this layout.');
      }
      return glassRemnantsApi.batchFromCutting({
        glassType: glassSpec.trim() || `${sheet.thickness} mm float glass`,
        thicknessMm: sheet.thickness,
        rackCode: 'REM-R1',
        location: 'REMNANT-ZONE',
        autoRegister: true,
        offcuts: candidates.map((rem) => ({
          widthMm: rem.width,
          heightMm: rem.height,
          sourceSheetIndex: rem.sheetIndex,
          notes: `Extracted from cutting pattern "${patternName.trim() || 'Layout'}" sheet #${rem.sheetIndex}`,
        })),
      });
    },
    onSuccess: (created: unknown[]) => {
      void queryClient.invalidateQueries({ queryKey: ['glass-remnants'] });
      void queryClient.invalidateQueries({ queryKey: ['glass-remnants-yield'] });
      toast.success(
        'Remnants registered to stock',
        `${created.length} usable offcut(s) identified with QR tags and placed into REM-R1.`
      );
    },
    onError: (error: unknown) =>
      toast.error('Remnant registration failed', getApiErrorMessage(error, 'Could not register remnants.')),
  });

  const updatePart = (id: string, patch: Partial<CuttingPart>) =>
    setParts((current) => current.map((part) => (part.id === id ? { ...part, ...patch } : part)));

  const handleStockPresetChange = (presetName: string) => {
    setSelectedStockPreset(presetName);
    const found = STANDARD_GLASS_STOCKS.find((s) => s.name === presetName);
    if (found) {
      setSheet((current) => ({
        ...current,
        width: found.width,
        height: found.height,
        kerf: found.kerf ?? current.kerf,
        trimMargin: found.trimMargin ?? current.trimMargin,
      }));
    }
  };

  const loadPattern = async (id: string) => {
    setSelectedPattern(id);
    if (!id) return;
    try {
      const selected: CuttingPattern = await cuttingPatternsApi.get(id);
      setPatternName(selected.name || 'Saved cutting pattern');
      setGlassSpec(selected.glass_spec || '');
      setSheet({
        width: selected.sheet_width_mm,
        height: selected.sheet_height_mm,
        thickness: selected.sheet_thickness_mm,
        kerf: sheet.kerf,
        trimMargin: sheet.trimMargin,
        allowRotation: sheet.allowRotation,
      });
      setSelectedStockPreset('custom');
      setParts(
        (selected.parts || []).map((part, index) => ({
          id: part.id || `saved-${index}`,
          name: part.part_name || `Part ${index + 1}`,
          width: part.width_mm,
          height: part.height_mm,
          quantity: part.quantity_per_pattern,
        }))
      );
      setActiveSheet(0);
    } catch (error) {
      toast.error('Could not load pattern', getApiErrorMessage(error, 'The saved pattern could not be loaded.'));
    }
  };

  const selectedSheet = plan.sheets[activeSheet];

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 border-b border-[var(--color-border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-[var(--color-brand-primary-text)]">
            <Scissors className="h-4 w-4" /> CUTTING OPTIMIZATION
          </div>
          <h1 className="text-display-md text-[var(--color-text-primary)]">Glass sheet optimizer</h1>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Deterministic 2D nesting with rotation, edge trim margin, kerf allowance, and a live cut-layout preview.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="secondary"
            leftIcon={<Save className="h-4 w-4" />}
            loading={saveMutation.isPending}
            disabled={
              !patternName.trim() ||
              !Number.isFinite(sheet.width) ||
              !Number.isFinite(sheet.height) ||
              sheet.width <= 0 ||
              sheet.height <= 0 ||
              !Number.isFinite(sheet.thickness) ||
              sheet.thickness <= 0
            }
            onClick={() => saveMutation.mutate()}
          >
            Save pattern
          </Button>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5" aria-label="Optimization summary">
        <div className="card-sm">
          <p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Parts placed</p>
          <p className="mt-1 text-display-sm">
            {plan.placedParts} <span className="text-sm text-[var(--color-text-muted)]">/ {plan.totalParts}</span>
          </p>
        </div>
        <div className="card-sm">
          <p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Sheets required</p>
          <p className="mt-1 text-display-sm">{plan.sheets.length}</p>
        </div>
        <div className="card-sm">
          <p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Material yield</p>
          <p className="mt-1 text-display-sm text-[var(--color-status-success-text)]">
            {(plan.utilization * 100).toFixed(1)}%
          </p>
        </div>
        <div className="card-sm">
          <p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Scrap / waste</p>
          <p className="mt-1 text-display-sm text-[var(--color-text-secondary)]">
            {plan.sheets.length > 0 ? ((1 - plan.utilization) * 100).toFixed(1) : '0.0'}%
          </p>
        </div>
        <div className="card-sm">
          <p className="text-overline font-semibold uppercase text-[var(--color-text-muted)]">Offcuts / unplaced</p>
          <p className={`mt-1 text-display-sm ${plan.unplaced.length ? 'text-[var(--color-status-danger-text)]' : ''}`}>
            {plan.unplaced.length}
          </p>
        </div>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(340px,0.9fr)_minmax(0,1.4fr)]">
        <section className="card space-y-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-heading-sm">Sheet & pattern</h2>
            <select
              className="input max-w-[220px]"
              aria-label="Load saved pattern"
              value={selectedPattern}
              onChange={(event) => void loadPattern(event.target.value)}
            >
              <option value="">New pattern</option>
              {(patternsQuery.data || []).map((pattern) => (
                <option key={pattern.id} value={pattern.id}>
                  {pattern.name || 'Unnamed pattern'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label">
              Stock size preset
              <select
                className="input mt-1"
                value={selectedStockPreset}
                onChange={(e) => handleStockPresetChange(e.target.value)}
              >
                <option value="custom">Custom Dimensions</option>
                {STANDARD_GLASS_STOCKS.map((stock) => (
                  <option key={stock.name} value={stock.name}>
                    {stock.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="label">
              Pattern name
              <input className="input mt-1" value={patternName} onChange={(event) => setPatternName(event.target.value)} />
            </label>
            <label className="label">
              Glass specification
              <input className="input mt-1" value={glassSpec} onChange={(event) => setGlassSpec(event.target.value)} />
            </label>
            <label className="label">
              Sheet width (mm)
              <input
                className="input mt-1"
                type="number"
                min="1"
                value={sheet.width}
                onChange={(event) => {
                  setSelectedStockPreset('custom');
                  setSheet((current) => ({ ...current, width: Number(event.target.value) }));
                }}
              />
            </label>
            <label className="label">
              Sheet height (mm)
              <input
                className="input mt-1"
                type="number"
                min="1"
                value={sheet.height}
                onChange={(event) => {
                  setSelectedStockPreset('custom');
                  setSheet((current) => ({ ...current, height: Number(event.target.value) }));
                }}
              />
            </label>
            <label className="label">
              Thickness (mm)
              <input
                className="input mt-1"
                type="number"
                min="1"
                value={sheet.thickness}
                onChange={(event) => setSheet((current) => ({ ...current, thickness: Number(event.target.value) }))}
              />
            </label>
            <label className="label">
              Kerf (mm)
              <input
                className="input mt-1"
                type="number"
                min="0"
                value={sheet.kerf}
                onChange={(event) => setSheet((current) => ({ ...current, kerf: Number(event.target.value) }))}
              />
            </label>
            <label className="label">
              Edge trim margin (mm)
              <input
                className="input mt-1"
                type="number"
                min="0"
                value={sheet.trimMargin}
                onChange={(event) => setSheet((current) => ({ ...current, trimMargin: Number(event.target.value) }))}
              />
            </label>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-sm text-[var(--color-text-secondary)]">
            <input
              type="checkbox"
              checked={sheet.allowRotation}
              onChange={(event) => setSheet((current) => ({ ...current, allowRotation: event.target.checked }))}
            />
            Allow 90° rotation
          </label>

          <div className="flex items-center justify-between border-t border-[var(--color-border-subtle)] pt-4">
            <h2 className="text-heading-sm">Cut list</h2>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={() =>
                setParts((current) => [
                  ...current,
                  { id: `part-${Date.now()}`, name: `Part ${current.length + 1}`, width: 500, height: 500, quantity: 1 },
                ])
              }
            >
              Add part
            </Button>
          </div>
          <div className="space-y-2">
            {parts.map((part, index) => (
              <div
                key={part.id}
                className="grid grid-cols-[minmax(100px,1fr)_75px_75px_55px_32px] items-end gap-2 rounded-md bg-[var(--color-bg-primary)] p-2"
              >
                <label className="label mb-0">
                  Part {index + 1}
                  <input
                    className="input mt-1"
                    aria-label={`Part ${index + 1} name`}
                    value={part.name}
                    onChange={(event) => updatePart(part.id, { name: event.target.value })}
                  />
                </label>
                <label className="label mb-0">
                  W
                  <input
                    className="input mt-1"
                    aria-label={`${part.name} width`}
                    type="number"
                    min="1"
                    value={part.width}
                    onChange={(event) => updatePart(part.id, { width: Number(event.target.value) })}
                  />
                </label>
                <label className="label mb-0">
                  H
                  <input
                    className="input mt-1"
                    aria-label={`${part.name} height`}
                    type="number"
                    min="1"
                    value={part.height}
                    onChange={(event) => updatePart(part.id, { height: Number(event.target.value) })}
                  />
                </label>
                <label className="label mb-0">
                  Qty
                  <input
                    className="input mt-1"
                    aria-label={`${part.name} quantity`}
                    type="number"
                    min="1"
                    value={part.quantity}
                    onChange={(event) => updatePart(part.id, { quantity: Number(event.target.value) })}
                  />
                </label>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove ${part.name}`}
                  onClick={() => setParts((current) => current.filter((entry) => entry.id !== part.id))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
          {plan.unplaced.length > 0 && (
            <p role="status" className="text-sm text-[var(--color-status-danger-text)]">
              Unable to place: {plan.unplaced.map((part) => part.name).join(', ')}. Check the dimensions against the sheet size.
            </p>
          )}
        </section>

        <section className="card min-w-0 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-heading-sm">Optimized sheet layout</h2>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
                {sheet.width} × {sheet.height} mm · {sheet.thickness} mm glass · {sheet.kerf} mm kerf
                {sheet.trimMargin > 0 ? ` · ${sheet.trimMargin} mm trim border` : ''}
              </p>
            </div>
            <div className="flex flex-wrap gap-2" role="tablist" aria-label="Optimized sheets">
              {plan.sheets.map((item, index) => (
                <Button
                  key={index}
                  type="button"
                  size="sm"
                  variant={activeSheet === index ? 'primary' : 'outline'}
                  role="tab"
                  aria-selected={activeSheet === index}
                  onClick={() => setActiveSheet(index)}
                >
                  Sheet {index + 1} · {(item.utilization * 100).toFixed(0)}%
                </Button>
              ))}
            </div>
          </div>
          {selectedSheet ? (
            <div className="rounded-lg border border-[var(--color-border-default)] bg-slate-50 p-3">
              <svg
                viewBox={`0 0 ${sheet.width} ${sheet.height}`}
                className="max-h-[620px] w-full"
                role="img"
                aria-label={`Sheet ${activeSheet + 1} cutting layout`}
              >
                <rect width={sheet.width} height={sheet.height} fill="#f8fafc" stroke="#64748b" strokeWidth={8} />
                {sheet.trimMargin > 0 && (
                  <rect
                    x={sheet.trimMargin}
                    y={sheet.trimMargin}
                    width={sheet.width - 2 * sheet.trimMargin}
                    height={sheet.height - 2 * sheet.trimMargin}
                    fill="none"
                    stroke="#94a3b8"
                    strokeDasharray="16 12"
                    strokeWidth={4}
                  />
                )}
                {selectedSheet.placements.map((part, index) => {
                  const width = part.rotated ? part.height : part.width;
                  const height = part.rotated ? part.width : part.height;
                  const color =
                    COLORS[
                      parts.findIndex((entry) => entry.id === part.id.split('-').slice(0, -1).join('-')) % COLORS.length
                    ] || COLORS[index % COLORS.length];
                  return (
                    <g key={part.id}>
                      <rect
                        x={part.x}
                        y={part.y}
                        width={width}
                        height={height}
                        fill={color}
                        fillOpacity="0.16"
                        stroke={color}
                        strokeWidth={6}
                      />
                      <text
                        x={part.x + width / 2}
                        y={part.y + height / 2}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={Math.max(28, Math.min(64, Math.min(width, height) / 5))}
                        fill="#0f172a"
                      >
                        {part.name}
                      </text>
                      <text
                        x={part.x + width / 2}
                        y={part.y + height / 2 + 55}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize={Math.max(24, Math.min(44, Math.min(width, height) / 7))}
                        fill="#334155"
                      >
                        {width} × {height} mm{part.rotated ? ' ↻' : ''}
                      </text>
                    </g>
                  );
                })}
                {(selectedSheet.remnants || []).map((rem, idx) => (
                  <g key={`rem-${idx}`}>
                    <rect
                      x={rem.x}
                      y={rem.y}
                      width={rem.width}
                      height={rem.height}
                      fill="#10b981"
                      fillOpacity="0.12"
                      stroke="#059669"
                      strokeDasharray="18 12"
                      strokeWidth={6}
                    />
                    <text
                      x={rem.x + rem.width / 2}
                      y={rem.y + rem.height / 2}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={Math.max(24, Math.min(48, Math.min(rem.width, rem.height) / 6))}
                      fill="#065f46"
                    >
                      REM {rem.width} × {rem.height}
                    </text>
                  </g>
                ))}
              </svg>
            </div>
          ) : (
            <div className="flex min-h-[300px] flex-col items-center justify-center rounded-lg border border-dashed border-[var(--color-border-default)] p-8 text-center">
              <Boxes className="mb-3 h-8 w-8 text-[var(--color-text-muted)]" />
              <p className="font-semibold">No parts fit this sheet</p>
              <p className="mt-1 text-sm text-[var(--color-text-muted)]">Increase the sheet size or reduce the cut-list dimensions.</p>
            </div>
          )}
          {selectedSheet && (
            <div className="space-y-3">
              <div className="flex flex-wrap justify-between gap-2 text-sm text-[var(--color-text-secondary)]">
                <span>
                  <RotateCw className="mr-1 inline h-3.5 w-3.5" />
                  Rotated parts shown with ↻ · Green dashed areas are reusable offcuts (&ge; 300 × 300 mm)
                </span>
                <span>
                  {selectedSheet.placements.length} pieces · {(selectedSheet.utilization * 100).toFixed(1)}% sheet area used (waste:{' '}
                  {((1 - selectedSheet.utilization) * 100).toFixed(1)}%)
                </span>
              </div>
              {(plan.usableRemnants?.length || 0) > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                  <div>
                    <div className="text-sm font-semibold text-emerald-900">
                      {plan.usableRemnants!.length} Usable Glass Remnant(s) Identified ({plan.usableRemnants!.reduce((s, r) => s + r.areaM2, 0).toFixed(2)} m²)
                    </div>
                    <div className="text-xs text-emerald-800">
                      Register offcuts with QR codes into remnant rack stock for reservation and reuse on future orders.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      leftIcon={<Recycle className="h-3.5 w-3.5" />}
                      loading={registerRemnantsMutation.isPending}
                      onClick={() => registerRemnantsMutation.mutate()}
                    >
                      Register Remnants to Stock
                    </Button>
                    <Link to="/inventory/remnants" className="btn-secondary text-xs py-1.5 px-2.5">
                      Open Remnants
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
