import { useEffect, useRef, useState, type FormEvent, useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import type {
  CustomerResponse,
  ProductionOrderCreate,
  ProductionOrderResponse,
  ProductResponse,
  ProjectResponse,
} from '@yasrah/api-client';
import { ordersApi, customersApi, projectsApi, productsApi } from '../../../shared/api/endpoints';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useAppToast } from '../../../App';
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap';
import { ConfirmModal } from '../../../shared/components/ConfirmDialog';
import {
  Plus,
  Search,
  ChevronLeft,
  ChevronRight,
  XCircle,
  ChevronDown,
  ChevronUp,
  FileText,
  Package,
  Settings,
  Eye,
  AlertCircle,
  CheckCircle2,
  Loader2,
  X,
} from 'lucide-react';

const orderFormSchema = z.object({
  customer_id: z.string().min(1, 'Customer is required'),
  project_id: z.string().optional(),
  product_id: z.string().min(1, 'Product is required'),
  glass_spec: z.string().min(1, 'Glass specification is required'),
  width_mm: z.coerce.number().positive('Width must be positive'),
  height_mm: z.coerce.number().positive('Height must be positive'),
  quantity: z.coerce.number().int().positive('Quantity must be positive'),
  delivery_date: z.string().min(1, 'Delivery date is required'),
  drawing_ref: z.string().optional(),
  instructions: z.string().optional(),
  lites_per_unit: z.coerce.number().int().min(1).default(2),
});

const STATUS_OPTIONS = [
  { value: '', label: 'All Orders', countKey: 'total' },
  { value: 'DRAFT', label: 'Draft', countKey: 'draft' },
  { value: 'READY_FOR_JOB_CARD', label: 'Ready for Job Card', countKey: 'awaiting' },
  { value: 'IN_PRODUCTION', label: 'In Production', countKey: 'inProduction' },
  { value: 'COMPLETED', label: 'Completed', countKey: 'completed' },
  { value: 'CANCELLED', label: 'Cancelled', countKey: 'cancelled' },
] as const;

const KPI_CARDS = [
  { key: 'total', label: 'Total Orders', icon: Package, description: 'All production orders in the system' },
  { key: 'awaiting', label: 'Awaiting Production', icon: FileText, description: 'Orders ready for job card generation' },
  { key: 'inProduction', label: 'In Production', icon: Settings, description: 'Orders currently being manufactured' },
  { key: 'completed', label: 'Completed', icon: CheckCircle2, description: 'Orders finished and delivered' },
] as const;

function computeKPICounts(orders: ProductionOrderResponse[]) {
  return {
    total: orders.length,
    draft: orders.filter(o => o.status === 'DRAFT').length,
    awaiting: orders.filter(o => o.status === 'READY_FOR_JOB_CARD').length,
    inProduction: orders.filter(o => o.status === 'IN_PRODUCTION').length,
    completed: orders.filter(o => o.status === 'COMPLETED').length,
    cancelled: orders.filter(o => o.status === 'CANCELLED').length,
  };
}

export function OrdersPage() {
  const navigate = useNavigate();
  const toast = useAppToast();
  const [searchParams] = useSearchParams();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState(searchParams.get('status') || '');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [sortKey] = useState<string>('order_no');
  const [sortDirection] = useState<'asc' | 'desc'>('desc');

  const { data: ordersResponse, isLoading, error, refetch } = useQuery({
    queryKey: ['orders', page, pageSize, search, statusFilter],
    queryFn: () =>
      ordersApi.list({
        page,
        page_size: pageSize,
        search: search || undefined,
        status: statusFilter || undefined,
      }),
  });

  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: () => customersApi.list() });
  const { data: projects } = useQuery({ queryKey: ['projects'], queryFn: () => projectsApi.list() });
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: () => productsApi.list() });

  const allOrdersForKPI = useQuery({
    queryKey: ['orders-kpi'],
    queryFn: () => ordersApi.list({ page: 1, page_size: 1000 }),
    select: (data) => data.items,
  });

  const kpiCounts = useMemo(() => computeKPICounts(allOrdersForKPI.data || []), [allOrdersForKPI.data]);
  const hasActiveFilters = Boolean(statusFilter || search);

  const handleCreateOrder = async (orderData: ProductionOrderCreate) => {
    try {
      await ordersApi.create(orderData);
      setShowCreateModal(false);
      toast.success('Order created');
      await refetch();
      await allOrdersForKPI.refetch();
    } catch (err: unknown) {
      toast.error('Could not create order', getApiErrorMessage(err, 'Could not create order'));
    }
  };

  const handleGenerateJobCard = useCallback(async (orderId: string) => {
    try {
      await ordersApi.generateJobCard(orderId);
      await refetch();
      await allOrdersForKPI.refetch();
      toast.success('Job card generated');
    } catch (err: unknown) {
      toast.error('Could not generate job card', getApiErrorMessage(err, 'Could not generate job card'));
    }
  }, [refetch, allOrdersForKPI, toast]);

  const handleStatusFilterChange = useCallback((value: string) => {
    setStatusFilter(value);
    setPage(1);
  }, []);

  const handleSearchChange = useCallback((value: string) => {
    setSearch(value);
    setPage(1);
  }, []);

  const handleClearFilters = useCallback(() => {
    setStatusFilter('');
    setSearch('');
    setPage(1);
  }, []);

  const currentData = ordersResponse?.items || [];

  const columns = useMemo<ReturnType<typeof DataTable>['props']['columns']>(() => [
    {
      key: 'order_no',
      header: 'Order Number',
      render: (row: ProductionOrderResponse) => (
        <span className="font-mono font-medium text-[var(--color-text-primary)] hover:text-[var(--color-brand-primary)] transition-colors cursor-pointer" onClick={() => navigate(`/job-cards/${row.id}`)}>
          {row.order_no}
        </span>
      ),
      sortable: true,
      align: 'left',
      width: '180px',
    },
    { key: 'customer_name', header: 'Customer', sortable: true, align: 'left' },
    { key: 'project_name', header: 'Project', sortable: true, align: 'left' },
    { key: 'product_name', header: 'Product', sortable: true, align: 'left' },
    { key: 'quantity', header: 'Qty', className: 'text-right font-mono tabular-nums', sortable: true, align: 'right', width: '80px' },
    {
      key: 'area_m2',
      header: 'Area (m²)',
      className: 'text-right font-mono tabular-nums',
      sortable: true,
      align: 'right',
      width: '100px',
      render: (row: ProductionOrderResponse) => {
        const val = Number(row.area_m2);
        return Number.isNaN(val) ? '—' : val.toFixed(2);
      },
    },
    {
      key: 'delivery_date',
      header: 'Delivery Date',
      sortable: true,
      align: 'left',
      width: '140px',
      render: (row: ProductionOrderResponse) => new Date(row.delivery_date).toLocaleDateString(),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      align: 'center',
      width: '180px',
      render: (row: ProductionOrderResponse) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      key: 'actions',
      header: '',
      sortable: false,
      align: 'right',
      width: '220px',
      render: (row: ProductionOrderResponse) => (
        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<Eye className="w-3.5 h-3.5" />}
            onClick={() => navigate(`/job-cards/${row.id}`)}
            aria-label={`View order ${row.order_no}`}
          >
            View
          </Button>
          {(row.status === 'READY_FOR_JOB_CARD' || row.status === 'DRAFT') && (
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<FileText className="w-3.5 h-3.5" />}
              onClick={() => void handleGenerateJobCard(row.id)}
              aria-label={`Generate job card for order ${row.order_no}`}
            >
              Job Card
            </Button>
          )}
        </div>
      ),
    },
  ], [navigate, handleGenerateJobCard]);

  if (isLoading && !ordersResponse) {
    return (
      <div className="space-y-6" role="status" aria-live="polite">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-display-md text-[var(--color-text-primary)]">Production Orders</h1>
            <p className="mt-1 text-body-md text-[var(--color-text-secondary)]">Manage production jobs, monitor progress, and keep every order moving forward.</p>
          </div>
        </div>
        <TableSkeleton rows={8} columns={9} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Production Orders"
          subtitle="Manage production jobs, monitor progress, and keep every order moving forward."
          onCreateClick={() => setShowCreateModal(true)}
        />
        <ErrorState
          message={getApiErrorMessage(error, 'Could not load orders')}
          onRetry={() => void refetch()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Production Orders"
        subtitle="Manage production jobs, monitor progress, and keep every order moving forward."
        onCreateClick={() => setShowCreateModal(true)}
      />

      <KPICards
        counts={kpiCounts}
        activeFilter={statusFilter}
        onFilterChange={handleStatusFilterChange}
      />

      <OrdersWorkspace
        search={search}
        onSearchChange={handleSearchChange}
        statusFilter={statusFilter}
        onStatusFilterChange={handleStatusFilterChange}
        onClearFilters={handleClearFilters}
        hasActiveFilters={hasActiveFilters}
        columns={columns}
        data={currentData}
        total={ordersResponse?.total || 0}
        page={ordersResponse?.page || 1}
        totalPages={ordersResponse?.total_pages || 1}
        pageSize={pageSize}
        onPageSizeChange={setPageSize}
        onPageChange={setPage}
        sortKey={sortKey}
        sortDirection={sortDirection}
        emptyMessage="Your production workspace starts here."
        emptyDescription="Create your first production order to start organizing jobs, tracking progress, and managing delivery."
        filteredEmptyMessage="No matching orders."
        filteredEmptyDescription="Try adjusting your search or clearing the selected filters."
        onCreateFirstOrder={() => setShowCreateModal(true)}
      />

      {showCreateModal && (
        <OrderCreateModal
          isOpen={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onSubmit={handleCreateOrder}
          customers={customers || []}
          projects={projects || []}
          products={products || []}
        />
      )}
    </div>
  );
}

function PageHeader({
  title,
  subtitle,
  onCreateClick,
}: {
  title: string;
  subtitle: string;
  onCreateClick: () => void;
}) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-[var(--color-border-subtle)]">
      <div>
        <nav className="breadcrumb flex items-center gap-1.5 text-caption text-[var(--color-text-muted)] mb-2" aria-label="Breadcrumb">
          <span>Production</span>
          <span aria-hidden="true">/</span>
          <span className="text-[var(--color-text-secondary)] font-medium">Orders</span>
        </nav>
        <h1 className="text-display-md text-[var(--color-text-primary)]">{title}</h1>
        <p className="mt-1 text-body-md text-[var(--color-text-secondary)]">{subtitle}</p>
      </div>
      <div className="w-full sm:w-auto">
        <Button
          type="button"
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={onCreateClick}
          aria-label="Create new production order"
          fullWidth={true}
          className="sm:w-auto"
        >
          Create Production Order
        </Button>
      </div>
    </header>
  );
}

interface KPICardsProps {
  counts: ReturnType<typeof computeKPICounts>;
  activeFilter: string;
  onFilterChange: (value: string) => void;
}

function KPICards({ counts, activeFilter, onFilterChange }: KPICardsProps) {
  const cards = KPI_CARDS.map((card) => ({
    ...card,
    value: counts[card.key as keyof typeof counts] ?? 0,
    isActive: activeFilter === card.key || (card.key === 'total' && !activeFilter),
  }));

  return (
    <section aria-labelledby="kpi-heading" className="space-y-3">
      <h2 id="kpi-heading" className="sr-only">Production Order Metrics</h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" role="list">
        {cards.map(({ key, ...cardProps }) => (
          <KPICard
            key={key}
            {...cardProps}
            onClick={() => onFilterChange(key === 'total' ? '' : key)}
          />
        ))}
      </div>
    </section>
  );
}

interface KPICardProps {
  key: string;
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
  isActive: boolean;
  onClick: () => void;
}

function KPICard({ label, value, icon: Icon, description, isActive, onClick }: KPICardProps) {
  return (
    <article
      role="listitem"
      className={`card-sm group relative overflow-hidden transition-all duration-200 ${isActive
          ? 'ring-2 ring-[var(--color-brand-primary)] bg-[var(--color-brand-primary-light)] dark:bg-[var(--color-status-info-bg)]'
          : 'hover:shadow-md hover:border-[var(--color-brand-primary)]/30'
        }`}
      onClick={onClick}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}
      tabIndex={0}
      aria-pressed={isActive}
      aria-label={`${label}: ${value.toLocaleString()}`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-caption text-[var(--color-text-secondary)] font-medium">{label}</p>
          <p className="mt-1 text-display-sm font-semibold text-[var(--color-text-primary)] tabular-nums">
            {value.toLocaleString()}
          </p>
          <p className="mt-1.5 text-caption text-[var(--color-text-muted)]">{description}</p>
        </div>
        <div
          className={`flex-shrink-0 p-2 rounded-lg transition-colors ${isActive
              ? 'bg-[var(--color-brand-primary)] text-white'
              : 'bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] group-hover:bg-[var(--color-brand-primary)] group-hover:text-white'
            }`}
          aria-hidden="true"
        >
          <Icon className="w-5 h-5" />
        </div>
      </div>
      {isActive && (
        <div className="absolute inset-0 bg-[var(--color-brand-primary)]/5 pointer-events-none" aria-hidden="true" />
      )}
    </article>
  );
}

interface OrdersWorkspaceProps {
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: string;
  onStatusFilterChange: (value: string) => void;
  onClearFilters: () => void;
  hasActiveFilters: boolean;
  columns: ReturnType<typeof DataTable>['props']['columns'];
  data: ProductionOrderResponse[];
  total: number;
  page: number;
  totalPages: number;
  pageSize: number;
  onPageSizeChange: (value: number) => void;
  onPageChange: (page: number) => void;
  sortKey: string;
  sortDirection: 'asc' | 'desc';
  emptyMessage: string;
  emptyDescription: string;
  filteredEmptyMessage: string;
  filteredEmptyDescription: string;
  onCreateFirstOrder: () => void;
}

function OrdersWorkspace({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  onClearFilters,
  hasActiveFilters,
  columns,
  data,
  total,
  page,
  totalPages,
  pageSize,
  onPageSizeChange,
  onPageChange,
  sortKey,
  sortDirection,
  emptyMessage,
  emptyDescription,
  filteredEmptyMessage,
  filteredEmptyDescription,
  onCreateFirstOrder,
}: OrdersWorkspaceProps) {
  const isEmpty = data.length === 0;
  const isFiltered = hasActiveFilters;

  return (
    <section className="card" aria-labelledby="orders-table-heading">
      <h2 id="orders-table-heading" className="sr-only">Production Orders</h2>

      <div className="space-y-4 mb-4">
        <StatusFilterPills
          statusFilter={statusFilter}
          onChange={onStatusFilterChange}
        />

        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1">
            <label htmlFor="order-search" className="sr-only">Search orders</label>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] w-5 h-5" aria-hidden="true" />
            <input
              id="order-search"
              type="search"
              placeholder="Search by order number, customer, or project..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              className="input pl-10 pr-10"
            />
            {search && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] rounded-lg transition-colors focus-ring"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </div>

      {isEmpty ? (
        EmptyState(
          isFiltered
            ? { message: filteredEmptyMessage, description: filteredEmptyDescription, actionLabel: 'Clear Filters', onAction: onClearFilters }
            : { message: emptyMessage, description: emptyDescription, actionLabel: 'Create Production Order', onAction: onCreateFirstOrder }
        )
      ) : (
        <>
          <DataTable
            columns={columns}
            data={data}
            keyExtractor={(row) => row.id}
            emptyMessage=""
            sortable={true}
            defaultSortKey={sortKey}
            defaultSortDirection={sortDirection}
            density="compact"
            stickyHeader={true}
            ariaLabel="Production orders list"
          />

          {(total || 0) > 0 && (
            <TablePagination
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={pageSize}
              onPageSizeChange={onPageSizeChange}
              onPageChange={onPageChange}
            />
          )}
        </>
      )}
    </section>
  );
}

function StatusFilterPills({
  statusFilter,
  onChange,
}: {
  statusFilter: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by status">
      {STATUS_OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-150 focus-ring ${statusFilter === option.value
              ? 'bg-[var(--color-brand-primary)] text-white shadow-sm'
              : 'bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-brand-primary)]/10 hover:text-[var(--color-brand-primary)]'
            }`}
          aria-pressed={statusFilter === option.value}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  message: string;
  description: string;
  actionLabel: string;
  onAction: () => void;
  icon?: React.ReactNode;
}

function EmptyState({ message, description, actionLabel, onAction, icon = <Package className="w-12 h-12" /> }: EmptyStateProps) {
  return (
    <div className="text-center py-16 space-y-4" role="status" aria-live="polite">
      <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-[var(--color-bg-primary)] text-[var(--color-text-muted)] mx-auto" aria-hidden="true">
        {icon}
      </div>
      <div className="space-y-2">
        <h3 className="text-heading-lg text-[var(--color-text-primary)]">{message}</h3>
        <p className="text-body-md text-[var(--color-text-secondary)] max-w-sm mx-auto">{description}</p>
      </div>
      <Button
        type="button"
        variant="primary"
        leftIcon={<Plus className="w-4 h-4" />}
        onClick={onAction}
      >
        {actionLabel}
      </Button>
    </div>
  );
}

function ErrorState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="card text-center py-10 space-y-3" role="alert">
      <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)] mx-auto" aria-hidden="true">
        <AlertCircle className="w-6 h-6" />
      </div>
      <div className="space-y-2">
        <h3 className="text-heading-lg text-[var(--color-text-primary)]">Unable to load orders</h3>
        <p className="text-body-md text-[var(--color-text-secondary)]">{message}</p>
      </div>
      <Button type="button" variant="primary" leftIcon={<Loader2 className="w-4 h-4" />} onClick={onRetry}>
        Retry
      </Button>
    </div>
  );
}

interface TablePaginationProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPageSizeChange: (value: number) => void;
  onPageChange: (page: number) => void;
}

function TablePagination({ page, totalPages, total, pageSize, onPageSizeChange, onPageChange }: TablePaginationProps) {
  return (
    <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-[var(--color-text-muted)]" aria-live="polite">
          Page {page} of {totalPages} ({total.toLocaleString()} total)
        </p>
        <label className="flex items-center gap-1.5 text-xs text-[var(--color-text-muted)]">
          <span>Rows per page:</span>
          <select
            value={pageSize}
            onChange={(e) => {
              onPageSizeChange(Number(e.target.value));
              onPageChange(1);
            }}
            className="input py-1 px-2 text-xs w-auto"
            aria-label="Orders per page"
          >
            {[10, 20, 50, 100].map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
      </div>
      {totalPages > 1 && (
        <div className="flex gap-2">
          <button
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page === 1}
            className="btn-secondary p-2 focus-ring"
            aria-label="Previous page"
            aria-disabled={page === 1}
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            <span className="sr-only">Previous page</span>
          </button>
          <button
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            disabled={page === totalPages}
            className="btn-secondary p-2 focus-ring"
            aria-label="Next page"
            aria-disabled={page === totalPages}
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
            <span className="sr-only">Next page</span>
          </button>
        </div>
      )}
    </div>
  );
}

function OrderCreateModal({
  isOpen,
  onClose,
  onSubmit,
  customers,
  projects,
  products,
}: {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: ProductionOrderCreate) => Promise<void>;
  customers: CustomerResponse[];
  projects: ProjectResponse[];
  products: ProductResponse[];
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const requestClose = () => {
    if (isLoading) return;
    if (isDirty) {
      setShowDiscardConfirm(true);
    } else {
      onClose();
    }
  };
  const modalRef = useFocusTrap(isOpen, requestClose);

  const handleSubmit = async (data: ProductionOrderCreate) => {
    setIsLoading(true);
    try {
      await onSubmit(data);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--color-bg-modal-backdrop)] p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-order-title"
    >
      <div
        ref={modalRef}
        className="bg-[var(--color-bg-surface)] rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto animate-in"
        tabIndex={-1}
      >
        <div className="p-6 border-b border-[var(--color-border-subtle)] flex items-center justify-between sticky top-0 bg-[var(--color-bg-surface)] z-10">
          <div>
            <h3 id="create-order-title" className="text-lg font-semibold text-[var(--color-text-primary)]">
              Create Production Order
            </h3>
            <p className="mt-0.5 text-sm text-[var(--color-text-secondary)]">
              Enter the details for the new production order. Required fields are marked with an asterisk.
            </p>
          </div>
          <button
            onClick={requestClose}
            className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] rounded-lg transition-colors focus-ring"
            disabled={isLoading}
            aria-label="Close modal"
          >
            <XCircle className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
        <OrderForm
          onSubmit={handleSubmit}
          onClose={requestClose}
          onDirtyChange={setIsDirty}
          customers={customers}
          projects={projects}
          products={products}
          isLoading={isLoading}
        />
      </div>
      <ConfirmModal
        isOpen={showDiscardConfirm}
        onClose={() => setShowDiscardConfirm(false)}
        onConfirm={() => {
          setShowDiscardConfirm(false);
          onClose();
        }}
        title="Discard order?"
        message="You have unsaved changes. Discard and close?"
        confirmText="Discard"
        cancelText="Keep Editing"
        variant="danger"
      />
    </div>
  );
}

interface OrderFormState {
  customer_id: string;
  project_id: string;
  product_id: string;
  glass_spec: string;
  width_mm: string;
  height_mm: string;
  quantity: string;
  delivery_date: string;
  drawing_ref: string;
  instructions: string;
  lites_per_unit: number;
}

const INITIAL_FORM_STATE: OrderFormState = {
  customer_id: '',
  project_id: '',
  product_id: '',
  glass_spec: '',
  width_mm: '',
  height_mm: '',
  quantity: '',
  delivery_date: '',
  drawing_ref: '',
  instructions: '',
  lites_per_unit: 2,
};

function OrderForm({
  onSubmit,
  onClose,
  onDirtyChange,
  customers,
  projects,
  products,
  isLoading,
}: {
  onSubmit: (data: ProductionOrderCreate) => Promise<void>;
  onClose: () => void;
  onDirtyChange: (dirty: boolean) => void;
  customers: CustomerResponse[];
  projects: ProjectResponse[];
  products: ProductResponse[];
  isLoading: boolean;
}) {
  const initialFormData = useRef<OrderFormState>(INITIAL_FORM_STATE);
  const [formData, setFormData] = useState<OrderFormState>(INITIAL_FORM_STATE);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [showAdvanced, setShowAdvanced] = useState(false);

  const validateField = (field: keyof OrderFormState, value: unknown) => {
    const partial = { ...formData, [field]: value };
    const result = orderFormSchema.safeParse(partial);
    if (result.success) {
      setErrors((prev) => ({ ...prev, [field]: '' }));
      return;
    }
    const issue = result.error.issues.find((i) => String(i.path[0]) === field);
    setErrors((prev) => ({ ...prev, [field]: issue ? issue.message : '' }));
  };

  useEffect(() => {
    const dirty = JSON.stringify(formData) !== JSON.stringify(initialFormData.current);
    onDirtyChange(dirty);
  }, [formData, onDirtyChange]);

  useEffect(() => {
    const dirty = JSON.stringify(formData) !== JSON.stringify(initialFormData.current);
    if (!dirty) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [formData]);

  const validate = () => {
    const result = orderFormSchema.safeParse(formData);
    if (result.success) {
      setErrors({});
      return true;
    }
    const newErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const key = String(issue.path[0] ?? '');
      if (key && !newErrors[key]) {
        newErrors[key] = issue.message;
      }
    }
    setErrors(newErrors);
    return false;
  };

  const { data: customerProjects } = useQuery({
    queryKey: ['projects', formData.customer_id],
    queryFn: () => projectsApi.list(formData.customer_id),
    enabled: Boolean(formData.customer_id),
  });

  const availableProjects = formData.customer_id
    ? (customerProjects ?? projects.filter((p) => p.customer_id === formData.customer_id))
    : projects;

  const handleChange = <K extends keyof OrderFormState>(field: K, value: OrderFormState[K]) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
      ...(field === 'customer_id' ? { project_id: '' } : {}),
    }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: '' }));
  };

  const handleProductChange = (productId: string) => {
    const selected = products.find((p) => p.id === productId);
    setFormData((prev) => ({
      ...prev,
      product_id: productId,
      lites_per_unit: selected?.lites_per_unit ?? 2,
    }));
    if (errors.product_id) setErrors((prev) => ({ ...prev, product_id: '' }));
  };

  const handleSubmitForm = async (e: FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    await onSubmit({
      customer_id: formData.customer_id,
      project_id: formData.project_id || undefined,
      product_id: formData.product_id,
      glass_spec: formData.glass_spec,
      width_mm: Number(formData.width_mm),
      height_mm: Number(formData.height_mm),
      quantity: Number(formData.quantity),
      delivery_date: formData.delivery_date,
      drawing_ref: formData.drawing_ref || undefined,
      instructions: formData.instructions || undefined,
      lites_per_unit: Number(formData.lites_per_unit),
    });
    onClose();
  };

  const today = new Date().toISOString().split('T')[0];

  const unitArea = Number(formData.width_mm) > 0 && Number(formData.height_mm) > 0
    ? (Number(formData.width_mm) * Number(formData.height_mm)) / 1_000_000
    : 0;
  const totalArea = unitArea * Number(formData.quantity || 0);
  const totalPanels = Number(formData.quantity || 0) * Number(formData.lites_per_unit || 2);

  const showCalculations = Number(formData.width_mm) > 0 && Number(formData.height_mm) > 0 && Number(formData.quantity) > 0;

  return (
    <form onSubmit={(e) => void handleSubmitForm(e)} className="p-6 space-y-5" noValidate>
      <section aria-labelledby="section-order-details" className="space-y-5">
        <header className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]" aria-hidden="true">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h4 id="section-order-details" className="text-heading-md text-[var(--color-text-primary)]">Order Details</h4>
            <p className="text-caption text-[var(--color-text-secondary)]">Start with the customer and product details for this production order.</p>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label="Customer"
            required
            error={errors.customer_id}
            helpText="Select the customer placing this order"
          >
            <select
              id="customer_id"
              value={formData.customer_id}
              onChange={(e) => handleChange('customer_id', e.target.value)}
              className={`input ${errors.customer_id ? 'input-error' : ''}`}
              aria-invalid={!!errors.customer_id}
              aria-describedby={errors.customer_id ? 'customer_id-error' : 'customer_id-help'}
              required
            >
              <option value="">Select Customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
            {errors.customer_id ? (
              <p id="customer_id-error" className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
                {errors.customer_id}
              </p>
            ) : (
              <p id="customer_id-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">Choose from existing customers</p>
            )}
          </FormField>

          <FormField
            label="Project"
            required={false}
            error={errors.project_id}
            helpText="Optional: associate this order with a specific project"
          >
            <select
              id="project_id"
              value={formData.project_id}
              onChange={(e) => handleChange('project_id', e.target.value)}
              className="input"
              disabled={!formData.customer_id}
              aria-describedby="project_id-help"
            >
              <option value="">
                {formData.customer_id ? 'Select Project (Optional)' : 'Select a customer first'}
              </option>
              {availableProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
            <p id="project_id-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">
              {formData.customer_id ? 'Link to a project for better tracking' : 'Select a customer to view available projects'}
            </p>
          </FormField>

          <FormField
            label="Product"
            required
            error={errors.product_id}
            helpText="Select the product to be manufactured"
          >
            <select
              id="product_id"
              value={formData.product_id}
              onChange={(e) => handleProductChange(e.target.value)}
              className={`input ${errors.product_id ? 'input-error' : ''}`}
              aria-invalid={!!errors.product_id}
              aria-describedby={errors.product_id ? 'product_id-error' : 'product_id-help'}
              required
            >
              <option value="">Select Product</option>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.code})
                </option>
              ))}
            </select>
            {errors.product_id ? (
              <p id="product_id-error" className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
                {errors.product_id}
              </p>
            ) : (
              <p id="product_id-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">Choose the product type for this order</p>
            )}
          </FormField>

          <FormField
            label="Panels per Unit"
            required={false}
            error={null}
            helpText="Auto-set from selected product"
          >
            <input
              id="lites_per_unit"
              type="number"
              value={formData.lites_per_unit}
              className="input bg-[var(--color-bg-primary)]"
              min={1}
              readOnly
              aria-describedby="lites_per_unit-help"
            />
            <p id="lites_per_unit-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">Automatically determined by product</p>
          </FormField>
        </div>
      </section>

      <section aria-labelledby="section-dimensions" className="space-y-5 pt-2 border-t border-[var(--color-border-subtle)]">
        <header className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]" aria-hidden="true">
            <Package className="w-5 h-5" />
          </div>
          <div>
            <h4 id="section-dimensions" className="text-heading-md text-[var(--color-text-primary)]">Dimensions & Quantity</h4>
            <p className="text-caption text-[var(--color-text-secondary)]">Enter the dimensions and quantity required for production.</p>
          </div>
        </header>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            label="Width (mm)"
            required
            error={errors.width_mm}
            helpText="Enter the width in millimeters"
          >
            <input
              id="width_mm"
              type="number"
              value={formData.width_mm}
              onChange={(e) => handleChange('width_mm', e.target.value)}
              onBlur={(e) => validateField('width_mm', e.target.value)}
              className={`input ${errors.width_mm ? 'input-error' : ''}`}
              min={1}
              step={0.1}
              aria-invalid={!!errors.width_mm}
              aria-describedby={errors.width_mm ? 'width_mm-error' : 'width_mm-help'}
              required
            />
            {errors.width_mm ? (
              <p id="width_mm-error" className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
                {errors.width_mm}
              </p>
            ) : (
              <p id="width_mm-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">Millimeters</p>
            )}
          </FormField>

          <FormField
            label="Height (mm)"
            required
            error={errors.height_mm}
            helpText="Enter the height in millimeters"
          >
            <input
              id="height_mm"
              type="number"
              value={formData.height_mm}
              onChange={(e) => handleChange('height_mm', e.target.value)}
              onBlur={(e) => validateField('height_mm', e.target.value)}
              className={`input ${errors.height_mm ? 'input-error' : ''}`}
              min={1}
              step={0.1}
              aria-invalid={!!errors.height_mm}
              aria-describedby={errors.height_mm ? 'height_mm-error' : 'height_mm-help'}
              required
            />
            {errors.height_mm ? (
              <p id="height_mm-error" className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
                {errors.height_mm}
              </p>
            ) : (
              <p id="height_mm-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">Millimeters</p>
            )}
          </FormField>

          <FormField
            label="Quantity"
            required
            error={errors.quantity}
            helpText="Number of units to produce"
          >
            <input
              id="quantity"
              type="number"
              value={formData.quantity}
              onChange={(e) => handleChange('quantity', e.target.value)}
              onBlur={(e) => validateField('quantity', e.target.value)}
              className={`input ${errors.quantity ? 'input-error' : ''}`}
              min={1}
              aria-invalid={!!errors.quantity}
              aria-describedby={errors.quantity ? 'quantity-error' : 'quantity-help'}
              required
            />
            {errors.quantity ? (
              <p id="quantity-error" className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
                {errors.quantity}
              </p>
            ) : (
              <p id="quantity-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">Units</p>
            )}
          </FormField>
        </div>

        {showCalculations && (
          <div
            className="p-4 bg-[var(--color-brand-primary-light)] border border-[var(--color-status-info-border)] rounded-lg flex flex-wrap items-center justify-between gap-4"
            role="region"
            aria-label="Calculated production summary"
          >
            <div className="flex items-center gap-4">
              <span className="text-caption text-[var(--color-brand-primary-text)]">Unit Area:</span>
              <strong className="text-heading-md font-mono text-[var(--color-brand-primary-text)] tabular-nums">
                {unitArea.toFixed(4)} m²
              </strong>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-caption text-[var(--color-brand-primary-text)]">Total Area:</span>
              <strong className="text-heading-md font-mono text-[var(--color-brand-primary-text)] tabular-nums">
                {totalArea.toFixed(2)} m²
              </strong>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-caption text-[var(--color-brand-primary-text)]">Total Panels:</span>
              <strong className="text-heading-md font-mono text-[var(--color-brand-primary-text)] tabular-nums">
                {totalPanels} panels
              </strong>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="section-glass" className="space-y-5 pt-2 border-t border-[var(--color-border-subtle)]">
        <header className="flex items-center gap-3">
          <div className="p-2 rounded-lg bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]" aria-hidden="true">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h4 id="section-glass" className="text-heading-md text-[var(--color-text-primary)]">Glass & Delivery</h4>
            <p className="text-caption text-[var(--color-text-secondary)]">Specify the glass configuration and delivery timeline.</p>
          </div>
        </header>

        <FormField
          label="Glass Specification"
          required
          error={errors.glass_spec}
          helpText="Enter the complete glass specification for production"
        >
          <textarea
            id="glass_spec"
            value={formData.glass_spec}
            onChange={(e) => handleChange('glass_spec', e.target.value)}
            onBlur={(e) => validateField('glass_spec', e.target.value)}
            className={`input ${errors.glass_spec ? 'input-error' : ''}`}
            rows={3}
            placeholder="e.g., 6 mm clear + 12 mm argon + 6 mm low-e"
            aria-invalid={!!errors.glass_spec}
            aria-describedby={errors.glass_spec ? 'glass_spec-error' : 'glass_spec-help'}
            required
          />
          {errors.glass_spec ? (
            <p id="glass_spec-error" className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
              {errors.glass_spec}
            </p>
          ) : (
            <p id="glass_spec-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">
              Example: 6 mm clear + 12 mm argon + 6 mm low-e
            </p>
          )}
        </FormField>

        <FormField
          label="Delivery Date"
          required
          error={errors.delivery_date}
          helpText="When the order must be delivered to the customer"
        >
          <input
            id="delivery_date"
            type="date"
            value={formData.delivery_date}
            onChange={(e) => handleChange('delivery_date', e.target.value)}
            onBlur={(e) => validateField('delivery_date', e.target.value)}
            className={`input max-w-xs ${errors.delivery_date ? 'input-error' : ''}`}
            min={today}
            aria-invalid={!!errors.delivery_date}
            aria-describedby={errors.delivery_date ? 'delivery_date-error' : 'delivery_date-help'}
            required
          />
          {errors.delivery_date ? (
            <p id="delivery_date-error" className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
              {errors.delivery_date}
            </p>
          ) : (
            <p id="delivery_date-help" className="mt-1.5 text-caption text-[var(--color-text-muted)]">
              Must be today or a future date
            </p>
          )}
        </FormField>
      </section>

      <section aria-labelledby="section-advanced" className="space-y-5 pt-2 border-t border-[var(--color-border-subtle)]">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          rightIcon={showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          onClick={() => setShowAdvanced((prev) => !prev)}
          className="w-full sm:w-auto justify-start"
        >
          {showAdvanced ? 'Hide advanced options' : 'Advanced options'}
        </Button>

        {showAdvanced && (
          <div className="space-y-4 animate-in">
            <FormField
              label="Drawing / PO Reference"
              required={false}
              error={null}
              helpText="Optional reference number from customer purchase order or drawing"
            >
              <input
                id="drawing_ref"
                type="text"
                value={formData.drawing_ref}
                onChange={(e) => handleChange('drawing_ref', e.target.value)}
                className="input"
                placeholder="Enter drawing or PO reference"
              />
            </FormField>

            <FormField
              label="Production Notes"
              required={false}
              error={null}
              helpText="Any special handling or production instructions"
            >
              <textarea
                id="instructions"
                value={formData.instructions}
                onChange={(e) => handleChange('instructions', e.target.value)}
                className="input"
                rows={3}
                placeholder="Add handling or production notes"
              />
            </FormField>
          </div>
        )}
      </section>

      <footer className="flex justify-end gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
        <Button type="button" variant="secondary" onClick={onClose} disabled={isLoading}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={isLoading}>
          Create Order
        </Button>
      </footer>
    </form>
  );
}

interface FormFieldProps {
  label: string;
  required?: boolean;
  error: string | null;
  helpText?: string;
  children: React.ReactNode;
}

function FormField({ label, required = false, error, helpText, children }: FormFieldProps) {
  const errorId = `${label.toLowerCase().replace(/\s+/g, '_')}-error`;
  const helpId = `${label.toLowerCase().replace(/\s+/g, '_')}-help`;

  return (
    <div>
      <label className="label">
        {label}
        {required && <span className="text-[var(--color-status-danger-text)] ml-1" aria-hidden="true">*</span>}
      </label>
      {children}
      {error ? (
        <p id={errorId} className="mt-1.5 text-sm text-[var(--color-status-danger-text)]" role="alert">
          {error}
        </p>
      ) : helpText ? (
        <p id={helpId} className="mt-1.5 text-caption text-[var(--color-text-muted)]">
          {helpText}
        </p>
      ) : null}
    </div>
  );
}