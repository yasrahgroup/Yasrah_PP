import { CheckCircle, Clock, ExternalLink, ArrowRight, AlertTriangle } from 'lucide-react';
import { Button, Card, CardHeader, CardFooter, Badge } from '../../../../../shared/components/ui';

export type ManufacturingStepStatus = 'pending' | 'active' | 'completed' | 'error';

export interface ManufacturingStepData {
  stepNumber: number;
  title: string;
  subtitle: string;
  status: ManufacturingStepStatus;
  workCenter: string;
  operator?: string;
  stationCode?: string;
  plannedQty?: string;
  completedQty?: string;
  breakageQty?: string;
  batchNo?: string;
  startTime?: string;
  endTime?: string;
  comments?: string;
  showCuttingMode?: boolean;
  cuttingMode?: 'START' | 'CLOSE';
  onCuttingModeChange?: (mode: 'START' | 'CLOSE') => void;
  onNext: () => void;
  onOpenStation?: () => void;
  nextStepLabel: string;
}

const statusConfig = {
  pending: { variant: 'neutral' as const, label: 'Pending', icon: Clock },
  active: { variant: 'info' as const, label: 'In Progress', icon: Clock },
  completed: { variant: 'success' as const, label: 'Completed', icon: CheckCircle },
  error: { variant: 'danger' as const, label: 'Error', icon: AlertTriangle },
};

export function ManufacturingStep({
  stepNumber,
  title,
  subtitle,
  status,
  workCenter,
  operator,
  stationCode,
  plannedQty,
  completedQty,
  breakageQty,
  batchNo,
  startTime,
  endTime,
  comments,
  showCuttingMode,
  cuttingMode,
  onCuttingModeChange,
  onNext,
  onOpenStation,
  nextStepLabel,
}: ManufacturingStepData) {
  const { variant: statusVariant, label: statusLabel } = statusConfig[status];

  const headerActions = (
    <div className="flex items-center gap-2">
      <Badge variant={statusVariant} label={statusLabel} />
      {onOpenStation && (
        <Button
          variant="secondary"
          leftIcon={<ExternalLink className="w-4 h-4" />}
          onClick={onOpenStation}
        >
          Live Station
        </Button>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title={`Step ${stepNumber} · ${title}`}
          description={subtitle}
        >
          {headerActions}
        </CardHeader>
      </Card>

      {/* Summary Strip */}
      <Card className="p-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-sm">
          <div>
            <p className="text-[var(--color-text-muted)] text-xs uppercase">Job Card</p>
            <p className="font-bold text-[var(--color-text-primary)] font-mono">JC-2026-1048</p>
          </div>
          <div>
            <p className="text-[var(--color-text-muted)] text-xs uppercase">Order</p>
            <p className="font-bold text-[var(--color-text-primary)] font-mono">MO-2026-0876</p>
          </div>
          <div>
            <p className="text-[var(--color-text-muted)] text-xs uppercase">Station</p>
            <p className="font-bold text-[var(--color-text-primary)]">{stationCode || workCenter}</p>
          </div>
          <div>
            <p className="text-[var(--color-text-muted)] text-xs uppercase">Planned Output</p>
            <p className="font-bold text-[var(--color-text-primary)]">{plannedQty || '—'}</p>
          </div>
          <div>
            <p className="text-[var(--color-text-muted)] text-xs uppercase">Operator</p>
            <p className="font-bold text-[var(--color-text-primary)]">{operator || '—'}</p>
          </div>
        </div>
      </Card>

      {/* Cutting Mode Toggle */}
      {showCuttingMode && (
        <Card className="p-4">
          <div className="bg-[var(--color-neutral-100)] p-0.5 rounded-lg flex text-sm" role="radiogroup" aria-label="Cutting mode">
            <button
              type="button"
              onClick={() => onCuttingModeChange?.('START')}
              role="radio"
              aria-checked={cuttingMode === 'START'}
              className={`px-4 py-2 rounded-md font-semibold transition-all ${
                cuttingMode === 'START'
                  ? 'bg-white shadow text-[var(--color-brand-primary)]'
                  : 'text-[var(--color-text-muted)]'
              }`}
            >
              START View
            </button>
            <button
              type="button"
              onClick={() => onCuttingModeChange?.('CLOSE')}
              role="radio"
              aria-checked={cuttingMode === 'CLOSE'}
              className={`px-4 py-2 rounded-md font-semibold transition-all ${
                cuttingMode === 'CLOSE'
                  ? 'bg-white shadow text-[var(--color-status-success-text)]'
                  : 'text-[var(--color-text-muted)]'
              }`}
            >
              CLOSE View
            </button>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Station Scanner / Confirmation */}
        <Card className="space-y-4">
          <CardHeader
            title={
              showCuttingMode
                ? cuttingMode === 'START'
                  ? 'Station Scanner · Scan QR to START'
                  : 'Station Scanner · Scan QR to CLOSE'
                : 'Work Center Event'
            }
          />
          <div className="border-2 border-dashed border-[var(--color-brand-primary)] rounded-xl bg-[var(--color-brand-primary-light)] p-5 flex flex-col items-center justify-center text-center">
            <div className="w-28 h-28 bg-white border border-[var(--color-neutral-300)] rounded-lg p-2 shadow-sm flex items-center justify-center mb-2">
              <svg className="w-20 h-20 text-[var(--color-neutral-800)]" viewBox="0 0 100 100">
                <rect x="10" y="10" width="80" height="80" fill="none" stroke="currentColor" strokeWidth="4"/>
                <rect x="20" y="20" width="15" height="15" fill="currentColor"/>
                <rect x="65" y="20" width="15" height="15" fill="currentColor"/>
                <rect x="20" y="65" width="15" height="15" fill="currentColor"/>
              </svg>
            </div>
            <span className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1.5 ${
              status === 'completed' || status === 'active'
                ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]'
                : 'bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]'
            }`}>
              {status === 'completed' ? (
                <>
                  <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  {showCuttingMode ? (cuttingMode === 'START' ? 'START QR scan accepted' : 'Closure QR scan accepted') : 'Completed'}
                </>
              ) : status === 'active' ? (
                <>
                  <Clock className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  In Progress
                </>
              ) : (
                <>
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Ready to Start
                </>
              )}
            </span>
          </div>

          <div className={`p-3 rounded text-xs ${
            status === 'completed'
              ? 'bg-[var(--color-status-success-bg)] border border-[var(--color-status-success-border)] text-[var(--color-status-success-text)]'
              : status === 'active'
              ? 'bg-[var(--color-brand-primary-light)] border border-[var(--color-brand-primary)] text-[var(--color-brand-primary-text)]'
              : 'bg-[var(--color-neutral-100)] border border-[var(--color-neutral-200)] text-[var(--color-text-secondary)]'
          }`} role="status" aria-live="polite">
            <div className="flex items-start gap-2">
              {status === 'completed' ? (
                <CheckCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              ) : status === 'active' ? (
                <Clock className="w-4 h-4 flex-shrink-0 animate-spin" aria-hidden="true" />
              ) : (
                <Clock className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
              )}
              <div>
                <div className="font-bold">
                  {status === 'completed'
                    ? (showCuttingMode ? (cuttingMode === 'START' ? 'Operation Started' : 'Operation Completed & Locked') : 'Completed')
                    : status === 'active'
                    ? 'In Progress'
                    : 'Ready to Start'}
                </div>
                Station {stationCode || workCenter} identified automatically. Server captures non-editable timestamps.
              </div>
            </div>
          </div>
        </Card>

        {/* Operator Completion Entry */}
        <Card className="space-y-4">
          <CardHeader title="Department Production Record" />
          {plannedQty && completedQty && (
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-[var(--color-text-muted)]">Planned Quantity</p>
                <p className="text-base font-bold text-[var(--color-text-primary)]">{plannedQty}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Completed Quantity</p>
                <p className="text-base font-bold text-[var(--color-status-success-text)]">{completedQty}</p>
              </div>
              {breakageQty && (
                <div>
                  <p className="text-[var(--color-text-muted)]">Breakage Quantity</p>
                  <p className="text-base font-bold text-[var(--color-status-danger-text)]">{breakageQty}</p>
                </div>
              )}
              <div>
                <p className="text-[var(--color-text-muted)]">Work Center Station</p>
                <p className="text-base font-bold text-[var(--color-text-primary)]">{workCenter}</p>
              </div>
            </div>
          )}

          {(startTime || endTime) && (
            <div className="space-y-2 text-sm">
              {startTime && (
                <div className="p-2.5 bg-[var(--color-neutral-100)] rounded border flex justify-between">
                  <span className="text-[var(--color-text-muted)] text-xs uppercase">START TIMESTAMP (GST)</span>
                  <span className="font-mono font-bold text-[var(--color-text-primary)]">{startTime}</span>
                </div>
              )}
              {endTime && (
                <div className="p-2.5 bg-[var(--color-neutral-100)] rounded border flex justify-between">
                  <span className="text-[var(--color-text-muted)] text-xs uppercase">CLOSE TIMESTAMP (GST)</span>
                  <span className="font-mono font-bold text-[var(--color-text-primary)]">{endTime}</span>
                </div>
              )}
            </div>
          )}

          {comments && (
            <div>
              <p className="text-[var(--color-text-muted)] text-xs mb-1">Department Comments</p>
              <div className="p-2.5 bg-[var(--color-neutral-100)] rounded border text-sm text-[var(--color-text-secondary)]">
                {comments}
              </div>
            </div>
          )}

          {status === 'completed' && (
            <div className="p-3 bg-[var(--color-status-success-bg)] border border-[var(--color-status-success-border)] rounded text-xs text-[var(--color-status-success-text)]">
              <span className="font-bold">Completed:</span> Department closed successfully. Ready for the next operation.
            </div>
          )}
        </Card>
      </div>

      {batchNo && (
        <Card className="p-4 flex items-center justify-between text-sm">
          <div>
            <p className="text-[var(--color-text-muted)] text-xs uppercase">Work Center</p>
            <p className="font-bold text-[var(--color-text-primary)]">{workCenter}</p>
            <p className="text-[var(--color-text-muted)]">Authorized station</p>
          </div>
          <div>
            <p className="text-[var(--color-text-muted)] text-xs uppercase">Output</p>
            <p className="font-bold text-[var(--color-status-success-text)]">{completedQty || plannedQty}</p>
            <p className="text-[var(--color-text-muted)]">Target: {plannedQty}</p>
          </div>
          {endTime && (
            <div>
              <p className="text-[var(--color-text-muted)] text-xs uppercase">End Scan</p>
              <p className="font-bold text-[var(--color-status-success-text)]">Recorded</p>
              <p className="text-[var(--color-text-muted)]">Server-controlled timestamp</p>
            </div>
          )}
        </Card>
      )}

      <CardFooter align="between">
        {onOpenStation && (
          <Button
            variant="secondary"
            leftIcon={<ExternalLink className="w-4 h-4" />}
            onClick={onOpenStation}
          >
            Open Interactive Shop-Floor Scanner
          </Button>
        )}
        <Button
          variant="primary"
          rightIcon={<ArrowRight className="w-4 h-4" />}
          onClick={onNext}
        >
          {nextStepLabel}
        </Button>
      </CardFooter>
    </div>
  );
}