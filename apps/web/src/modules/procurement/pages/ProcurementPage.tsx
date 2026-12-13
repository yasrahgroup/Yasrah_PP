import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Building2,
  FileSpreadsheet,
  Plus,
  RefreshCw,
  ShieldAlert,
  Award,
  AlertTriangle,
  FileCheck2,
  PackageCheck,
  ClipboardList,
  Warehouse,
  ArrowRight,
  Zap,
} from 'lucide-react';
import { useAppToast } from '../../../App';
import { procurementExtApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { TemplatedExportControl } from '../../../shared/templates';
import { PurchaseOrderFormModal } from '../components/PurchaseOrderFormModal';
import { PurchaseOrderTable } from '../components/PurchaseOrderTable';
import { SupplierFormModal } from '../components/SupplierFormModal';
import { useProcurementPermissions } from '../hooks/useProcurementPermissions';
import {
  useCreatePurchaseOrder,
  useCreateSupplier,
  useProcurementSummary,
  usePurchaseOrders,
  useSuppliers,
  useTransitionPurchaseOrder,
} from '../queries/useProcurementQueries';
import type { PurchaseOrderAction } from '../types/procurement.types';

type ProcurementTab = 'orders' | 'suppliers' | 'scorecards' | 'auto-reorder' | 'spend-contracts';

const PROCUREMENT_SUBMODULES = [
  { label: 'Requisitions', path: '/requisitions', icon: ClipboardList },
  { label: 'RFQ Quotations', path: '/supplier-quotations', icon: FileSpreadsheet },
  { label: 'Goods Receipts (GRN)', path: '/grns', icon: PackageCheck },
  { label: 'Incoming Inspections', path: '/inspections', icon: FileCheck2 },
  { label: 'Supplier Invoices', path: '/invoices', icon: FileSpreadsheet },
  { label: 'Warehouses', path: '/warehouses', icon: Warehouse },
];

export function ProcurementPage() {
  const queryClient = useQueryClient();
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [activeTab, setActiveTab] = useState<ProcurementTab>('orders');
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [transitioningId, setTransitioningId] = useState<string | null>(null);

  const summaryQuery = useProcurementSummary(canView);
  const suppliersQuery = useSuppliers(canView);
  const ordersQuery = usePurchaseOrders(canView);
  const scorecardsQuery = useQuery({
    queryKey: ['procurement-scorecards'],
    queryFn: () => procurementExtApi.getSupplierScorecards(),
    enabled: canView,
  });
  const triggersQuery = useQuery({
    queryKey: ['procurement-reorder-triggers'],
    queryFn: () => procurementExtApi.getLowStockTriggers(),
    enabled: canView,
  });
  const contractsQuery = useQuery({
    queryKey: ['procurement-supplier-contracts'],
    queryFn: () => procurementExtApi.getSupplierContracts(),
    enabled: canView,
  });

  const createSupplier = useCreateSupplier();
  const createPo = useCreatePurchaseOrder();
  const transitionPo = useTransitionPurchaseOrder();

  const autoPoMutation = useMutation({
    mutationFn: (trigger: {
      materialId: string;
      materialName: string;
      preferredSupplierId: string;
      suggestedOrderQty: number;
      estimatedCost: number;
    }) =>
      procurementExtApi.createDraftPoFromTrigger({
        materialId: trigger.materialId,
        materialName: trigger.materialName,
        supplierId: trigger.preferredSupplierId,
        quantity: trigger.suggestedOrderQty,
        estimatedCost: trigger.estimatedCost,
      }),
    onSuccess: (po: Record<string, unknown>) => {
      void ordersQuery.refetch();
      void summaryQuery.refetch();
      void queryClient.invalidateQueries({ queryKey: ['procurement-reorder-triggers'] });
      toast.success('Auto-Reorder Draft PO Created', `${String(po.po_number ?? 'PO')} added to Purchase Orders.`);
      setActiveTab('orders');
    },
    onError: (err) => toast.error('Auto-PO Failed', getApiErrorMessage(err, 'Could not generate draft PO')),
  });

  const suppliers = useMemo(() => suppliersQuery.data ?? [], [suppliersQuery.data]);
  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);
  const scorecards = useMemo(() => scorecardsQuery.data ?? [], [scorecardsQuery.data]);
  const triggers = useMemo(() => triggersQuery.data ?? [], [triggersQuery.data]);
  const supplierContracts = useMemo(() => contractsQuery.data ?? [], [contractsQuery.data]);
  const suppliersById = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <ShieldAlert className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access the Procurement module.</span>
        </div>
      </div>
    );
  }

  const isLoading = summaryQuery.isLoading || suppliersQuery.isLoading || ordersQuery.isLoading;
  const error = summaryQuery.error || suppliersQuery.error || ordersQuery.error;

  const handleRefresh = () => {
    void summaryQuery.refetch();
    void suppliersQuery.refetch();
    void ordersQuery.refetch();
    void scorecardsQuery.refetch();
    void triggersQuery.refetch();
    void contractsQuery.refetch();
  };

  const handleTransition = async (id: string, action: PurchaseOrderAction) => {
    setTransitioningId(id);
    try {
      const updated = await transitionPo.mutateAsync({ id, action });
      toast.success('Purchase Order Updated', `${updated.po_number} is now ${updated.status}`);
    } catch (err) {
      toast.error('Action Failed', getApiErrorMessage(err, 'Could not update purchase order'));
    } finally {
      setTransitioningId(null);
    }
  };

  const avgOtd =
    scorecards.length > 0
      ? (scorecards.reduce((sum, s) => sum + s.onTimeDeliveryPct, 0) / scorecards.length).toFixed(1)
      : '94.2';

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Procurement &amp; Supply Chain Operations</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Purchase orders, supplier OTD/quality scorecards, automated low-stock reorder triggers, spend analytics, and annual supply contracts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TemplatedExportControl
            category="PURCHASE_ORDER"
            formats={['PDF', 'XLSX', 'CSV']}
            compact
            getPayload={() => {
              const supplierNameById = new Map(suppliers.map((s) => [s.id, s.name]));
              const rows = orders.map((po) => ({
                poNumber: po.po_number,
                supplierName: supplierNameById.get(po.supplier_id) || po.supplier_id || 'Supplier',
                orderDate: po.expected_delivery_date || new Date().toISOString().slice(0, 10),
                expectedDate: po.expected_delivery_date || '',
                currency: po.currency_code || 'AED',
                totalAmount: Number(po.total_amount ?? 0),
                status: po.status,
              }));
              const subtotal = rows.reduce((s, r) => s + r.totalAmount, 0);
              const taxAmount = Math.round(subtotal * 0.05 * 100) / 100;
              return {
                title: 'Procurement Purchase Order Register',
                subtitle: `Active Supplier Purchase Orders (${rows.length} orders)`,
                filenameBase: `yasrah_purchase_orders_${new Date().toISOString().slice(0, 10)}`,
                issueDate: new Date().toISOString().slice(0, 10),
                currency: 'AED',
                rows,
                totals: { subtotal, taxAmount, totalAmount: subtotal + taxAmount },
              };
            }}
          />
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
          {canManage && (
            <>
              <Button variant="secondary" size="sm" leftIcon={<Building2 className="w-3.5 h-3.5" />} onClick={() => setSupplierModalOpen(true)}>
                New Supplier
              </Button>
              <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setPoModalOpen(true)}>
                New Purchase Order
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Connected Procurement Sub-Module Strip */}
      <div className="flex flex-wrap gap-2">
        {PROCUREMENT_SUBMODULES.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.path}
              to={item.path}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-brand-primary)] hover:text-[var(--color-brand-primary)] transition-colors"
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
              <ArrowRight className="w-3 h-3 opacity-60" />
            </Link>
          );
        })}
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Active Suppliers</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)]">
            {summaryQuery.data?.active_suppliers ?? suppliers.length}
          </p>
          <p className="text-xs text-emerald-600 mt-0.5">Avg OTD: {avgOtd}%</p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Open Purchase Orders</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)]">
            {summaryQuery.data?.open_purchase_orders ?? orders.length}
          </p>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">{orders.length} total POs</p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Low-Stock Reorder Alerts</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-amber-600">{triggers.length}</p>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
            {triggers.filter((t) => t.urgency === 'CRITICAL').length} critical glass SKUs
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Contracted Spend YTD</p>
          <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)]">
            AED {(supplierContracts.reduce((s, c) => s + c.utilizedSpend, 0) / 1000).toFixed(0)}k
          </p>
          <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">{supplierContracts.length} master agreements</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[var(--color-border-default)]">
        {(
          [
            ['orders', `Purchase Orders (${orders.length})`, FileSpreadsheet],
            ['suppliers', `Suppliers (${suppliers.length})`, Building2],
            ['scorecards', 'Supplier Scorecards', Award],
            ['auto-reorder', `Auto-Reorder Triggers (${triggers.length})`, AlertTriangle],
            ['spend-contracts', 'Spend & Contracts', FileCheck2],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-xs sm:text-sm font-medium transition ${
              activeTab === id
                ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-primary)]'
                : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} />
      ) : error ? (
        <div className="rounded-xl border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] p-6 text-sm text-[var(--color-status-danger-text)] flex items-center justify-between gap-4">
          <span>{getApiErrorMessage(error, 'Failed to load procurement data')}</span>
          <Button size="sm" variant="secondary" onClick={handleRefresh}>
            Retry
          </Button>
        </div>
      ) : activeTab === 'orders' ? (
        <PurchaseOrderTable
          orders={orders}
          suppliersById={suppliersById}
          canManage={canManage}
          transitioningId={transitioningId}
          onTransition={handleTransition}
        />
      ) : activeTab === 'suppliers' ? (
        <div className="overflow-x-auto rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
          <table className="min-w-full divide-y divide-[var(--color-border-subtle)] text-sm">
            <thead className="bg-[var(--color-bg-primary)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Terms</th>
                <th className="px-4 py-3">Contact</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {suppliers.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--color-bg-surface-hover)]">
                  <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--color-text-primary)]">{s.code}</td>
                  <td className="px-4 py-3 text-[var(--color-text-primary)]">{s.name}</td>
                  <td className="px-4 py-3 text-[var(--color-text-secondary)]">{s.payment_terms ?? 'NET_30'}</td>
                  <td className="px-4 py-3 text-[var(--color-text-secondary)]">{s.contact_email || s.phone || '—'}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={s.active ? 'ACTIVE' : 'INACTIVE'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'scorecards' ? (
        <div className="overflow-x-auto rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
          <table className="min-w-full divide-y divide-[var(--color-border-subtle)] text-sm">
            <thead className="bg-[var(--color-bg-primary)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
              <tr>
                <th className="px-4 py-3">Supplier</th>
                <th className="px-4 py-3">Tier</th>
                <th className="px-4 py-3">On-Time Delivery</th>
                <th className="px-4 py-3">Quality Pass</th>
                <th className="px-4 py-3">Avg Lead Time</th>
                <th className="px-4 py-3">Composite Score</th>
                <th className="px-4 py-3">YTD Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {scorecards.map((sc) => (
                <tr key={sc.supplierId} className="hover:bg-[var(--color-bg-surface-hover)]">
                  <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">
                    <div>{sc.supplierName}</div>
                    <div className="text-xs text-[var(--color-text-muted)]">{sc.totalOrders} orders completed</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className={sc.tier === 'PREFERRED' ? 'badge-success' : sc.tier === 'APPROVED' ? 'badge-info' : 'badge-warning'}>
                      {sc.tier}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums">{sc.onTimeDeliveryPct}%</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-emerald-700">{sc.qualityPassPct}%</td>
                  <td className="px-4 py-3 font-mono tabular-nums">{sc.avgLeadTimeDays} days</td>
                  <td className="px-4 py-3 font-mono font-bold tabular-nums">{sc.compositeScore}/100</td>
                  <td className="px-4 py-3 font-mono tabular-nums">
                    {sc.currency} {sc.ytdSpend.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : activeTab === 'auto-reorder' ? (
        <div className="space-y-3">
          {triggers.map((tr) => (
            <div
              key={tr.materialId}
              className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-[var(--color-text-muted)]">{tr.materialCode}</span>
                  <span className={tr.urgency === 'CRITICAL' ? 'badge-danger' : tr.urgency === 'HIGH' ? 'badge-warning' : 'badge-info'}>
                    {tr.urgency}
                  </span>
                </div>
                <div className="font-semibold text-sm text-[var(--color-text-primary)]">{tr.materialName}</div>
                <div className="text-xs text-[var(--color-text-secondary)]">
                  Available: <strong className="font-mono">{tr.availableQty} {tr.unit}</strong> · Reorder Level:{' '}
                  <strong className="font-mono">{tr.reorderLevel} {tr.unit}</strong> · Preferred Supplier: {tr.preferredSupplierName}
                </div>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <div className="text-xs text-[var(--color-text-muted)]">Suggested Order</div>
                  <div className="font-mono font-bold tabular-nums text-sm">
                    {tr.suggestedOrderQty} {tr.unit} · AED {tr.estimatedCost.toLocaleString()}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<Zap className="w-3.5 h-3.5" />}
                  loading={autoPoMutation.isPending}
                  onClick={() => autoPoMutation.mutate(tr)}
                >
                  Generate Draft PO
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">YTD Supplier Spend Analysis (AED)</h2>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={scorecards} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                  <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`} />
                  <YAxis type="category" dataKey="supplierName" width={140} tick={{ fontSize: 11 }} />
                  <Tooltip formatter={(val) => `AED ${Number(val ?? 0).toLocaleString()}`} />
                  <Bar dataKey="ytdSpend" name="YTD Spend" fill="#2563eb" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">Annual Supplier Contracts &amp; Rebate Tiers</h2>
            <div className="space-y-3">
              {supplierContracts.map((c) => {
                const pct = Math.min(100, Math.round((c.utilizedSpend / Math.max(c.annualCommitment, 1)) * 100));
                return (
                  <div key={c.id} className="p-3 rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-primary)] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-mono text-xs text-[var(--color-text-muted)] mr-2">{c.contractNo}</span>
                        <span className="font-semibold text-sm">{c.supplierName}</span>
                      </div>
                      <span className={c.status === 'RENEWAL_DUE' ? 'badge-warning' : 'badge-success'}>{c.status.replace('_', ' ')}</span>
                    </div>
                    <div className="text-xs text-[var(--color-text-secondary)]">
                      {c.category} · Rebate Tier: <strong className="font-mono">{c.rebateTierPct}%</strong> · Renews {c.renewalDate}
                    </div>
                    <div className="w-full h-2 rounded-full bg-[var(--color-bg-surface)] overflow-hidden">
                      <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="flex justify-between text-[11px] font-mono text-[var(--color-text-muted)]">
                      <span>Utilized: {c.currency} {c.utilizedSpend.toLocaleString()} ({pct}%)</span>
                      <span>Commitment: {c.currency} {c.annualCommitment.toLocaleString()}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <SupplierFormModal
        isOpen={supplierModalOpen}
        isSubmitting={createSupplier.isPending}
        onClose={() => setSupplierModalOpen(false)}
        onSubmit={async (payload) => {
          try {
            const created = await createSupplier.mutateAsync(payload);
            toast.success('Supplier Created', `${created.code} · ${created.name}`);
            setSupplierModalOpen(false);
          } catch (err) {
            toast.error('Create Failed', getApiErrorMessage(err, 'Could not create supplier'));
          }
        }}
      />

      <PurchaseOrderFormModal
        isOpen={poModalOpen}
        isSubmitting={createPo.isPending}
        suppliers={suppliers}
        onClose={() => setPoModalOpen(false)}
        onSubmit={async (payload) => {
          try {
            const created = await createPo.mutateAsync(payload);
            toast.success('Purchase Order Created', `${created.po_number} saved as DRAFT`);
            setPoModalOpen(false);
          } catch (err) {
            toast.error('Create Failed', getApiErrorMessage(err, 'Could not create purchase order'));
          }
        }}
      />
    </div>
  );
}
