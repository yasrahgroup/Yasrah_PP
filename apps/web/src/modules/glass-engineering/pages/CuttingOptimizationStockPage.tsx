import { useState, useRef, useCallback, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Boxes,
  Plus,
  Loader2,
  CheckCircle,
  Trash2,
  FileText,
  FolderOpen,
  MenuRounded,
  Settings,
  Layer,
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
  Folder as FolderIcon,
  MenuRounded as MenuRoundedIcon,
  LogOut,
  ArrowLeft,
  ArrowRight,
  RefreshCw,
  HelpCircle,
  Info,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppToast } from '../../../App';
import { useNavigate } from 'react-router-dom';
import { CuttingPattern, CuttingPatternPart } from '@yasrah/api-client';
import { optimizeCutting, STANDARD_GLASS_STOCKS, type CuttingPart, type OptimizationResult } from '../utilities/cuttingOptimizer';

import { GLASS_SUBSTRATE_PRESETS, EDGE_FINISH_PRESETS } from './EstimationPage';

// ============================================================
// Types
// ============================================================

export type StockPreset = {
  name: string;
  width: number;
  height: number;
  kerf?: number;
  trimMargin?: number;
};

export type StockSheet = {
  id: string;
  name: string;
  width: number;
  height: number;
  thickness: number;
  kerf: number;
  trimMargin: number;
  allowRotation: boolean;
  parts: CuttingPart[];
  utilization: number;
  placedParts: number;
  totalParts: number;
  scrapArea: number;
};

export type CncExportFormat = 'DXF' | 'CSV' | 'GCODE';

export interface CncExportJob {
  id: string;
  format: CncExportFormat;
  sheetId: string;
  partCount: number;
  generatedAt: string;
  downloadUrl?: string;
}

// ============================================================
// CuttingOptimizationStockPage - Main Component
// ============================================================

export const CuttingOptimizationStockPage = () => {
  const { t } = useTranslation();
  const toast = useAppToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // State: Stock sheets management
  const [sheets, setSheets] = useState<StockSheet[]>([]);
  const [selectedSheetId, setSelectedSheetId] = useState<string | null>(null);
  const [newSheetName, setNewSheetName] = useState('');
  const [newSheetWidth, setNewSheetWidth] = useState(3210);
  const [newSheetHeight, setNewSheetHeight] = useState(2250);
  const [newSheetThickness, setNewSheetThickness] = useState(6);
  const [newSheetKerf, setNewSheetKerf] = useState(5);
  const [newSheetTrimMargin, setNewSheetTrimMargin] = useState(15);
  const [newSheetAllowRotation, setNewSheetAllowRotation] = useState(true);

  // State: Part management
  const [parts, setParts] = useState<CuttingPart[]>([
    { id: 'lite-a', name: 'Door lite A', width: 900, height: 1900, quantity: 2 },
    { id: 'lite-b', name: 'Side lite B', width: 650, height: 1200, quantity: 3 },
    { id: 'lite-c', name: 'Transom C', width: 1100, height: 450, quantity: 2 },
  ]);

  // State: Optimization result
  const [optimizationResult, setOptimizationResult] = useState<OptimizationResult | null>(null);
  const [isOptimizing, setIsOptimizing] = useState(false);

  // State: CNC export
  const [exportJob, setExportJob] = useState<CncExportJob | null>(null);
  const [exportFormat, setExportFormat] = useState<CncExportFormat>('DXF');

  // Query: Cutting patterns from backend
  const { data: patterns = [], isLoading: isLoadingPatterns } = useQuery({
    queryKey: ['cutting-patterns'],
    queryFn: async () => {
      // TODO: Replace with actual API call
      return [];
    },
  });

  // ============================================================
  // Stock Sheet Management
  // ============================================================

  const addSheet = useCallback(() => {
    const newSheet: StockSheet = {
      id: `sheet-${Date.now()}`,
      name: newSheetName || `Stock Sheet ${sheets.length + 1}`,
      width: newSheetWidth,
      height: newSheetHeight,
      thickness: newSheetThickness,
      kerf: newSheetKerf,
      trimMargin: newSheetTrimMargin,
      allowRotation: newSheetAllowRotation,
      parts: [],
      utilization: 0,
      placedParts: 0,
      totalParts: 0,
      scrapArea: 0,
    };
    setSheets(prev => [...prev, newSheet]);
    setSelectedSheetId(newSheet.id);
    setNewSheetName('');
  }, [newSheetName, newSheetWidth, newSheetHeight, newSheetThickness, newSheetKerf, newSheetTrimMargin, newSheetAllowRotation, sheets]);

  const deleteSheet = useCallback((sheetId: string) => {
    setSheets(prev => prev.filter(sheet => sheet.id !== sheetId));
    if (selectedSheetId === sheetId) {
      setSelectedSheetId(null);
    }
  }, []);

  const renameSheet = useCallback((sheetId: string, newName: string) => {
    setSheets(prev => prev.map(sheet =>
      sheet.id === sheetId ? { ...sheet, name: newName } : sheet
    ));
  }, []);

  // ============================================================
  // Part Management
  // ============================================================

  const addPart = useCallback(() => {
    const maxQuantity = Math.max(1, Math.floor(Math.random() * 5) + 1); // placeholder
    setParts(prev => [...prev, { id: `part-${Date.now()}`, name: `Part ${prev.length + 1}`, width: 500, height: 500, quantity: 1 }]);
  }, []);

  const removePart = useCallback((partId: string) => {
    setParts(prev => prev.filter(part => part.id !== partId));
  }, []);

  // ============================================================
  // Optimization
  // ============================================================

  const runOptimization = useCallback(() => {
    if (parts.length === 0) {
      toast.warning(t('cutting.no_parts', 'No parts to optimize. Add parts first.'));
      return;
    }

    if (!selectedSheetId) {
      toast.warning(t('cutting.no_sheet', 'No stock sheet selected. Create or select a stock sheet first.'));
      return;
    }

    const selected = sheets.find(s => s.id === selectedSheetId)!;
    setIsOptimizing(true);

    // Run the optimization engine
    const result = optimizeCutting(parts, {
      width: selected.width,
      height: selected.height,
      kerf: selected.kerf,
      trimMargin: selected.trimMargin,
      allowRotation: selected.allowRotation,
    });

    setOptimizationResult(result);
    setIsOptimizing(false);
    setSelectedSheetId(selected.id); // Keep selected
  }, [parts, sheets, selectedSheetId, toast]);

  // ============================================================
  // CNC Export
  // ============================================================

  const generateCncExport = useCallback((format: CncExportFormat) => {
    if (!optimizationResult) {
      toast.warning(t('cutting.no_optimization', 'No optimization result. Run optimization first.'));
      return;
    }

    const selected = sheets.find(s => s.id === selectedSheetId)!;
    setExportFormat(format);

    // Generate the export job
    const job: CncExportJob = {
      id: `cnc-${Date.now()}-${format}`,
      format,
      sheetId: selected.id,
      partCount: optimizationResult.placedParts,
      generatedAt: new Date().toISOString(),
    };

    // Mock download URL generation
    const baseUrl = '/api/v1/cnc/exports';
    job.downloadUrl = `${baseUrl}/${job.id}.${format.toLowerCase()}?sheet=${selected.id}&format=${format}`;

    setExportJob(job);
  }, [optimizationResult, selectedSheetId, toast]);

  const downloadCncFile = useCallback((format: CncExportFormat) => {
    if (!exportJob || exportJob.format !== format) return;

    const link = document.createElement('a');
    link.href = exportJob.downloadUrl || '';
    link.download = `cutting-${exportJob.id}.${format.toLowerCase()}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success(t('cutting.export_success', 'CNC file exported successfully'));
  }, [exportJob, toast]);

  // ============================================================
  // UI Rendering
  // ============================================================

  return (
    <div className="min-h-screen bg-[var(--color-bg)] text-[var(--color-text)]">
      <nav className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-secondary)]/50 sticky top-0 z-20">
        <div className="max-w-[1800px] mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Boxes className="w-6 h-6 text-[var(--color-brand-primary)]" />
            <h1 className="text-2xl font-bold page-title">{t('cutting.title', 'Cutting Optimization')}</h1>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setSelectedSheetId(null)}
              title={t('cutting.select_sheet', 'Select Stock Sheet')}
            >
              <FolderIcon className="w-4 h-4" /> {t('common.select', 'Select')}
            </button>

            <button
              type="button"
              className="btn-primary"
              onClick={() => addSheet()}
              title={t('cutting.add_sheet', 'Add Stock Sheet')}
              disabled={isOptimizing}
            >
              <Plus className="w-4 h-4" /> {t('cutting.add_sheet', 'Add Sheet')}
            </button>

            <button
              type="button"
              className="btn-ghost"
              onClick={() => addPart()}
              title={t('cutting.add_part', 'Add Part')}
              disabled={isOptimizing}
            >
              <Plus className="w-4 h-4" /> {t('common.add', 'Add')}
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-[1800px] mx-auto p-6">
        {isLoadingPatterns && (
          <div className="flex min-h-[400px] items-center justify-center text-[var(--color-text-muted)]">
            {t('common.loading', 'Loading patterns...')}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column: Parts & Optimization */}
          <div className="lg:col-span-2 space-y-4">
            {/* Parts List */}
            <div className="card p-5 border border-[var(--color-border-subtle)]">
              <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
                <Scissors className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('cutting.parts', 'Parts Library')}
              </h2>

              <div className="space-y-3" ref={null}>
                {parts.map((part, idx) => (
                  <div
                    key={part.id}
                    className="grid grid-cols-[minmax(100px,1fr)_75px_75px_55px_32px] items-end gap-2 rounded-md bg-[var(--color-bg-primary)] p-2"
                  >
                    <label className="label mb-0">
                      Part {idx + 1}
                      <input
                        className="input mt-1"
                        aria-label={`Part ${idx + 1} name`}
                        value={part.name}
                        onChange={(e) => {
                          const updated = { ...part, name: e.target.value };
                          setParts(prev => prev.map(p => p.id === part.id ? updated : p));
                        }}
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
                        onChange={(e) => {
                          const updated = { ...part, width: Number(e.target.value) };
                          setParts(prev => prev.map(p => p.id === part.id ? updated : p));
                        }}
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
                        onChange={(e) => {
                          const updated = { ...part, height: Number(e.target.value) };
                          setParts(prev => prev.map(p => p.id === part.id ? updated : p));
                        }}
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
                        onChange={(e) => {
                          const updated = { ...part, quantity: Number(e.target.value) };
                          setParts(prev => prev.map(p => p.id === part.id ? updated : p));
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      className="btn-ghost text-sm flex items-center gap-1"
                      onClick={() => removePart(part.id)}
                      title={t('cutting.remove_part', 'Remove part')}
                    >
                      <Trash2 className="w-3.5 h-3.5" /> {t('common.remove', 'Remove')}
                    </button>
                  </div>
                ))}
              </div>

              {parts.length === 0 && (
                <p className="text-[var(--color-text-muted)] text-sm">
                  {t('cutting.no_parts_yet', 'No parts added. Add parts to the library above.')}
                </p>
              )}

              {/* Add part button */}
              <div className="mt-3 p-3 bg-[var(--color-bg-secondary)] rounded-lg border border-[var(--color-border-subtle)]">
                <button
                  type="button"
                  className="btn-ghost w-full flex items-center justify-center gap-2"
                  onClick={() => addPart()}
                  title={t('cutting.add_part', 'Add part')}
                >
                  <Plus className="w-4 h-4" /> {t('cutting.add_part', 'Add part')}
                </button>
              </div>
            </div>

            {/* Optimization */}
            <div className="card p-5 border border-[var(--color-border-subtle)]" v-show={!isOptimizing}>
              <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                <Loader2 className="w-5 h-5 animate-spin text-[var(--color-brand-primary)]" /> {t('cutting.optimize', 'Run Optimization')}
              </h2>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">{t('cutting.stock_sheet', 'Stock Sheet')}</label>
                  <select
                    className="input"
                    onChange={(e) => setSelectedSheetId(e.target.value)}
                  >
                    <option value="">-- Select Stock Sheet --</option>
                    {sheets.map((sheet) => (
                      <option key={sheet.id} value={sheet.id}>
                        {sheet.name} · {sheet.width} × {sheet.height} mm · {sheet.thickness} mm · Kerf: {sheet.kerf} mm
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="label">{t('cutting.parts_count', 'Parts Count')}</label>
                  <p className="font-mono text-primary">{parts.length}</p>
                </div>
              </div>

              <button
                type="button"
                className="btn-primary w-full mt-4"
                onClick={() => runOptimization()}
                disabled={parts.length === 0 || !selectedSheetId}
              >
                {isOptimizing ? t('cutting.optimizing', 'Optimizing...') : t('cutting.run_optimize', 'Run Optimization')}
              </button>
            </div>

            {/* Optimization Results */}
            {optimizationResult && (
              <div className="card p-5 border border-[var(--color-border-subtle)] mt-4">
                <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                  <TrendingUp className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('cutting.results', 'Optimization Results')}
                </h2>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('cutting.placed_parts', 'Placed Parts')}</p>
                    <p className="text-2xl font-bold text-primary">{optimizationResult.placedParts}</p>
                  </div>
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('cutting.total_parts', 'Total Parts')}</p>
                    <p className="text-2xl font-bold">{optimizationResult.totalParts}</p>
                  </div>
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('cutting.utilization', 'Utilization')}</p>
                    <p className="text-2xl font-bold text-status-success-text">{(optimizationResult.utilization * 100).toFixed(1)}%</p>
                  </div>
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('cutting.scrap', 'Scrap/Waste')}</p>
                    <p className="text-2xl font-bold text-[var(--color-text-secondary)]">{(optimizationResult.scrapArea * 100).toFixed(1)}%</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('cutting.sheets_required', 'Sheets Required')}</p>
                    <p className="text-2xl font-bold">{optimizationResult.sheets.length}</p>
                  </div>
                  <div>
                    <p className="text-[var(--color-text-muted)]">{t('cutting.unplaced', 'Unplaced Parts')}</p>
                    <p className="text-2xl font-bold text-[var(--color-text-danger)]">{optimizationResult.unplaced.length}</p>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-primary w-full mt-3"
                  onClick={() => setExportFormat('DXF')}
                  disabled={exportJob !== null}
                >
                  {t('cutting.export_dxf', 'Export DXF')}
                </button>
                <button
                  type="button"
                  className="btn-ghost w-full mt-2"
                  onClick={() => setExportFormat('CSV')}
                  disabled={exportJob !== null}
                >
                  {t('cutting.export_csv', 'Export CSV')}
                </button>
              </div>
            )}

            {/* No results yet */}
            {!optimizationResult && isOptimizing && (
              <div className="card p-5 border border-[var(--color-border-subtle)] mt-4 text-center">
                <p className="text-[var(--color-text-muted)]">{t('cutting.calculating', 'Calculating optimal layout...')}</p>
              </div>
            )}
          </div>

          {/* Right Column: Stock Sheets & CNC Export */}
          <div>
            {/* Stock Sheets Management */}
            <div className="card p-5 border border-[var(--color-border-subtle)]">
              <h2 className="text-base font-semibold mb-4 flex items-center gap-2">
                <FolderOpen className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('cutting.stock_sheets', 'Stock Sheets')}
              </h2>

              {sheets.length === 0 && (
                <p className="text-[var(--color-text-muted)] text-sm">
                  {t('cutting.no_sheets_yet', 'No stock sheets yet. Add a stock sheet above.')}
                </p>
              )}

              <div className="space-y-3 max-h-80 overflow-y-auto">
                {sheets.map((sheet) => (
                  <div
                    key={sheet.id}
                    className="p-3 rounded-lg cursor-pointer hover:bg-[var(--color-bg-secondary)] transition-colors"
                    onClick={() => setSelectedSheetId(sheet.id)}
                    style={{
                      border: selectedSheetId === sheet.id ? '2px solid var(--color-brand-primary)' : '1px solid var(--color-border-subtle)',
                    }}
                  >
                    <div className="flex items-center gap-3">
                      <span className="font-medium">{sheet.name}</span>
                      <span className="text-xs text-[var(--color-text-muted)]">
                        {sheet.width} × {sheet.height} mm · {sheet.thickness} mm · {sheet.parts.length} parts
                      </span>
                    </div>
                    <div className="text-xs text-[var(--color-text-muted)] mt-1">
                      {t('cutting.utilization', 'Utilization')}: {(sheet.utilization * 100).toFixed(1)}%
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* CNC Export */}
            {exportJob && (
              <div className="card p-5 border border-[var(--color-border-subtle)] mt-4">
                <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                  <Export className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('cutting.export_title', 'CNC Export Job')}
                </h2>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div>
                    <p className="text-sm text-[var(--color-text-muted)]">{t('cutting.format', 'Format')}</p>
                    <p className="text-lg font-bold">{exportJob.format.toUpperCase()}</p>
                  </div>
                  <div>
                    <p className="text-sm text-[var(--color-text-muted)]">{t('cutting.parts', 'Parts')}</p>
                    <p className="text-lg font-bold">{exportJob.partCount}</p>
                  </div>
                </div>

                <p className="text-sm text-[var(--color-text-muted)] mb-3">
                  {t('cutting.generated', 'Generated')} {new Date(exportJob.generatedAt).toLocaleDateString()}
                </p>

                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-ghost flex-1"
                    onClick={() => downloadCncFile(exportJob.format)}
                    title={t('cutting.download', 'Download file')}
                  >
                    <Download className="w-3.5 h-3.5" /> {t('common.download', 'Download')}
                  </button>
                  <button
                    type="button"
                    className="btn-ghost flex-1"
                    onClick={() => {
                      // Regenerate with different format
                      setExportJob(prev => prev ? null : {
                        id: `cnc-${Date.now()}-${exportJob.format}`,
                        format: exportJob.format,
                        sheetId: exportJob.sheetId,
                        partCount: exportJob.partCount,
                        generatedAt: new Date().toISOString(),
                      });
                    }}
                    title={t('cutting.change_format', 'Change format')}
                  >
                    <RotateCw className="w-3.5 h-3.5" /> {t('common.change', 'Change')}
                  </button>
                </div>

                <p className="text-xs text-[var(--color-text-muted)]">
                  {t('cutting.download_url', 'Download URL:')} {exportJob.downloadUrl || 'Generating...'}
                </p>
              </div>
            )}

            {/* Add New Stock Sheet Form */}
            {selectedSheetId === null && (
              <div className="card p-5 border border-[var(--color-border-subtle)] mt-4">
                <h2 className="text-base font-semibold mb-3 flex items-center gap-2">
                  <SettingsIcon className="w-5 h-5 text-[var(--color-brand-primary)]" /> {t('cutting.add_new_sheet', 'Add New Stock Sheet')}
                </h2>

                <form
                  className="space-y-4"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addSheet();
                  }}
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label">{t('cutting.sheet_name', 'Sheet Name')}</label>
                      <input
                        type="text"
                        className="input"
                        value={newSheetName}
                        onChange={(e) => setNewSheetName(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="label">{t('cutting.width', 'Width (mm)')}</label>
                      <input
                        type="number"
                        className="input"
                        min="500"
                        max="4000"
                        value={newSheetWidth}
                        onChange={(e) => setNewSheetWidth(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label">{t('cutting.height', 'Height (mm)')}</label>
                      <input
                        type="number"
                        className="input"
                        min="500"
                        max="4000"
                        value={newSheetHeight}
                        onChange={(e) => setNewSheetHeight(Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="label">{t('cutting.thickness', 'Thickness (mm)')}</label>
                      <input
                        type="number"
                        className="input"
                        min="2"
                        max="50"
                        value={newSheetThickness}
                        onChange={(e) => setNewSheetThickness(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label">{t('cutting.kerf', 'Kerf (mm)')}</label>
                      <input
                        type="number"
                        className="input"
                        min="0.1"
                        max="2"
                        step="0.1"
                        value={newSheetKerf}
                        onChange={(e) => setNewSheetKerf(Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <label className="label">{t('cutting.trim_margin', 'Trim Margin (mm)')}</label>
                      <input
                        type="number"
                        className="input"
                        min="0"
                        max="100"
                        value={newSheetTrimMargin}
                        onChange={(e) => setNewSheetTrimMargin(Number(e.target.value))}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="label">{t('cutting.allow_rotation', 'Allow Rotation')}</label>
                      <label className="relative flex items-center">
                        <input
                          type="checkbox"
                          checked={newSheetAllowRotation}
                          onChange={(e) => setNewSheetAllowRotation(e.target.checked)}
                          className="checkbox"
                        />
                        <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] text-xs">{t('common.yes', 'Yes')}</span>
                      </label>
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="btn-primary w-full"
                  >
                    {t('cutting.create_sheet', 'Create Stock Sheet')}
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>

        {/* Bottom Summary when optimization has run */}
        {optimizationResult && (
          <footer className="mt-6 pt-6 border-t border-[var(--color-border-subtle)] flex flex-col lg:flex-row gap-4 justify-between">
            <div>
              <p className="text-xs text-[var(--color-text-muted)]">
                {t('cutting.hint', 'Tip:')} {t('cutting.hint_text', 'Optimize cutting layouts to maximize material yield and generate CNC export files for production.')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="btn-ghost text-sm"
                onClick={() => setOptimizationResult(null)}
                title={t('common.reset', 'Reset')}
              >
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> {t('common.reset', 'Reset')}
              </button>
            </div>
          </footer>
        )}
      </main>
    </div>
  );
};