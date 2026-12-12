import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, RotateCcw } from 'lucide-react';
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
  useCreatePurchaseReturn,
  usePurchaseReturns,
  useUpdateReturnStatus,
} from '../queries/useProcurementQueries';
import type { ReturnStatus } from '../types/procurement.types';

export function PurchaseReturnsPage() {
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<ReturnStatus>('DRAFT');

  const returnsQuery = usePurchaseReturns(canView);
  const createReturn = useCreatePurchaseReturn();
  const updateReturnStatus = useUpdateReturnStatus();

  const returns = useMemo(() => {
    let filtered = returnsQuery.data ?? [];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.return_number?.toLowerCase().includes(term) ||
          r.reason_description?.toLowerCase().includes(term)
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((r) => r.status === statusFilter);
    }
    return filtered;
  }, [returnsQuery.data, searchTerm, statusFilter]);

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <FileText className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access Purchase Returns.</span>
        </div>
      </div>
    );
  }

  const isLoading = returnsQuery.isLoading;
  const error = returnsQuery.error;

  const handleRefresh = () => {
    void returnsQuery.refetch();
  };

  const handleUpdateStatus = async (id: string, status: ReturnStatus) => {
    try {
      const updated = await updateReturnStatus.mutateAsync({ id, status });
      toast.success('Return Updated', `${updated.return_number} status changed to ${status}`);
    } catch (err) {
      toast.error('Update Failed', getApiErrorMessage(err, 'Could not update return status'));
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const items: Array<Record<string, unknown>> = [];
    let lineNumber = 1;
    while (formData.get(`material_code_${lineNumber}`)) {
      items.push({
        grn_item_id: formData.get(`grn_item_id_${lineNumber}`) as string || undefined,
        po_item_id: formData.get(`po_item_id_${lineNumber}`) as string || undefined,
        material_code: formData.get(`material_code_${lineNumber}`) as string,
        description: formData.get(`description_${lineNumber}`) as string,
        unit_of_measure: formData.get(`unit_of_measure_${lineNumber}`) as string,
        return_qty: parseFloat(formData.get(`return_qty_${lineNumber}`) as string),
        unit_price: parseFloat(formData.get(`unit_price_${lineNumber}`) as string),
        reason_code: formData.get(`reason_code_${lineNumber}`) as string,
        reason_description: formData.get(`reason_description_${lineNumber}`) as string,
      });
      lineNumber++;
    }

    try {
      await createReturn.mutateAsync({
        supplier_id: formData.get('supplier_id') as string,
        grn_id: formData.get('grn_id') as string || undefined,
        purchase_order_id: formData.get('purchase_order_id') as string || undefined,
        return_type: formData.get('return_type') as string,
        return_date: formData.get('return_date') as string,
        expected_credit_amount: parseFloat(formData.get('expected_credit_amount') as string) || 0,
        carrier: formData.get('carrier') as string,
        tracking_number: formData.get('tracking_number') as string,
        notes: formData.get('notes') as string,
        created_by: formData.get('created_by') as string,
        items,
      });
      toast.success('Return Created', 'Purchase return created successfully');
      setModalOpen(false);
      handleRefresh();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create return'));
    }
  };

  const statuses = ['ALL', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'IN_TRANSIT', 'RECEIVED_BY_SUPPLIER', 'CREDIT_NOTED', 'CLOSED'];
  const returnTypes = ['QUALITY', 'WRONG_ITEM', 'EXCESS_QTY', 'DAMAGED', 'OTHER'];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Purchase Returns</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Manage returns to suppliers for quality issues, wrong items, or damage.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
          {canManage && (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              New Return
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <Input
            placeholder="Search returns..."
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
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} columns={7} />
      ) : error ? (
        <div className="rounded-xl border border-[var(--color-status-error-border)] bg-[var(--color-status-error-bg)] p-6 text-sm text-[var(--color-status-error-text)]">
          Failed to load returns: {getApiErrorMessage(error, 'Unknown error')}
        </div>
      ) : returns.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-text-muted)]">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-sm">No purchase returns found</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-bg-tertiary)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Return #</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Supplier</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Type</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Expected Credit</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Return Date</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Status</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {returns.map((ret) => (
                  <tr key={ret.id} className="hover:bg-[var(--color-bg-tertiary)]">
                    <td className="px-4 py-3 font-mono text-[var(--color-text-primary)]">{ret.return_number}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{ret.supplier_id}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ret.return_type?.toLowerCase().replace('_', '-') || 'quality'} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--color-text-primary)]">
                      {ret.expected_credit_amount?.toLocaleString() || '0'}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {ret.return_date ? formatDate(ret.return_date) : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={ret.status?.toLowerCase().replace('_', '-') || 'draft'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setViewingId(ret.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && ret.status !== 'CLOSED' && ret.status !== 'CREDIT_NOTED' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => { setUpdatingId(ret.id); setNewStatus(
                              ret.status === 'DRAFT' ? 'SUBMITTED' :
                              ret.status === 'SUBMITTED' ? 'APPROVED' :
                              ret.status === 'APPROVED' ? 'IN_TRANSIT' :
                              ret.status === 'IN_TRANSIT' ? 'RECEIVED_BY_SUPPLIER' : 'CREDIT_NOTED'
                            ); }}
                            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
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
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Purchase Return" size="xl">
        <form onSubmit={handleCreate} className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Supplier ID *</label>
              <Input name="supplier_id" required placeholder="Supplier UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">GRN ID (Optional)</label>
              <Input name="grn_id" placeholder="GRN UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">PO ID (Optional)</label>
              <Input name="purchase_order_id" placeholder="PO UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Return Type *</label>
              <select name="return_type" className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" required>
                {returnTypes.map((t) => (
                  <option key={t} value={t}>{t.replace('_', ' ')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Return Date *</label>
              <Input type="date" name="return_date" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Expected Credit Amount</label>
              <Input type="number" step="0.01" name="expected_credit_amount" defaultValue="0" placeholder="0.00" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Carrier</label>
              <Input name="carrier" placeholder="Carrier name" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Tracking Number</label>
              <Input name="tracking_number" placeholder="Tracking number" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Created By *</label>
              <Input name="created_by" required placeholder="User UUID" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Notes</label>
            <textarea name="notes" rows={3} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="border-t border-[var(--color-border)] pt-4">
            <h3 className="text-sm font-medium text-[var(--color-text-primary)] mb-3">Return Items</h3>
            <div id="ret-items">
              <div className="grid grid-cols-12 gap-2 mb-2">
                <Input placeholder="GRN Item ID (Optional)" name="grn_item_id_1" className="col-span-2" />
                <Input placeholder="PO Item ID (Optional)" name="po_item_id_1" className="col-span-2" />
                <Input placeholder="Material Code" name="material_code_1" className="col-span-2" required />
                <Input placeholder="Description" name="description_1" className="col-span-2" required />
                <Input placeholder="UOM" name="unit_of_measure_1" className="col-span-1" defaultValue="SQM" required />
                <Input type="number" step="0.001" placeholder="Return Qty" name="return_qty_1" className="col-span-1" required />
                <Input type="number" step="0.01" placeholder="Unit Price" name="unit_price_1" className="col-span-1" required />
                <Input placeholder="Reason Code" name="reason_code_1" className="col-span-1" />
              </div>
              <div className="grid grid-cols-12 gap-2 mb-2">
                <Input placeholder="Reason Description" name="reason_description_1" className="col-span-12" />
              </div>
            </div>
            <Button type="button" variant="secondary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => {
              const container = document.getElementById('ret-items');
              const count = (container?.children.length ?? 0) / 2;
              const newLine = count + 1;
              const div1 = document.createElement('div');
              div1.className = 'grid grid-cols-12 gap-2 mb-2';
              div1.innerHTML = `
                <input placeholder="GRN Item ID (Optional)" name="grn_item_id_${newLine}" className="col-span-2" />
                <input placeholder="PO Item ID (Optional)" name="po_item_id_${newLine}" className="col-span-2" />
                <input placeholder="Material Code" name="material_code_${newLine}" className="col-span-2" required />
                <input placeholder="Description" name="description_${newLine}" className="col-span-2" required />
                <input placeholder="UOM" name="unit_of_measure_${newLine}" className="col-span-1" defaultValue="SQM" required />
                <input type="number" step="0.001" placeholder="Return Qty" name="return_qty_${newLine}" className="col-span-1" required />
                <input type="number" step="0.01" placeholder="Unit Price" name="unit_price_${newLine}" className="col-span-1" required />
                <input placeholder="Reason Code" name="reason_code_${newLine}" className="col-span-1" />
              `;
              const div2 = document.createElement('div');
              div2.className = 'grid grid-cols-12 gap-2 mb-2';
              div2.innerHTML = `
                <input placeholder="Reason Description" name="reason_description_${newLine}" className="col-span-12" />
              `;
              container?.appendChild(div1);
              container?.appendChild(div2);
            }}>
              Add Item
            </Button>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Return</Button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      {viewingId && (
        <Modal isOpen={!!viewingId} onClose={() => setViewingId(null)} title="Return Details" size="lg">
          <div className="space-y-4">
            <p>Detail view for return {viewingId} - to be implemented</p>
          </div>
        </Modal>
      )}

      {/* Status Update Modal */}
      {updatingId && (
        <Modal isOpen={!!updatingId}
          onClose={() => setUpdatingId(null)}
          title="Update Return Status"
        >
          <div className="space-y-4">
            <p>Change return status to <strong>{newStatus.replace('_', ' ')}</strong>?</p>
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
