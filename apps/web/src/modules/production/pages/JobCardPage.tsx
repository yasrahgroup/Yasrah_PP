import { useState, type ComponentType } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { JobCardDetailResponse, RoutingStepSummary } from '@yasrah/api-client';
import { jobCardsApi, qcApi, scansApi } from '../../../shared/api/endpoints';
import { StatusBadge, formatStatusLabel } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import { ConfirmDialog } from '../../../shared/components/ConfirmDialog';
import { CopyButton } from '../../../shared/components/CopyButton';
import { QRCodeImage } from '../../../shared/components/QRCodeImage';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useAppToast } from '../../../App';
import { Printer, RefreshCw, AlertCircle, CheckCircle, Package, Search, TrendingUp, Lock, Play, Square } from 'lucide-react';
import { format } from 'date-fns';

const STAGE_ICONS: Record<string, ComponentType<{ className?: string }>> = {
  CUTTING: Search,
  GRINDING: TrendingUp,
  TEMPERING: Package,
  ASSEMBLY: CheckCircle,
  QC: AlertCircle,
  PACKING: Package,
};

export function JobCardPage() {
  const { id } = useParams<{ id: string }>();
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [showPrint, setShowPrint] = useState(false);
  const [closeConfirm, setCloseConfirm] = useState(false);
  const [closeError, setCloseError] = useState<string | null>(null);
  const [incompleteSteps, setIncompleteSteps] = useState<string[]>([]);
  const [activeStepId, setActiveStepId] = useState<string | null>(null);

  const { data: jobCard, isLoading, error, refetch } = useQuery({
    queryKey: ['job-card', id],
    queryFn: () => jobCardsApi.get(id!),
    enabled: !!id,
  });

  const { data: reworkItems } = useQuery({
    queryKey: ['qc-rework', id],
    queryFn: () => qcApi.listRework(id!),
    enabled: !!id,
  });

  const stepScanMutation = useMutation({
    mutationFn: ({ step, action }: { step: RoutingStepSummary; action: 'START' | 'CLOSE' }) => {
      if (!jobCard?.qr_token) {
        throw new Error('Job card QR token is missing');
      }
      setActiveStepId(step.id);
      return scansApi.submit({
        qr_token: jobCard.qr_token,
        station_code: step.work_center_code,
        action,
        completed_qty: action === 'CLOSE' ? Math.max(1, step.planned_qty) : undefined,
      });
    },
    onSuccess: (res, { step, action }) => {
      toast.success(
        action === 'START' ? 'Stage Started' : 'Stage Closed',
        `${formatStatusLabel(res.stage)} at ${step.work_center_code}`
      );
      void queryClient.invalidateQueries({ queryKey: ['job-card', id] });
      void queryClient.invalidateQueries({ queryKey: ['production-summary'] });
    },
    onError: (err: unknown) => {
      toast.error('Stage Action Failed', getApiErrorMessage(err, 'Could not update stage'));
    },
    onSettled: () => {
      setActiveStepId(null);
    },
  });

  const handleCloseJobCard = async () => {
    setCloseError(null);
    setIncompleteSteps([]);
    try {
      const res = await jobCardsApi.close(id!);
      if (res && res.success === false) {
        setCloseError(res.message || 'Job card cannot be closed yet.');
        setIncompleteSteps(res.incomplete_steps || []);
        setCloseConfirm(false);
        return;
      }
      toast.success('Job Card Closed', 'Job card has been closed successfully.');
      await refetch();
      setCloseConfirm(false);
    } catch (err: unknown) {
      const data = (err as { response?: { data?: { incomplete_steps?: string[]; detail?: { incomplete_steps?: string[] } } } })?.response?.data;
      const steps = data?.incomplete_steps || data?.detail?.incomplete_steps || [];
      setIncompleteSteps(steps);
      setCloseError(getApiErrorMessage(err, 'Failed to close job card'));
      setCloseConfirm(false);
    }
  };

  if (isLoading) {
    return <TableSkeleton rows={6} columns={4} />;
  }

  if (error) {
    return (
      <div className="text-center py-12" role="alert">
        <AlertCircle className="w-12 h-12 text-[var(--color-status-danger-text)] mx-auto mb-4" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-[var(--color-text-primary)]">Failed to load job card</h2>
        <button onClick={() => void refetch()} className="btn-primary mt-4">
          Retry
        </button>
      </div>
    );
  }

  if (!jobCard) {
    return (
      <div className="text-center py-12">
        <Search className="w-12 h-12 text-[var(--color-text-muted)] mx-auto mb-4" aria-hidden="true" />
        <h2 className="text-xl font-semibold text-[var(--color-text-primary)]">Job card not found</h2>
      </div>
    );
  }

  const order = jobCard.production_order;
  const routingSteps = jobCard.routing_steps || [];
  const openReworkCount = (reworkItems || []).filter((r) => !r.released_at && !r.decision).length;

  return (
    <div className="space-y-5">
      <div className="breadcrumb">
        Manufacturing <span className="mx-1">/</span> Production Orders <span className="mx-1">/</span>{' '}
        {order?.order_no ? `${order.order_no} / ` : ''}
        {jobCard.job_card_no}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="page-title text-[24px] font-bold">Production Job Card</h1>
            <StatusBadge status={jobCard.status} className="rounded-md" />
            <CopyButton text={jobCard.job_card_no} label="Copy Job Card" />
            {jobCard.qr_token && <CopyButton text={jobCard.qr_token} label="Copy QR Token" />}
          </div>
          <p className="text-xs text-[var(--color-text-muted)] mt-1">
            Complete production routing and department tracking for the job card.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-4 h-4" />} onClick={() => void refetch()}>
            Refresh
          </Button>
          <Button variant="primary" size="sm" leftIcon={<Printer className="w-4 h-4" />} onClick={() => setShowPrint(true)}>
            Print
          </Button>
          {jobCard.status !== 'CLOSED' && jobCard.status !== 'LOCKED' && (
            <Button variant="danger" size="sm" leftIcon={<Lock className="w-4 h-4" />} onClick={() => setCloseConfirm(true)}>
              Close Card
            </Button>
          )}
        </div>
      </div>

      {closeError && (
        <div
          className="p-4 bg-[var(--color-status-danger-bg)] border border-[var(--color-status-danger-border)] rounded-lg text-sm text-[var(--color-status-danger-text)] space-y-2"
          role="alert"
        >
          <p className="font-semibold">{closeError}</p>
          {incompleteSteps.length > 0 && (
            <ul className="list-disc list-inside text-xs space-y-1">
              {incompleteSteps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="card">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
          <div className="flex-1 min-w-0">
            <h3 className="text-heading-sm text-[var(--color-text-primary)] mb-4">Job Information</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-3 text-body-sm">
              <InfoRow label="Job Card Number" value={jobCard.job_card_no} mono />
              <InfoRow label="Production Order" value={order?.order_no || 'None'} />
              <InfoRow label="Order Date" value={jobCard.created_at ? format(new Date(jobCard.created_at), 'dd MMM yyyy') : 'None'} />
              <InfoRow label="Delivery Date" value={order?.delivery_date ? format(new Date(order.delivery_date), 'dd MMM yyyy') : 'None'} />
              <InfoRow label="Customer" value={order?.customer_name || jobCard.customer_name || 'None'} />
              <InfoRow label="Project" value={order?.project_name || jobCard.project_name || 'None'} />
              <InfoRow label="Product" value={order?.product_name || jobCard.product_name || 'None'} />
              <InfoRow label="Glass Specification" value={order?.glass_spec || 'None'} />
              <InfoRow
                label="Size (W × H)"
                value={order?.width_mm && order?.height_mm ? `${order.width_mm} × ${order.height_mm} mm` : 'None'}
              />
              <InfoRow label="Order Quantity" value={`${order?.quantity || 0} Units`} />
              <InfoRow label="Production Notes" value={order?.instructions || 'None'} />
            </div>
          </div>

          <div className="flex-shrink-0 flex flex-col items-center justify-center p-4 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] min-w-[180px]">
            <p className="text-overline text-[var(--color-text-muted)] mb-2">Traveler QR Code</p>
            <div className="p-2 bg-white border border-[var(--color-border-default)] rounded-lg shadow-xs">
              <QRCodeImage
                value={(jobCard as { qr_url?: string }).qr_url || jobCard.qr_token || jobCard.job_card_no}
                size={128}
                alt={`QR Code for ${jobCard.job_card_no}`}
              />
            </div>
            <p className="font-mono text-caption font-semibold text-[var(--color-text-primary)] mt-2">
              {jobCard.job_card_no}
            </p>
            {jobCard.qr_expires_at && (
              <p className="text-[11px] text-[var(--color-text-muted)] mt-0.5">
                Expires {format(new Date(jobCard.qr_expires_at), 'dd MMM yyyy')}
              </p>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-[var(--color-border-subtle)]">
          {(() => {
            const totalQty = Math.max(1, order?.quantity || 0);
            const assembledQty = routingSteps.find((s) => s.stage === 'ASSEMBLY')?.completed_qty || 0;
            const qcQty = routingSteps.find((s) => s.stage === 'QC')?.completed_qty || 0;
            const packedQty = routingSteps.find((s) => s.stage === 'PACKING')?.completed_qty || 0;
            const balanceQty = order?.quantity ? Math.max(0, order.quantity - packedQty) : 0;

            return (
              <>
                <CompactSummary
                  label="Assembled"
                  value={`${assembledQty} / ${order?.quantity || 0}`}
                  unit="Units"
                  pct={(assembledQty / totalQty) * 100}
                  color="text-[var(--color-text-primary)]"
                />
                <CompactSummary
                  label="QC Passed"
                  value={`${qcQty}`}
                  unit="Units"
                  pct={(qcQty / totalQty) * 100}
                  color="text-[var(--color-status-success-text)]"
                />
                <CompactSummary
                  label="Rework"
                  value={`${openReworkCount}`}
                  unit="Units"
                  pct={(openReworkCount / totalQty) * 100}
                  color="text-[var(--color-status-danger-text)]"
                />
                <CompactSummary
                  label="Packed"
                  value={`${packedQty}`}
                  unit="Units"
                  pct={(packedQty / totalQty) * 100}
                  color="text-[var(--color-brand-primary-text)]"
                />
                <CompactSummary
                  label="Balance"
                  value={`${balanceQty}`}
                  unit="Units"
                  pct={(balanceQty / totalQty) * 100}
                  color="text-[var(--color-text-secondary)]"
                />
              </>
            );
          })()}
        </div>
      </div>

      <div className="card">
        <h3 className="text-heading-sm text-[var(--color-text-primary)] mb-4">Production Routing</h3>
        <div className="space-y-3">
          {routingSteps.map((step) => (
            <RoutingStepCard
              key={step.id}
              step={step}
              isBusy={activeStepId === step.id && stepScanMutation.isPending}
              canAct={Boolean(jobCard.qr_token) && jobCard.status !== 'CLOSED' && jobCard.status !== 'LOCKED'}
              onStart={() => stepScanMutation.mutate({ step, action: 'START' })}
              onClose={() => stepScanMutation.mutate({ step, action: 'CLOSE' })}
            />
          ))}
        </div>
      </div>

      {showPrint && (
        <div className="fixed inset-0 z-[var(--z-modal)] bg-[var(--color-bg-surface)] p-8 print-area overflow-auto">
          <PrintJobCard jobCard={jobCard} onClose={() => setShowPrint(false)} />
        </div>
      )}

      {closeConfirm && (
        <ConfirmDialog
          isOpen={true}
          onClose={() => setCloseConfirm(false)}
          onConfirm={() => void handleCloseJobCard()}
          title="Close Job Card"
          message="This will permanently close the job card. All production stages must be completed, quantities must match, and all QC holds must be resolved. This action cannot be undone."
          confirmText="Close Job Card"
          variant="danger"
        />
      )}
    </div>
  );
}

function InfoRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[150px_minmax(0,1fr)] items-start gap-2">
      <span className="text-text-secondary">{label}</span>
      <span className={`font-medium text-text-primary ${mono ? 'font-mono' : ''}`}>{value}</span>
    </div>
  );
}

function CompactSummary({
  label,
  value,
  unit,
  pct,
  color,
}: {
  label: string;
  value: string;
  unit: string;
  pct: number;
  color: string;
}) {
  const barColor = color.includes('success')
    ? 'bg-[var(--color-status-success-text)]'
    : color.includes('danger')
      ? 'bg-[var(--color-status-danger-text)]'
      : color.includes('brand-primary')
        ? 'bg-[var(--color-brand-primary)]'
        : color.includes('text-secondary')
          ? 'bg-[var(--color-neutral-400)]'
          : 'bg-[var(--color-brand-primary)]';

  const clampedPct = Math.max(0, Math.min(100, pct));

  return (
    <div className="px-5 py-2 first:pl-1">
      <p className="text-caption text-[var(--color-text-muted)] mb-1">{label}</p>
      <p className={`text-heading-lg font-bold ${color}`}>
        {value} <span className="text-caption font-normal text-[var(--color-text-muted)]">{unit}</span>
      </p>
      <div className="h-1.5 bg-[var(--color-border-subtle)] rounded-full mt-2 overflow-hidden">
        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${clampedPct}%` }} />
      </div>
    </div>
  );
}

function RoutingStepCard({
  step,
  isBusy,
  canAct,
  onStart,
  onClose,
}: {
  step: RoutingStepSummary;
  isBusy: boolean;
  canAct: boolean;
  onStart: () => void;
  onClose: () => void;
}) {
  const Icon = STAGE_ICONS[step.stage.toUpperCase() as keyof typeof STAGE_ICONS] || Search;
  const isCompleted = step.status === 'COMPLETED';
  const isInProgress = step.status === 'IN_PROGRESS';

  return (
    <div
      className={`flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-lg border transition-colors ${isInProgress
        ? 'bg-[var(--color-status-info-bg)] border-[var(--color-status-info-border)]'
        : 'bg-[var(--color-bg-primary)] border-[var(--color-border-subtle)] hover:bg-[var(--color-bg-surface-hover)]'
        }`}
    >
      <div
        className={`flex-shrink-0 w-10 h-10 rounded-xl flex items-center justify-center ${isCompleted
          ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]'
          : isInProgress
            ? 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)] animate-pulse'
            : 'bg-[var(--color-status-neutral-bg)] text-[var(--color-text-muted)]'
          }`}
      >
        <Icon className="w-5 h-5" aria-hidden="true" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="font-semibold text-[var(--color-text-primary)]">{formatStatusLabel(step.stage)}</span>
          <StatusBadge status={step.status} size="sm" />
          <span className="text-caption font-medium text-[var(--color-text-muted)] bg-[var(--color-bg-surface)] px-2 py-0.5 rounded border border-[var(--color-border-subtle)]">
            Step {step.sequence}
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-4 gap-y-1.5 text-body-sm text-[var(--color-text-secondary)] mt-2">
          <div className="truncate">
            <span className="text-[var(--color-text-muted)]">Station: </span>
            <span className="font-mono font-medium text-[var(--color-text-primary)]">{step.work_center_code}</span>
          </div>
          <div className="truncate">
            <span className="text-[var(--color-text-muted)]">Planned: </span>
            <span className="font-medium text-[var(--color-text-primary)]">{step.planned_qty} {step.qty_unit}</span>
          </div>
          <div className="truncate">
            <span className="text-[var(--color-text-muted)]">Completed: </span>
            <span className="font-medium text-[var(--color-text-primary)]">{step.completed_qty} {step.qty_unit}</span>
          </div>
          {step.operator_name && (
            <div className="truncate">
              <span className="text-[var(--color-text-muted)]">Operator: </span>
              <span className="font-medium text-[var(--color-text-primary)]">{step.operator_name}</span>
            </div>
          )}
          {(step.start_at || step.end_at) && (
            <div className="truncate text-caption flex items-center gap-2">
              {step.start_at && <span>Start: {format(new Date(step.start_at), 'MMM d, HH:mm')}</span>}
              {step.end_at && <span>End: {format(new Date(step.end_at), 'MMM d, HH:mm')}</span>}
            </div>
          )}
        </div>
      </div>

      {canAct && !isCompleted && (
        <div className="flex items-center gap-2 flex-shrink-0 sm:self-center">
          {!isInProgress && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={<Play className="w-3.5 h-3.5" />}
              loading={isBusy}
              onClick={onStart}
            >
              Start Stage
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="primary"
            leftIcon={<Square className="w-3.5 h-3.5" />}
            loading={isBusy}
            onClick={onClose}
          >
            Close Stage
          </Button>
        </div>
      )}
    </div>
  );
}

function PrintJobCard({ jobCard, onClose }: { jobCard: JobCardDetailResponse; onClose: () => void }) {
  const order = jobCard.production_order;
  const routingSteps = jobCard.routing_steps || [];

  return (
    <div className="max-w-3xl mx-auto text-[var(--color-text-primary)]">
      <div className="no-print mb-4 flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          Close Print View
        </Button>
        <Button type="button" variant="primary" onClick={() => window.print()}>
          Print Job Card
        </Button>
      </div>

      <div className="border-2 border-[var(--color-border-strong)] p-6 rounded-lg">
        <div className="text-center mb-6 border-b-2 border-[var(--color-border-strong)] pb-4">
          <h1 className="text-display-md">YasrahGlass Manufacturing</h1>
          <h2 className="text-heading-md">JOB CARD</h2>
          <p className="text-heading-sm font-mono mt-2">{jobCard.job_card_no}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-6 text-body-sm">
          <div><strong>Order Number:</strong> {order?.order_no}</div>
          <div><strong>Customer:</strong> {order?.customer_name || jobCard.customer_name}</div>
          <div><strong>Project:</strong> {order?.project_name || jobCard.project_name || 'None'}</div>
          <div><strong>Product:</strong> {order?.product_name || jobCard.product_name} ({order?.product_code || jobCard.product_code})</div>
          <div><strong>Glass Specification:</strong> {order?.glass_spec}</div>
          <div><strong>Dimensions:</strong> {order?.width_mm} × {order?.height_mm} mm</div>
          <div><strong>Quantity:</strong> {order?.quantity} Units</div>
          <div><strong>Total Area:</strong> {order?.area_m2?.toFixed(2)} sq m</div>
          <div><strong>Delivery Date:</strong> {order?.delivery_date ? format(new Date(order.delivery_date), 'MMM d, yyyy') : 'None'}</div>
          <div><strong>Drawing / PO Reference:</strong> {order?.drawing_ref || 'None'}</div>
        </div>

        <table className="w-full border-collapse text-body-sm mb-6">
          <thead>
            <tr className="bg-[var(--color-bg-primary)]">
              <th className="border border-[var(--color-border-default)] p-2 text-left">Step</th>
              <th className="border border-[var(--color-border-default)] p-2 text-left">Stage</th>
              <th className="border border-[var(--color-border-default)] p-2 text-left">Work Center</th>
              <th className="border border-[var(--color-border-default)] p-2 text-right">Planned</th>
              <th className="border border-[var(--color-border-default)] p-2 text-right">Completed</th>
              <th className="border border-[var(--color-border-default)] p-2 text-left">Status</th>
              <th className="border border-[var(--color-border-default)] p-2 text-left">Operator</th>
              <th className="border border-[var(--color-border-default)] p-2 text-left">Start</th>
              <th className="border border-[var(--color-border-default)] p-2 text-left">End</th>
            </tr>
          </thead>
          <tbody>
            {routingSteps.map((step) => (
              <tr key={step.id}>
                <td className="border border-[var(--color-border-default)] p-2">{step.sequence}</td>
                <td className="border border-[var(--color-border-default)] p-2 font-medium">{formatStatusLabel(step.stage)}</td>
                <td className="border border-[var(--color-border-default)] p-2">{step.work_center_code}</td>
                <td className="border border-[var(--color-border-default)] p-2 text-right">{step.planned_qty} {step.qty_unit}</td>
                <td className="border border-[var(--color-border-default)] p-2 text-right">{step.completed_qty} {step.qty_unit}</td>
                <td className="border border-[var(--color-border-default)] p-2">{formatStatusLabel(step.status)}</td>
                <td className="border border-[var(--color-border-default)] p-2">{step.operator_name || 'None'}</td>
                <td className="border border-[var(--color-border-default)] p-2">{step.start_at ? format(new Date(step.start_at), 'MMM d, HH:mm') : 'None'}</td>
                <td className="border border-[var(--color-border-default)] p-2">{step.end_at ? format(new Date(step.end_at), 'MMM d, HH:mm') : 'None'}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="text-center border-t-2 border-[var(--color-border-strong)] pt-4">
          <p className="text-body-sm text-[var(--color-text-secondary)] mb-2">Scan QR Code to Start Production</p>
          <div className="inline-flex flex-col items-center p-4 bg-white border border-[var(--color-border-default)] rounded">
            <QRCodeImage
              value={(jobCard as { qr_url?: string }).qr_url || jobCard.qr_token || jobCard.job_card_no}
              size={140}
              alt={`QR Code for ${jobCard.job_card_no}`}
              className="mb-2"
            />
            <p className="font-mono text-caption text-[var(--color-text-secondary)]">QR TOKEN</p>
            <p className="font-mono text-caption text-[var(--color-text-muted)]">{jobCard.qr_token}</p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-3 gap-8 text-body-sm">
          {['Prepared By', 'Approved By', 'Production Manager'].map((roleTitle) => (
            <div key={roleTitle} className="border-t border-[var(--color-border-default)] pt-2 text-center">
              <p className="text-[var(--color-text-secondary)]">{roleTitle}</p>
              <p className="font-medium">_____________________</p>
              <p className="text-[var(--color-text-muted)]">Date: _______________</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
