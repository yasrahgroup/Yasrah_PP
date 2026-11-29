import { useMemo, useState } from 'react';
import { Building2, FileSpreadsheet, Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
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

export function ProcurementPage() {
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [activeTab, setActiveTab] = useState<'orders' | 'suppliers'>('orders');
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [poModalOpen, setPoModalOpen] = useState(false);
  const [transitioningId, setTransitioningId] = useState<string | null>(null);

  const summaryQuery = useProcurementSummary(canView);
  const suppliersQuery = useSuppliers(canView);
  const ordersQuery = usePurchaseOrders(canView);

  const createSupplier = useCreateSupplier();
  const createPo = useCreatePurchaseOrder();
  const transitionPo = useTransitionPurchaseOrder();

  const suppliers = useMemo(() => suppliersQuery.data ?? [], [suppliersQuery.data]);
  const orders = useMemo(() => ordersQuery.data ?? [], [ordersQuery.data]);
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

  return (
    <div className="space-y-6 p-4 sm:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Procurement & Suppliers</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Manage approved glass suppliers, purchase orders, and inbound material receipts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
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

      {/* KPI Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Active Suppliers</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
            {summaryQuery.data?.active_suppliers ?? suppliers.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Open Purchase Orders</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">
            {summaryQuery.data?.open_purchase_orders ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Total Recorded POs</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-text-primary)]">{orders.length}</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--color-border-default)]">
        <button
          type="button"
          onClick={() => setActiveTab('orders')}
          className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition ${
            activeTab === 'orders'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-primary)]'
              : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <FileSpreadsheet className="w-4 h-4" />
          Purchase Orders ({orders.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('suppliers')}
          className={`inline-flex items-center gap-2 border-b-2 px-3 py-2 text-sm font-medium transition ${
            activeTab === 'suppliers'
              ? 'border-[var(--color-brand-primary)] text-[var(--color-brand-primary)]'
              : 'border-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
          }`}
        >
          <Building2 className="w-4 h-4" />
          Suppliers ({suppliers.length})
        </button>
      </div>

      {/* Content */}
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
      ) : suppliers.length === 0 ? (
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
          <p className="text-sm font-medium text-[var(--color-text-primary)]">No suppliers registered</p>
          <p className="mt-1 text-xs text-[var(--color-text-muted)]">
            Add an approved glass or consumable supplier to begin issuing purchase orders.
          </p>
        </div>
      ) : (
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
