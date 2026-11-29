import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import type { PurchaseOrder, PurchaseOrderAction, Supplier } from '../types/procurement.types';

interface PurchaseOrderTableProps {
  orders: PurchaseOrder[];
  suppliersById: Map<string, Supplier>;
  canManage: boolean;
  transitioningId?: string | null;
  onTransition: (id: string, action: PurchaseOrderAction) => void;
}

export function PurchaseOrderTable({
  orders,
  suppliersById,
  canManage,
  transitioningId,
  onTransition,
}: PurchaseOrderTableProps) {
  if (orders.length === 0) {
    return (
      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
        <p className="text-sm font-medium text-[var(--color-text-primary)]">No purchase orders yet</p>
        <p className="mt-1 text-xs text-[var(--color-text-muted)]">
          Create a draft purchase order to replenish raw glass and manufacturing consumables.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
      <table className="min-w-full divide-y divide-[var(--color-border-subtle)] text-sm">
        <thead className="bg-[var(--color-bg-primary)] text-left text-xs font-semibold uppercase tracking-wide text-[var(--color-text-secondary)]">
          <tr>
            <th className="px-4 py-3">PO Number</th>
            <th className="px-4 py-3">Supplier</th>
            <th className="px-4 py-3">Branch</th>
            <th className="px-4 py-3">Status</th>
            <th className="px-4 py-3 text-right">Total</th>
            {canManage && <th className="px-4 py-3 text-right">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--color-border-subtle)]">
          {orders.map((po) => {
            const supplier = suppliersById.get(po.supplier_id);
            const busy = transitioningId === po.id;
            return (
              <tr key={po.id} className="hover:bg-[var(--color-bg-surface-hover)]">
                <td className="px-4 py-3 font-mono text-xs font-semibold text-[var(--color-text-primary)]">
                  {po.po_number}
                </td>
                <td className="px-4 py-3 text-[var(--color-text-primary)]">
                  {supplier ? `${supplier.code} · ${supplier.name}` : po.supplier_id}
                </td>
                <td className="px-4 py-3 text-[var(--color-text-secondary)]">{po.branch_code}</td>
                <td className="px-4 py-3">
                  <StatusBadge status={po.status} />
                </td>
                <td className="px-4 py-3 text-right font-medium text-[var(--color-text-primary)]">
                  {po.currency_code} {Number(po.total_amount).toFixed(2)}
                </td>
                {canManage && (
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      {po.status === 'DRAFT' && (
                        <Button size="sm" variant="primary" disabled={busy} onClick={() => onTransition(po.id, 'submit')}>
                          Submit
                        </Button>
                      )}
                      {po.status === 'SUBMITTED' && (
                        <Button size="sm" variant="success" disabled={busy} onClick={() => onTransition(po.id, 'approve')}>
                          Approve
                        </Button>
                      )}
                      {po.status === 'APPROVED' && (
                        <Button size="sm" variant="primary" disabled={busy} onClick={() => onTransition(po.id, 'receive')}>
                          Receive
                        </Button>
                      )}
                      {(po.status === 'DRAFT' || po.status === 'SUBMITTED' || po.status === 'APPROVED') && (
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => onTransition(po.id, 'cancel')}>
                          Cancel
                        </Button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
