import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { Clock3, RefreshCw, Play, Square } from 'lucide-react';
import { jobCardsApi, reportsApi, scansApi, workCentersApi } from '../../../shared/api/endpoints';
import { StatusBadge, formatStatusLabel } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import { CardGridSkeleton, TableSkeleton } from '../../../shared/components/Loading';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';

export function WipTrackingPage() {
  const navigate = useNavigate();
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [selectedJobCardId, setSelectedJobCardId] = useState<string>('');
  const [activeStations, setActiveStations] = useState<Record<string, boolean>>({});
  const [pendingStation, setPendingStation] = useState<string | null>(null);

  const {
    data: summary,
    isLoading: summaryLoading,
    error: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ['production-summary'],
    queryFn: () => reportsApi.getProductionSummary(),
  });

  const {
    data: workCenters,
    isLoading: wcLoading,
    refetch: refetchWorkCenters,
  } = useQuery({
    queryKey: ['work-centers'],
    queryFn: () => workCentersApi.list(true),
  });

  const { data: jobCards, refetch: refetchJobCards } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => jobCardsApi.list(),
  });

  const [orderScope, setOrderScope] = useState<'IN_PRODUCTION' | 'ALL'>('ALL');

  const openJobCards = useMemo(
    () => (jobCards || []).filter((jc) => jc.status !== 'LOCKED' && jc.status !== 'CLOSED'),
    [jobCards]
  );

  const effectiveJobCard = useMemo(
    () => openJobCards.find((jc) => jc.id === selectedJobCardId) || openJobCards[0] || null,
    [openJobCards, selectedJobCardId]
  );

  const { data: selectedJobCardDetail, refetch: refetchJobCardDetail } = useQuery({
    queryKey: ['job-card', effectiveJobCard?.id],
    queryFn: () => jobCardsApi.get(effectiveJobCard!.id),
    enabled: !!effectiveJobCard?.id,
  });

  const stationScanMutation = useMutation({
    mutationFn: ({ stationCode, action }: { stationCode: string; action: 'START' | 'CLOSE' }) => {
      if (!effectiveJobCard?.qr_token) {
        throw new Error('Select an active job card first');
      }
      setPendingStation(stationCode);
      return scansApi.submit({
        qr_token: effectiveJobCard.qr_token,
        station_code: stationCode,
        action,
        completed_qty: action === 'CLOSE' ? 1 : undefined,
      });
    },
    onSuccess: (res, { stationCode, action }) => {
      setActiveStations((prev) => ({ ...prev, [stationCode]: action === 'START' }));
      toast.success(
        action === 'START' ? 'Station Started' : 'Station Stopped',
        `${res.job_card_no} · ${stationCode}`
      );
      void queryClient.invalidateQueries({ queryKey: ['production-summary'] });
      void queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['job-card', effectiveJobCard?.id] });
    },
    onError: (err: unknown) => {
      toast.error('Station Action Failed', getApiErrorMessage(err, 'Could not record station scan'));
    },
    onSettled: () => {
      setPendingStation(null);
    },
  });

  const activeOrders = useMemo(
    () =>
      (summary?.orders ?? []).filter((o) =>
        orderScope === 'IN_PRODUCTION'
          ? o.status === 'IN_PRODUCTION'
          : o.status !== 'COMPLETED' && o.status !== 'CANCELLED'
      ),
    [summary, orderScope]
  );

  const totalUnitsInProduction = useMemo(
    () => activeOrders.reduce((acc, o) => acc + (o.quantity || 0), 0),
    [activeOrders]
  );

  const avgProgress = useMemo(() => {
    if (activeOrders.length === 0) return 0;
    const sum = activeOrders.reduce((acc, o) => acc + (o.progress_pct || 0), 0);
    return sum / activeOrders.length;
  }, [activeOrders]);

  const handleRefresh = () => {
    void refetchSummary();
    void refetchWorkCenters();
    void refetchJobCards();
    if (effectiveJobCard?.id) void refetchJobCardDetail();
  };

  if (summaryLoading || wcLoading) {
    return (
      <div className="space-y-5">
        <CardGridSkeleton count={4} />
        <TableSkeleton rows={5} columns={6} />
      </div>
    );
  }

  if (summaryError) {
    return (
      <div className="card text-center py-10 space-y-3" role="alert">
        <p className="text-[var(--color-status-danger-text)]">
          {getApiErrorMessage(summaryError, 'Could not load WIP tracking data')}
        </p>
        <Button type="button" variant="secondary" onClick={handleRefresh}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--color-border-subtle)]">
        <div>
          <h1 className="text-display-md text-[var(--color-text-primary)]">Work In Progress (WIP)</h1>
          <p className="text-caption text-[var(--color-text-muted)] mt-1">
            Live work center status and active production order progress.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status="ACTIVE" size="sm" />
          <Button type="button" variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Orders In Production</p>
          <p className="text-display-sm text-[var(--color-text-primary)] mt-1">
            {summary?.in_production ?? 0}{' '}
            <span className="text-caption font-normal text-[var(--color-text-muted)]">
              / {summary?.total_orders ?? 0} total
            </span>
          </p>
        </div>
        <div className="card p-4">
          <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Units In WIP</p>
          <p className="text-display-sm text-[var(--color-brand-primary-text)] mt-1">
            {totalUnitsInProduction.toLocaleString()}{' '}
            <span className="text-caption font-normal text-[var(--color-text-muted)]">Units</span>
          </p>
        </div>
        <div className="card p-4">
          <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Average Progress</p>
          <p className="text-display-sm text-[var(--color-status-success-text)] mt-1">
            {avgProgress.toFixed(1)}%
          </p>
          <div className="h-1.5 bg-[var(--color-neutral-200)] rounded-full mt-2 overflow-hidden">
            <div
              className="h-full bg-[var(--color-status-success-text)] rounded-full transition-all"
              style={{ width: `${Math.min(100, avgProgress)}%` }}
            />
          </div>
        </div>
        <div className="card p-4">
          <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Overdue Orders</p>
          <p className="text-display-sm text-[var(--color-status-danger-text)] mt-1">
            {summary?.overdue ?? 0}
          </p>
        </div>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="p-4 border-b border-[var(--color-border-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--color-bg-surface)]">
          <h2 className="text-heading-sm text-[var(--color-text-primary)] flex items-center gap-2">
            <Clock3 className="w-4 h-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
            Active Orders in WIP ({activeOrders.length})
          </h2>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant={orderScope === 'ALL' ? 'primary' : 'outline'}
              onClick={() => setOrderScope('ALL')}
            >
              All Active
            </Button>
            <Button
              type="button"
              size="sm"
              variant={orderScope === 'IN_PRODUCTION' ? 'primary' : 'outline'}
              onClick={() => setOrderScope('IN_PRODUCTION')}
            >
              In Production Only
            </Button>
          </div>
        </div>

        {activeOrders.length === 0 ? (
          <div className="py-12 text-center text-body-sm text-[var(--color-text-muted)]">
            No records found
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-body-sm">
                <thead className="bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] font-semibold uppercase text-overline tracking-wider border-b border-[var(--color-border-subtle)]">
                  <tr>
                    <th className="py-3 px-4">Order Number</th>
                    <th className="py-3 px-4">Job Card</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Product</th>
                    <th className="py-3 px-4 text-right">Quantity</th>
                    <th className="py-3 px-4">Progress</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {activeOrders.map((order) => (
                    <tr
                      key={order.id}
                      onClick={() => navigate(`/job-cards/${order.id}`)}
                      className="hover:bg-[var(--color-bg-surface-hover)] cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono font-medium text-[var(--color-text-primary)]">
                        {order.order_no}
                      </td>
                      <td className="py-3 px-4 font-mono text-[var(--color-brand-primary-text)]">
                        {order.job_card_no || 'None'}
                      </td>
                      <td className="py-3 px-4 text-[var(--color-text-primary)]">{order.customer_name}</td>
                      <td className="py-3 px-4 text-[var(--color-text-secondary)]">{order.product_name}</td>
                      <td className="py-3 px-4 text-right font-mono">{order.quantity}</td>
                      <td className="py-3 px-4 w-40">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-[var(--color-neutral-200)] rounded-full overflow-hidden">
                            <div
                              className="h-full bg-[var(--color-brand-primary)] rounded-full"
                              style={{ width: `${Math.min(100, order.progress_pct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-caption text-[var(--color-text-muted)]">
                            {order.progress_pct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={order.status} size="sm" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-[var(--color-border-subtle)]">
              {activeOrders.map((order) => (
                <button
                  type="button"
                  key={order.id}
                  onClick={() => navigate(`/job-cards/${order.id}`)}
                  className="w-full text-left p-4 space-y-2 hover:bg-[var(--color-bg-surface-hover)] focus-ring"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-body-sm text-[var(--color-text-primary)]">
                      {order.job_card_no || order.order_no}
                    </span>
                    <StatusBadge status={order.status} size="sm" />
                  </div>
                  <div className="text-caption text-[var(--color-text-secondary)]">
                    {order.customer_name} · {order.product_name} ({order.quantity} Units)
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-1.5 bg-[var(--color-neutral-200)] rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[var(--color-brand-primary)] rounded-full"
                        style={{ width: `${Math.min(100, order.progress_pct)}%` }}
                      />
                    </div>
                    <span className="text-caption font-mono text-[var(--color-text-muted)]">
                      {order.progress_pct.toFixed(0)}%
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {workCenters && workCenters.length > 0 && (
        <div className="card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <h2 className="text-heading-sm text-[var(--color-text-primary)]">Active Work Centers</h2>
            <div className="flex items-center gap-2">
              <label htmlFor="wip-active-job-card" className="text-caption text-[var(--color-text-muted)]">
                Target Job Card:
              </label>
              <select
                id="wip-active-job-card"
                value={effectiveJobCard?.id || ''}
                onChange={(e) => setSelectedJobCardId(e.target.value)}
                className="input py-1.5 text-caption w-48"
              >
                {openJobCards.length === 0 ? (
                  <option value="">No active job cards</option>
                ) : (
                  openJobCards.map((jc) => (
                    <option key={jc.id} value={jc.id}>
                      {jc.job_card_no}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {workCenters.map((wc) => {
              const matchingStep = selectedJobCardDetail?.routing_steps?.find(
                (s) => s.work_center_code === wc.code || s.stage === wc.stage
              );
              const isStarted = matchingStep
                ? matchingStep.status === 'IN_PROGRESS'
                : Boolean(activeStations[wc.code]);
              const isCompleted = matchingStep?.status === 'COMPLETED';
              const isBusy = pendingStation === wc.code && stationScanMutation.isPending;

              return (
                <div
                  key={wc.id}
                  className="p-3.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-caption font-bold text-[var(--color-brand-primary-text)]">
                      {wc.code}
                    </span>
                    <StatusBadge status={matchingStep ? matchingStep.status : wc.stage} size="sm" />
                  </div>
                  <div className="text-body-sm font-semibold text-[var(--color-text-primary)]">
                    {wc.name} ({formatStatusLabel(wc.stage)})
                  </div>
                  {matchingStep && (
                    <div className="text-caption text-[var(--color-text-muted)]">
                      Planned: <strong>{matchingStep.planned_qty}</strong> · Completed:{' '}
                      <strong>{matchingStep.completed_qty}</strong> {matchingStep.qty_unit}
                    </div>
                  )}
                  <div className="flex items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      variant={isStarted ? 'outline' : 'primary'}
                      leftIcon={<Play className="w-3.5 h-3.5" />}
                      loading={isBusy && !isStarted}
                      disabled={!effectiveJobCard || isBusy || isStarted || isCompleted}
                      onClick={() => stationScanMutation.mutate({ stationCode: wc.code, action: 'START' })}
                    >
                      Start
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={isStarted ? 'danger' : 'secondary'}
                      leftIcon={<Square className="w-3.5 h-3.5" />}
                      loading={isBusy && isStarted}
                      disabled={!effectiveJobCard || isBusy || isCompleted}
                      onClick={() => stationScanMutation.mutate({ stationCode: wc.code, action: 'CLOSE' })}
                    >
                      Stop
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
