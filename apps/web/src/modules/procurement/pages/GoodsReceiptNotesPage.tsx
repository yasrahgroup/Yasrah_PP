import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, Truck } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { Input } from '../../../shared/components/ui/Input';
import { Modal } from '../../../shared/components/ui/Modal';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { formatDate } from '../../../shared/utilities/date';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useProcurementPermissions } from '../hooks/useProcurementPermissions';
import {
  useCreateGoodsReceiptNote,
  useGoodsReceiptNotes,
  useUpdateGrnStatus,
} from '../queries/useProcurementQueries';
import type { GRNStatus } from '../types/procurement.types';

export function GoodsReceiptNotesPage() {
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<GRNStatus>('RECEIVED');

  const grnsQuery = useGoodsReceiptNotes(canView);
  const createGrn = useCreateGoodsReceiptNote();
  const updateGrnStatus = useUpdateGrnStatus();

  const grns = useMemo(() => {
    let filtered = grnsQuery.data ?? [];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (g) =>
          g.grn_number?.toLowerCase().includes(term) ||
          g.delivery_note_ref?.toLowerCase().includes(term) ||
          g.carrier?.toLowerCase().includes(term)
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((g) => g.status === statusFilter);
    }
    return filtered;
  }, [grnsQuery.data, searchTerm, statusFilter]);

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <FileText className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access Goods Receipt Notes.</span>
        </div>
      </div>
    );
  }

  const isLoading = grnsQuery.isLoading;
  const error = grnsQuery.error;

  const handleRefresh = () => {
    void grnsQuery.refetch();
  };

  const handleUpdateStatus = async (id: string, status: GRNStatus) => {
    try {
      const updated = await updateGrnStatus.mutateAsync({ id, status });
      toast.success('GRN Updated', `${updated.grn_number} status changed to ${status}`);
    } catch (err) {
      toast.error('Update Failed', getApiErrorMessage(err, 'Could not update GRN status'));
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const items: Array<Record<string, unknown>> = [];
    let lineNumber = 1;
    while (formData.get(`material_code_${lineNumber}`)) {
      items.push({
        purchase_order_item_id: formData.get(`po_item_id_${lineNumber}`) as string,
        material_code: formData.get(`material_code_${lineNumber}`) as string,
        received_qty: parseFloat(formData.get(`received_qty_${lineNumber}`) as string),
        accepted_qty: parseFloat(formData.get(`accepted_qty_${lineNumber}`) as string) || 0,
        rejected_qty: parseFloat(formData.get(`rejected_qty_${lineNumber}`) as string) || 0,
        unit_of_measure: formData.get(`unit_of_measure_${lineNumber}`) as string,
        batch_no: formData.get(`batch_no_${lineNumber}`) as string,
        notes: formData.get(`notes_${lineNumber}`) as string,
      });
      lineNumber++;
    }

    try {
      await createGrn.mutateAsync({
        purchase_order_id: formData.get('purchase_order_id') as string,
        supplier_id: formData.get('supplier_id') as string,
        warehouse_id: formData.get('warehouse_id') as string || undefined,
        received_by: formData.get('received_by') as string,
        carrier: formData.get('carrier') as string,
        delivery_note_ref: formData.get('delivery_note_ref') as string,
        notes: formData.get('notes') as string,
        items,
      });
      toast.success('GRN Created', 'Goods receipt note created successfully');
      setModalOpen(false);
      handleRefresh();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create GRN'));
    }
  };

  const statuses = ['ALL', 'RECEIVED', 'INSPECTION_PENDING', 'INSPECTION_COMPLETE', 'DISPUTED', 'CLOSED'];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Goods Receipt Notes</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Record and track incoming material deliveries against purchase orders.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
          {canManage && (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              New GRN
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <Input
            placeholder="Search GRNs..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
        >
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} columns={7} />
      ) : error ? (
        <div className="rounded-xl border border-[var(--color-status-error-border)] bg-[var(--color-status-error-bg)] p-6 text-sm text-[var(--color-status-error-text)]">
          Failed to load GRNs: {getApiErrorMessage(error, 'Unknown error')}
        </div>
      ) : grns.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-text-muted)]">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-sm">No goods receipt notes found</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-bg-tertiary)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">GRN Number</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">PO Reference</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Supplier</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Received</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Carrier / Ref</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Status</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {grns.map((grn) => (
                  <tr key={grn.id} className="hover:bg-[var(--color-bg-tertiary)]">
                    <td className="px-4 py-3 font-mono text-[var(--color-text-primary)]">{grn.grn_number}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{grn.purchase_order_id}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{grn.supplier_id}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {grn.received_at ? formatDate(grn.received_at) : '-'}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {grn.carrier || '-'}{' '}
                      {grn.delivery_note_ref && <span className="text-[var(--color-primary)]">({grn.delivery_note_ref})</span>}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={grn.status?.toLowerCase().replace('_', '-') || 'received'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setViewingId(grn.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && grn.status !== 'CLOSED' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => { setUpdatingId(grn.id); setNewStatus(
                              grn.status === 'RECEIVED' ? 'INSPECTION_PENDING' :
                              grn.status === 'INSPECTION_PENDING' ? 'INSPECTION_COMPLETE' : 'CLOSED'
                            ); }}
                            leftIcon={<Truck className="w-3.5 h-3.5" />}
                          >
                            Next Status
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Goods Receipt Note">
        <form onSubmit={handleCreate} className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Purchase Order ID *</label>
              <Input name="purchase_order_id" required placeholder="PO UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Supplier ID *</label>
              <Input name="supplier_id" required placeholder="Supplier UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Warehouse ID (Optional)</label>
              <Input name="warehouse_id" placeholder="Warehouse UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Received By *</label>
              <Input name="received_by" required placeholder="User UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Carrier</label>
              <Input name="carrier" placeholder="Carrier name" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Delivery Note Ref</label>
              <Input name="delivery_note_ref" placeholder="Delivery note reference" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Notes</label>
            <textarea name="notes" rows={3} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="border-t border-[var(--color-border)] pt-4">
            <h3 className="text-sm font-medium text-[var(--color-text-primary)] mb-3">Items</h3>
            <div id="grn-items">
              <div className="grid grid-cols-12 gap-2 mb-2">
                <Input placeholder="PO Item ID" name="po_item_id_1" className="col-span-2" required />
                <Input placeholder="Material Code" name="material_code_1" className="col-span-2" required />
                <Input type="number" step="0.001" placeholder="Received Qty" name="received_qty_1" className="col-span-2" required />
                <Input type="number" step="0.001" placeholder="Accepted Qty" name="accepted_qty_1" className="col-span-2" defaultValue="0" />
                <Input type="number" step="0.001" placeholder="Rejected Qty" name="rejected_qty_1" className="col-span-1" defaultValue="0" />
                <Input placeholder="UOM" name="unit_of_measure_1" className="col-span-1" defaultValue="SQM" required />
                <Input placeholder="Batch No" name="batch_no_1" className="col-span-1" />
                <Input placeholder="Notes" name="notes_1" className="col-span-2" />
              </div>
            </div>
            <Button type="button" variant="secondary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => {
              const container = document.getElementById('grn-items');
              const count = container?.children.length || 0;
              const newLine = count + 1;
              const div = document.createElement('div');
              div.className = 'grid grid-cols-12 gap-2 mb-2';
              div.innerHTML = `
                <input placeholder="PO Item ID" name="po_item_id_${newLine}" className="col-span-2" required />
                <input placeholder="Material Code" name="material_code_${newLine}" className="col-span-2" required />
                <input type="number" step="0.001" placeholder="Received Qty" name="received_qty_${newLine}" className="col-span-2" required />
                <input type="number" step="0.001" placeholder="Accepted Qty" name="accepted_qty_${newLine}" className="col-span-2" defaultValue="0" />
                <input type="number" step="0.001" placeholder="Rejected Qty" name="rejected_qty_${newLine}" className="col-span-1" defaultValue="0" />
                <input placeholder="UOM" name="unit_of_measure_${newLine}" className="col-span-1" defaultValue="SQM" required />
                <input placeholder="Batch No" name="batch_no_${newLine}" className="col-span-1" />
                <input placeholder="Notes" name="notes_${newLine}" className="col-span-2" />
              `;
              container?.appendChild(div);
            }}>
              Add Item
            </Button>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create GRN</Button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      {viewingId && (
        <Modal isOpen={!!viewingId} onClose={() => setViewingId(null)} title="GRN Details" size="lg">
          <div className="space-y-4">
            <p>Detail view for GRN {viewingId} - to be implemented</p>
          </div>
        </Modal>
      )}

      {/* Status Update Modal */}
      {updatingId && (
        <Modal isOpen={!!updatingId}
          onClose={() => setUpdatingId(null)}
          title="Update GRN Status"
        >
          <div className="space-y-4">
            <p>Change GRN status to <strong>{newStatus}</strong>?</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setUpdatingId(null)}>Cancel</Button>
              <Button variant="primary" onClick={() => { handleUpdateStatus(updatingId!, newStatus); setUpdatingId(null); }}>
                Confirm
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
