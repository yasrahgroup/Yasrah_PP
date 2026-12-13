import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, subDays } from 'date-fns';
import { analyticsApi, reportsApi, jobCardsApi, scansApi, qcApi } from '../../../shared/api/endpoints';
import type { ProductionOrderSummary, ScanEventResponse } from '@yasrah/api-client';
import { Button } from '../../../shared/components/ui/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { TemplatedExportControl } from '../../../shared/templates';
import {
  BarChart3,
  TrendingUp,
  Activity,
  Clock,
  AlertTriangle,
  CheckCircle,
  Calendar,
  RefreshCw,
  Zap,
  Target,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart,
} from 'recharts';

const STAT_ICON_STYLES = {
  info: 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)]',
  success: 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]',
  warning: 'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]',
  danger: 'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)]',
} as const;
const EMPTY_ORDERS: ProductionOrderSummary[] = [];

type ReportTab = 'production' | 'audit' | 'performance' | 'quality' | 'executive';

const TABS = [
  { id: 'production' as ReportTab, label: 'Production Summary', icon: BarChart3 },
  { id: 'audit' as ReportTab, label: 'Audit Trail', icon: Activity },
  { id: 'performance' as ReportTab, label: 'Performance Analytics', icon: TrendingUp },
  { id: 'quality' as ReportTab, label: 'Quality Metrics', icon: CheckCircle },
  { id: 'executive' as ReportTab, label: 'Executive & Finance', icon: Target },
];

const DATE_RANGES = [
  { id: '7d', label: 'Last 7 Days', days: 7 },
  { id: '30d', label: 'Last 30 Days', days: 30 },
  { id: '90d', label: 'Last 90 Days', days: 90 },
  { id: '1y', label: 'Last Year', days: 365 },
];

export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const activeTab = (searchParams.get('tab') as ReportTab) || 'production';
  const dateRange = searchParams.get('range') || '30d';

  const [selectedJobCard, setSelectedJobCard] = useState<string>('');

  const rangeConfig = DATE_RANGES.find((r) => r.id === dateRange) || DATE_RANGES[1];
  const dateFrom = format(subDays(new Date(), rangeConfig.days), 'yyyy-MM-dd');
  const dateTo = format(new Date(), 'yyyy-MM-dd');

  const { data: summary, isLoading: summaryLoading, isError: summaryError, refetch: refetchSummary } = useQuery({
    queryKey: ['production-summary', dateFrom, dateTo],
    queryFn: () => reportsApi.getProductionSummary({ date_from: dateFrom, date_to: dateTo }),
    enabled: activeTab === 'production' || activeTab === 'performance',
  });

  const { data: executiveAnalytics } = useQuery({
    queryKey: ['executive-analytics'],
    queryFn: () => analyticsApi.getExecutiveAnalytics(),
    enabled: activeTab === 'executive',
  });

  const { data: jobCards, isLoading: jobCardsLoading, isError: jobCardsError } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => jobCardsApi.list(),
  });

  const { data: auditEvents, isLoading: auditLoading } = useQuery({
    queryKey: ['audit-events', selectedJobCard],
    queryFn: () =>
      selectedJobCard
        ? jobCardsApi.getAuditEvents(selectedJobCard)
        : scansApi.audit({ limit: 100 }),
    enabled: activeTab === 'audit',
  });

  const qualityInspectionQueries = useQueries({
    queries: (jobCards || []).map((jobCard) => ({
      queryKey: ['qc-inspections', jobCard.id],
      queryFn: () => qcApi.listInspections(jobCard.id),
      enabled: activeTab === 'quality',
    })),
  });
  const { data: reworkItems, isLoading: reworkLoading, isError: reworkError } = useQuery({
    queryKey: ['qc-rework-all'],
    queryFn: () => qcApi.listAllRework(),
    enabled: activeTab === 'quality',
  });
  const qualityInspections = useMemo(
    () =>
      qualityInspectionQueries
        .flatMap((query) => query.data || [])
        .filter((inspection) => {
          const inspectedDate = inspection.inspected_at.slice(0, 10);
          return inspectedDate >= dateFrom && inspectedDate <= dateTo;
        })
        .sort((a, b) => a.inspected_at.localeCompare(b.inspected_at)),
    [qualityInspectionQueries, dateFrom, dateTo]
  );
  const qualityInspectionLoading = activeTab === 'quality' && (
    jobCardsLoading || qualityInspectionQueries.some((query) => query.isLoading)
  );
  const qualityInspectionError = jobCardsError || qualityInspectionQueries.some((query) => query.isError);
  const qualityTotals = useMemo(
    () =>
      qualityInspections.reduce(
        (totals, inspection) => ({
          checked: totals.checked + inspection.checked_qty,
          approved: totals.approved + inspection.approved_qty,
          held: totals.held + inspection.hold_qty,
        }),
        { checked: 0, approved: 0, held: 0 }
      ),
    [qualityInspections]
  );
  const qualityTrend = useMemo(() => {
    const points = new Map<string, { period: string; checked: number; approved: number; held: number }>();
    qualityInspections.forEach((inspection) => {
      const inspectedAt = new Date(inspection.inspected_at);
      if (Number.isNaN(inspectedAt.getTime())) return;
      const period = format(inspectedAt, rangeConfig.days <= 30 ? 'MMM d' : 'MMM yyyy');
      const point = points.get(period) || { period, checked: 0, approved: 0, held: 0 };
      point.checked += inspection.checked_qty;
      point.approved += inspection.approved_qty;
      point.held += inspection.hold_qty;
      points.set(period, point);
    });
    return Array.from(points.values());
  }, [qualityInspections, rangeConfig.days]);
  const reworkReasonData = useMemo(() => {
    const reasons = new Map<string, number>();
    (reworkItems || []).forEach((item) => {
      reasons.set(item.reason, (reasons.get(item.reason) || 0) + item.quantity);
    });
    return Array.from(reasons.entries())
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 8);
  }, [reworkItems]);

  const orders = summary?.orders ?? EMPTY_ORDERS;
  const avgProgress = orders.length
    ? orders.reduce((total, order) => total + order.progress_pct, 0) / orders.length
    : 0;
  const completionRate = orders.length
    ? (orders.filter((order) => order.status === 'COMPLETED').length / orders.length) * 100
    : 0;
  const overdueRate = orders.length
    ? (orders.filter((order) => order.status === 'OVERDUE').length / orders.length) * 100
    : 0;
  const progressDistribution = useMemo(() => {
    const ranges = [
      { name: '0-25%', count: 0, color: '#ef4444' },
      { name: '26-50%', count: 0, color: '#f59e0b' },
      { name: '51-75%', count: 0, color: '#3b82f6' },
      { name: '76-100%', count: 0, color: '#10b981' },
    ];
    orders.forEach((order) => {
      if (order.progress_pct <= 25) ranges[0].count++;
      else if (order.progress_pct <= 50) ranges[1].count++;
      else if (order.progress_pct <= 75) ranges[2].count++;
      else ranges[3].count++;
    });
    return ranges;
  }, [orders]);
  const statusDistribution = useMemo(() => {
    const statusCounts = new Map<string, number>();
    orders.forEach((order) => statusCounts.set(order.status, (statusCounts.get(order.status) || 0) + 1));
    return Array.from(statusCounts.entries()).map(([status, count]) => ({
      name: status.replace(/_/g, ' '),
      value: count,
    }));
  }, [orders]);

  const handleTabChange = (tabId: ReportTab) => {
    setSearchParams({ tab: tabId, range: dateRange });
  };

  const handleRangeChange = (rangeId: string) => {
    setSearchParams({ tab: activeTab, range: rangeId });
  };

  const renderProductionTab = () => {
    const orders = summary?.orders || [];
    const totalOrders = summary?.total_orders || 0;
    const inProduction = summary?.in_production || 0;
    const completed = summary?.completed || 0;
    const overdue = summary?.overdue || 0;

    const completionRate = totalOrders > 0 ? ((completed / totalOrders) * 100).toFixed(1) : '0';
    const overdueRate = totalOrders > 0 ? ((overdue / totalOrders) * 100).toFixed(1) : '0';

    return (
      <div className="space-y-6">
        {summaryLoading ? (
          <TableSkeleton rows={5} columns={5} />
        ) : summaryError ? (
          <p role="alert" className="card py-10 text-center text-[var(--color-status-danger-text)]">
            Could not load production data. Try refreshing.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                label="Total Orders"
                value={totalOrders}
                icon={BarChart3}
                variant="info"
              />
              <StatCard
                label="In Production"
                value={inProduction}
                icon={Clock}
                variant="warning"
              />
              <StatCard
                label="Completed"
                value={completed}
                icon={CheckCircle}
                variant="success"
              />
              <StatCard
                label="Overdue"
                value={overdue}
                icon={AlertTriangle}
                variant="danger"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="card p-4">
                <h3 className="text-heading-sm text-[var(--color-text-primary)] mb-2">Completion Rate</h3>
                <p className="text-display-md font-bold text-[var(--color-brand-primary-text)]">{completionRate}%</p>
                <p className="text-caption text-[var(--color-text-muted)] mt-1">
                  {completed} of {totalOrders} orders completed
                </p>
              </div>
              <div className="card p-4">
                <h3 className="text-heading-sm text-[var(--color-text-primary)] mb-2">Overdue Rate</h3>
                <p className="text-display-md font-bold text-[var(--color-status-danger-text)]">{overdueRate}%</p>
                <p className="text-caption text-[var(--color-text-muted)] mt-1">
                  {overdue} orders past delivery date
                </p>
              </div>
            </div>

            <div className="card">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="text-heading-sm text-[var(--color-text-primary)]">Orders by Status</h2>
                <TemplatedExportControl
                  category="REPORT"
                  formats={['PDF', 'XLSX', 'CSV']}
                  getPayload={() => ({
                    title: 'Production Orders & Throughput Report',
                    subtitle: `Date Range: ${dateRange} · Completion Rate: ${completionRate}%`,
                    filenameBase: `yasrah_production_report_${dateRange}`,
                    issueDate: new Date().toISOString().slice(0, 10),
                    metadata: [
                      { label: 'Total Orders', value: String(totalOrders) },
                      { label: 'In Production', value: String(inProduction) },
                      { label: 'Completed', value: String(completed) },
                      { label: 'Overdue', value: String(overdue) },
                    ],
                    rows: orders.map((o) => ({
                      order_no: o.order_no,
                      customer_name: o.customer_name,
                      product_name: o.product_name,
                      quantity: o.quantity,
                      delivery_date: o.delivery_date,
                      status: o.status,
                    })),
                  })}
                />
              </div>
              {summaryLoading ? (
                <TableSkeleton rows={6} columns={5} />
              ) : (
                <DataTable
                  columns={[
                    {
                      key: 'order_no',
                      header: 'Order Number',
                      render: (row: ProductionOrderSummary) => (
                        <span className="font-mono font-medium">{row.order_no}</span>
                      ),
                      sortable: true,
                    },
                    { key: 'customer_name', header: 'Customer', sortable: true },
                    { key: 'product_name', header: 'Product', sortable: true },
                    { key: 'quantity', header: 'Quantity', align: 'right', sortable: true },
                    {
                      key: 'delivery_date',
                      header: 'Delivery Date',
                      render: (row: ProductionOrderSummary) => format(new Date(row.delivery_date), 'MMM d, yyyy'),
                      sortable: true,
                    },
                    {
                      key: 'status',
                      header: 'Status',
                      render: (row: ProductionOrderSummary) => <StatusBadge status={row.status} size="sm" />,
                      sortable: true,
                    },
                    {
                      key: 'progress_pct',
                      header: 'Progress',
                      align: 'right',
                      render: (row: ProductionOrderSummary) => `${row.progress_pct.toFixed(1)}%`,
                      sortable: true,
                    },
                  ]}
                  data={orders}
                  keyExtractor={(row) => String(row.id)}
                  emptyMessage="No orders found for selected date range"
                  sortable
                  ariaLabel="Production orders"
                />
              )}
            </div>
          </>
        )}
      </div>
    );
  };

  const renderAuditTab = () => {
    return (
      <div className="space-y-6">
        <div className="card space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-heading-sm text-[var(--color-text-primary)]">Filter by Job Card</h2>
            <select
              value={selectedJobCard}
              onChange={(e) => setSelectedJobCard(e.target.value)}
              className="input w-full sm:w-64"
            >
              <option value="">All Job Cards</option>
              {(jobCards || []).map((jc) => (
                <option key={jc.id} value={jc.id}>
                  {jc.job_card_no}
                </option>
              ))}
            </select>
          </div>

          {auditLoading ? (
            <TableSkeleton rows={8} columns={6} />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'scanned_at',
                  header: 'Timestamp',
                  render: (row: ScanEventResponse) => format(new Date(row.scanned_at), 'MMM d, yyyy HH:mm:ss'),
                  sortable: true,
                },
                {
                  key: 'job_card_no',
                  header: 'Job Card',
                  render: (row: ScanEventResponse) => <span className="font-mono font-medium">{row.job_card_no || '—'}</span>,
                  sortable: true,
                },
                {
                  key: 'work_center_code',
                  header: 'Station',
                  render: (row: ScanEventResponse) => row.work_center_code || '—',
                  sortable: true,
                },
                {
                  key: 'action',
                  header: 'Action',
                  render: (row: ScanEventResponse) => (
                    <span
                      className={`px-2 py-1 rounded text-xs font-medium ${row.action === 'START'
                          ? 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)]'
                          : 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]'
                        }`}
                    >
                      {row.action}
                    </span>
                  ),
                  sortable: true,
                },
                {
                  key: 'stage',
                  header: 'Stage',
                  sortable: true,
                },
                {
                  key: 'operator_name',
                  header: 'Operator',
                  sortable: true,
                },
                {
                  key: 'accepted',
                  header: 'Status',
                  render: (row: ScanEventResponse) => (
                    row.accepted ? (
                      <CheckCircle className="w-4 h-4 text-[var(--color-status-success-text)]" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[var(--color-status-danger-text)]" />
                    )
                  ),
                  sortable: true,
                },
              ]}
              data={auditEvents || []}
              keyExtractor={(row) => String(row.id)}
              emptyMessage="No audit events found"
              sortable
              ariaLabel="Audit trail"
            />
          )}
        </div>
      </div>
    );
  };

  const renderPerformanceTab = () => {
    if (summaryLoading) return <TableSkeleton rows={5} columns={5} />;
    if (summaryError) {
      return (
        <p role="alert" className="card py-10 text-center text-[var(--color-status-danger-text)]">
          Could not load performance data. Try refreshing.
        </p>
      );
    }
    return (
      <div className="space-y-6">
        {/* Performance KPIs */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Average Progress"
            value={`${avgProgress.toFixed(1)}%`}
            icon={Activity}
            variant="info"
          />
          <StatCard
            label="Completion Rate"
            value={`${completionRate.toFixed(1)}%`}
            icon={Target}
            variant="success"
          />
          <StatCard
            label="Overdue Rate"
            value={`${overdueRate.toFixed(1)}%`}
            icon={AlertTriangle}
            variant="danger"
          />
          <StatCard
            label="Total Orders"
            value={orders.length}
            icon={BarChart3}
            variant="info"
          />
        </div>

        {/* Charts */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Progress Distribution */}
          <div className="card">
            <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--color-brand-primary)]" />
              Order Progress Distribution
            </h2>
            {orders.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                No orders found for this date range.
              </div>
            ) : <ResponsiveContainer width="100%" height={300}>
              <RechartsPieChart>
                <Pie
                  data={progressDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="count"
                >
                  {progressDistribution.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-bg-surface)',
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '8px',
                  }}
                />
              </RechartsPieChart>
            </ResponsiveContainer>}
          </div>

          {/* Status Distribution */}
          <div className="card">
            <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[var(--color-brand-primary)]" />
              Order Status Breakdown
            </h2>
            {orders.length === 0 ? (
              <div className="h-[300px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                No orders found for this date range.
              </div>
            ) : <ResponsiveContainer width="100%" height={300}>
              <BarChart data={statusDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                <XAxis dataKey="name" stroke="var(--color-text-secondary)" fontSize={12} angle={-45} textAnchor="end" height={60} />
                <YAxis stroke="var(--color-text-secondary)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-bg-surface)',
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '8px',
                  }}
                />
                <Bar dataKey="value" name="Orders" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>}
          </div>
        </div>

        {/* Performance Insights */}
        <div className="card">
          <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
            <Zap className="w-4 h-4 text-[var(--color-brand-primary)]" />
            Performance Insights
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-lg bg-[var(--color-bg-primary)] space-y-2">
              <p className="text-caption text-[var(--color-text-muted)] uppercase font-semibold">Throughput</p>
              <p className="text-display-md font-bold text-[var(--color-text-primary)]">
                {orders.filter(o => o.status === 'COMPLETED').length} orders completed
              </p>
              <p className="text-sm text-[var(--color-text-muted)]">in selected period</p>
            </div>
            <div className="p-4 rounded-lg bg-[var(--color-bg-primary)] space-y-2">
              <p className="text-caption text-[var(--color-text-muted)] uppercase font-semibold">Efficiency</p>
              <p className="text-display-md font-bold text-[var(--color-brand-primary-text)]">
                {avgProgress.toFixed(1)}%
              </p>
              <p className="text-sm text-[var(--color-text-muted)]">average order progress</p>
            </div>
            <div className="p-4 rounded-lg bg-[var(--color-bg-primary)] space-y-2">
              <p className="text-caption text-[var(--color-text-muted)] uppercase font-semibold">On-Time Delivery</p>
              <p className="text-display-md font-bold text-[var(--color-status-success-text)]">
                {((orders.length - orders.filter(o => o.status === 'OVERDUE').length) / Math.max(orders.length, 1) * 100).toFixed(1)}%
              </p>
              <p className="text-sm text-[var(--color-text-muted)]">orders not overdue</p>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderQualityTab = () => {
    const approvalRate = qualityTotals.checked
      ? (qualityTotals.approved / qualityTotals.checked) * 100
      : 0;
    const holdRate = qualityTotals.checked
      ? (qualityTotals.held / qualityTotals.checked) * 100
      : 0;
    const qualityMetrics = [
      { name: 'Units Inspected', value: qualityTotals.checked, icon: Activity, variant: 'info' as const, suffix: '', bar: 'bg-[var(--color-status-info-bg)]' },
      { name: 'Approved Rate', value: approvalRate, icon: CheckCircle, variant: 'success' as const, suffix: '%', bar: 'bg-[var(--color-status-success-bg)]' },
      { name: 'Hold Rate', value: holdRate, icon: AlertTriangle, variant: 'warning' as const, suffix: '%', bar: 'bg-[var(--color-status-warning-bg)]' },
      { name: 'Rework Quantity', value: (reworkItems || []).reduce((total, item) => total + item.quantity, 0), icon: RefreshCw, variant: 'danger' as const, suffix: '', bar: 'bg-[var(--color-status-danger-bg)]' },
    ];

    return (
      <div className="space-y-6">
        {qualityInspectionLoading || reworkLoading ? (
          <TableSkeleton rows={5} columns={4} />
        ) : qualityInspectionError || reworkError ? (
          <p role="alert" className="card py-10 text-center text-[var(--color-status-danger-text)]">
            Could not load quality data. Try refreshing.
          </p>
        ) : (
          <>
            {/* Quality KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {qualityMetrics.map((metric) => (
                <div key={metric.name} className="card p-4">
                  <div className="flex items-center gap-3 mb-2">
                    <div className={`p-2 rounded-lg ${STAT_ICON_STYLES[metric.variant]}`}>
                      <metric.icon className="w-5 h-5" />
                    </div>
                    <p className="text-caption text-[var(--color-text-muted)] uppercase font-semibold">{metric.name}</p>
                  </div>
                  <p className="text-display-sm font-bold text-[var(--color-text-primary)]">
                    {metric.suffix === '%' ? `${metric.value.toFixed(1)}%` : metric.value.toLocaleString()}
                  </p>
                  <p className="text-xs text-[var(--color-text-muted)]">
                    {metric.name === 'Rework Quantity' ? 'All recorded rework items' : `Selected period: ${rangeConfig.label}`}
                  </p>
                  {metric.suffix === '%' && (
                    <div className="mt-2 h-1.5 bg-[var(--color-bg-primary)] rounded-full overflow-hidden">
                      <div className={`h-full rounded-full ${metric.bar}`} style={{ width: `${Math.min(metric.value, 100)}%` }} />
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Defect Trend */}
              <div className="card">
                <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[var(--color-brand-primary)]" />
                  QC Inspection Trend ({rangeConfig.label})
                </h2>
                {qualityTrend.length === 0 ? (
                  <div className="h-[300px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                    No QC inspections found for this date range.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={qualityTrend}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                      <XAxis dataKey="period" stroke="var(--color-text-secondary)" fontSize={12} />
                      <YAxis stroke="var(--color-text-secondary)" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--color-bg-surface)',
                          border: '1px solid var(--color-border-subtle)',
                          borderRadius: '8px',
                        }}
                      />
                      <Legend />
                      <Area
                        type="monotone"
                        dataKey="approved"
                        name="Approved Units"
                        stroke="#10b981"
                        fillOpacity={1}
                        fill="#10b981"
                      />
                      <Area
                        type="monotone"
                        dataKey="held"
                        name="Held Units"
                        stroke="#f59e0b"
                        fillOpacity={1}
                        fill="#f59e0b"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </div>

              {/* Defect Categories */}
              <div className="card">
                <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[var(--color-brand-primary)]" />
                  Rework Reasons (All Recorded)
                </h2>
                {reworkReasonData.length === 0 ? (
                  <div className="h-[300px] flex items-center justify-center text-sm text-[var(--color-text-muted)]">
                    No rework items have been recorded.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height={300}>
                    <RechartsPieChart>
                      <Pie
                        data={reworkReasonData}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}
                        outerRadius={80}
                        fill="#8884d8"
                        dataKey="quantity"
                      >
                        {reworkReasonData.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={['#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#10b981', '#06b6d4'][index % 6]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--color-bg-surface)',
                          border: '1px solid var(--color-border-subtle)',
                          borderRadius: '8px',
                        }}
                      />
                    </RechartsPieChart>
                  </ResponsiveContainer>
                )}
              </div>
            </div>

            {/* Quality Insights */}
            <p className="text-xs text-[var(--color-text-muted)]">
              Inspection metrics use QC records from the selected date range. Rework reasons and quantity are lifetime totals because the API does not expose a rework timestamp.
            </p>
          </>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <nav className="breadcrumb flex items-center gap-1.5 text-caption text-[var(--color-text-muted)] mb-2">
            <span>Insights & Administration</span>
            <span aria-hidden="true">/</span>
            <span className="text-[var(--color-text-secondary)] font-medium">Reports & Analytics</span>
          </nav>
          <h1 className="text-display-md text-[var(--color-text-primary)]">Reports & Analytics</h1>
          <p className="mt-1 text-body-md text-[var(--color-text-secondary)]">
            Production insights, audit trails, and performance metrics.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={() => {
              if (activeTab === 'quality') {
                void queryClient.invalidateQueries({ queryKey: ['qc-inspections'] });
                void queryClient.invalidateQueries({ queryKey: ['qc-rework-all'] });
              } else if (activeTab === 'audit') {
                void queryClient.invalidateQueries({ queryKey: ['audit-events'] });
              } else {
                void refetchSummary();
              }
            }}
          >
            Refresh
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--color-border-subtle)] pb-4">
        <div className="flex flex-wrap gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors focus-ring ${activeTab === tab.id
                    ? 'bg-[var(--color-brand-primary)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)]'
                  }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[var(--color-text-muted)]" />
          <select
            value={dateRange}
            onChange={(e) => handleRangeChange(e.target.value)}
            className="input text-sm py-1.5 px-3 w-auto"
          >
            {DATE_RANGES.map((range) => (
              <option key={range.id} value={range.id}>
                {range.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {activeTab === 'production' && renderProductionTab()}
      {activeTab === 'audit' && renderAuditTab()}
      {activeTab === 'performance' && renderPerformanceTab()}
      {activeTab === 'quality' && renderQualityTab()}
      {activeTab === 'executive' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              label="Total Invoiced (AED)"
              value={Number(executiveAnalytics?.finance?.total_invoiced || 0).toFixed(2)}
              icon={TrendingUp}
              variant="info"
            />
            <StatCard
              label="Net VAT Payable (5%)"
              value={Number(executiveAnalytics?.finance?.net_vat_payable || 0).toFixed(2)}
              icon={Target}
              variant="warning"
            />
            <StatCard
              label="Active Projects"
              value={executiveAnalytics?.projects?.active_projects || 0}
              icon={CheckCircle}
              variant="success"
            />
            <StatCard
              label="Open Site Snags"
              value={executiveAnalytics?.projects?.open_snags || 0}
              icon={AlertTriangle}
              variant="danger"
            />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="card space-y-2">
              <h3 className="font-semibold text-[var(--color-text-primary)]">Sales & Pipeline</h3>
              <p className="text-sm text-[var(--color-text-secondary)]">Quotations: {executiveAnalytics?.sales?.quotation_count || 0}</p>
              <p className="text-sm text-[var(--color-text-secondary)]">Sales Orders: {executiveAnalytics?.sales?.sales_order_count || 0}</p>
              <p className="text-sm font-medium">Order Value: AED {Number(executiveAnalytics?.sales?.sales_order_value || 0).toFixed(2)}</p>
            </div>
            <div className="card space-y-2">
              <h3 className="font-semibold text-[var(--color-text-primary)]">Dispatch & Logistics</h3>
              <p className="text-sm text-[var(--color-text-secondary)]">Total Dispatches: {executiveAnalytics?.dispatch?.total_dispatches || 0}</p>
              <p className="text-sm text-[var(--color-text-secondary)]">In Transit: {executiveAnalytics?.dispatch?.in_transit || 0}</p>
              <p className="text-sm text-[var(--color-text-secondary)]">Delivered: {executiveAnalytics?.dispatch?.delivered || 0}</p>
            </div>
            <div className="card space-y-2">
              <h3 className="font-semibold text-[var(--color-text-primary)]">Inventory & Installation</h3>
              <p className="text-sm text-[var(--color-text-secondary)]">Low Stock Materials: {executiveAnalytics?.inventory?.low_stock_count || 0}</p>
              <p className="text-sm text-[var(--color-text-secondary)]">
                Tasks Completed: {executiveAnalytics?.projects?.completed_tasks || 0} / {executiveAnalytics?.projects?.total_tasks || 0}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  variant,
}: {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ className?: string }>;
  variant: 'info' | 'success' | 'warning' | 'danger';
}) {
  const variantStyles = {
    info: 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)]',
    success: 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]',
    warning: 'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]',
    danger: 'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)]',
  };

  return (
    <div className="card flex items-center gap-4">
      <div className={`p-3 rounded-xl ${variantStyles[variant]}`}>
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <div>
        <p className="text-display-sm font-bold text-[var(--color-text-primary)]">{value}</p>
        <p className="text-body-sm text-[var(--color-text-secondary)]">{label}</p>
      </div>
    </div>
  );
}
