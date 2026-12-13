import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileSpreadsheet, FileText, Table2, AlertTriangle, Settings2 } from 'lucide-react';
import { useAppToast } from '../../App';
import { generateTemplatedDownload } from './templateEngine';
import { listTemplatesFor, resolveTemplate, subscribeTemplates } from './templateStore';
import {
  TemplateUnavailableError,
  type DocumentTemplate,
  type ExportFormat,
  type TemplateCategory,
  type TemplatePayload,
} from './types';

interface TemplatedExportControlProps {
  category: TemplateCategory;
  formats?: ExportFormat[];
  getPayload: (format: ExportFormat) => TemplatePayload | Promise<TemplatePayload>;
  compact?: boolean;
  disabled?: boolean;
  label?: string;
  className?: string;
}

const FORMAT_META: Record<ExportFormat, { short: string; icon: typeof FileText }> = {
  PDF: { short: 'PDF', icon: FileText },
  XLSX: { short: 'XLSX', icon: FileSpreadsheet },
  CSV: { short: 'CSV', icon: Table2 },
};

export function TemplatedExportControl({
  category,
  formats = ['PDF', 'XLSX', 'CSV'],
  getPayload,
  compact = false,
  disabled = false,
  label,
  className = '',
}: TemplatedExportControlProps) {
  const toast = useAppToast();
  const navigate = useNavigate();
  const [busyFormat, setBusyFormat] = useState<ExportFormat | null>(null);
  const [unavailableError, setUnavailableError] = useState<TemplateUnavailableError | null>(null);
  const [versionTick, setVersionTick] = useState(0);

  useEffect(() => {
    return subscribeTemplates(() => setVersionTick((v) => v + 1));
  }, []);

  const getActiveTemplatePreview = (format: ExportFormat): DocumentTemplate | null => {
    // Depend on versionTick so tooltips refresh when user edits templates
    void versionTick;
    try {
      return resolveTemplate(category, format);
    } catch {
      return null;
    }
  };

  const handleDownload = async (format: ExportFormat) => {
    setUnavailableError(null);
    setBusyFormat(format);
    try {
      // Strictly validate template availability BEFORE preparing payload
      resolveTemplate(category, format);
      const payload = await getPayload(format);
      const result = generateTemplatedDownload({
        category,
        format,
        payload,
      });
      toast.success(
        `Exported ${result.filename}`,
        `Applied ${result.template.origin === 'CUSTOM' ? 'Custom' : 'Predefined'} template: ${result.template.name} (${result.template.code})`
      );
    } catch (err) {
      if (err instanceof TemplateUnavailableError) {
        setUnavailableError(err);
        toast.error('Required Template Unavailable', err.reason);
      } else {
        const msg = err instanceof Error ? err.message : 'Unable to generate templated file.';
        toast.error('Export Failed', msg);
      }
    } finally {
      setBusyFormat(null);
    }
  };

  return (
    <div className={`inline-flex flex-col items-end gap-1.5 ${className}`}>
      <div className="inline-flex items-center gap-1.5 flex-wrap">
        {label && !compact && (
          <span className="text-xs text-[var(--color-text-muted)] mr-1 whitespace-nowrap shrink-0">
            {label}
          </span>
        )}
        {formats.map((format) => {
          const meta = FORMAT_META[format];
          const Icon = meta.icon;
          const activeTpl = getActiveTemplatePreview(format);
          const availableCount = listTemplatesFor(category, format, false).length;
          const isBusy = busyFormat === format;
          const title = activeTpl
            ? `Download ${format} using ${activeTpl.origin === 'CUSTOM' ? 'Custom' : 'Predefined'} template: ${activeTpl.name} (${activeTpl.code})`
            : `No active ${format} template configured — click for details`;

          return (
            <button
              key={format}
              type="button"
              onClick={() => void handleDownload(format)}
              disabled={disabled || isBusy}
              title={title}
              className={`inline-flex items-center gap-1.5 rounded-lg border font-medium transition-colors whitespace-nowrap shrink-0 ${
                compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1.5 text-xs'
              } ${
                availableCount > 0
                  ? 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)]'
                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
              } disabled:opacity-50`}
            >
              {isBusy ? (
                <Download className="w-3.5 h-3.5 animate-bounce" aria-hidden="true" />
              ) : (
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{compact ? meta.short : `Export ${meta.short}`}</span>
              {activeTpl?.origin === 'CUSTOM' && !compact && (
                <span className="text-[10px] font-mono text-[var(--color-brand-primary-text)]">
                  · Custom
                </span>
              )}
            </button>
          );
        })}
      </div>

      {unavailableError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 max-w-md"
        >
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
          <span className="flex-1">{unavailableError.reason}</span>
          <button
            type="button"
            onClick={() => navigate('/templates')}
            className="inline-flex items-center gap-1 rounded bg-amber-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 whitespace-nowrap shrink-0"
          >
            <Settings2 className="w-3 h-3" />
            Templates
          </button>
        </div>
      )}
    </div>
  );
}
