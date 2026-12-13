import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, RotateCcw, Trash2 } from 'lucide-react';
import { useAppToast } from '../../../App';
import { useAuth } from '../../../platform/authentication/auth-context';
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

interface ReturnItemDraft {
  id: string;
  grn_item_id: string;
  po_item_id: string;
  material_code: string;
  description: string;
  unit_of_measure: string;
  return_qty: string;
  unit_price: string;
  reason_code: string;
  reason_description: string;
}

const createEmptyReturnItem = (): ReturnItemDraft => ({
  id: crypto.randomUUID(),
  grn_item_id: '',
  po_item_id: '',
  material_code: '',
  description: '',
  unit_of_measure: 'SQM',
  return_qty: '',
  unit_price: '',
  reason_code: '',
  reason_description: '',
});

export function PurchaseReturnsPage() {
  const toast = useAppToast();
  const { user } = useAuth();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<ReturnStatus>('DRAFT');
  const [draftItems, setDraftItems] = useState<ReturnItemDraft[]>([createEmptyReturnItem()]);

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
          r.return_type?.toLowerCase().includes(term)
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((r) => r.status === statusFilter);
    }
    return filtered;
  }, [returnsQuery.data, searchTerm, statusFilter]);

  const viewingReturn = useMemo(
    () => (viewingId ? (returnsQuery.data ?? []).find((r) => r.id === viewingId) ?? null : null),
    [returnsQuery.data, viewingId]
  );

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

  const updateDraftItem = (id: string, field: keyof ReturnItemDraft, value: string) => {
    setDraftItems((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const items = draftItems
      .filter((item) => item.material_code.trim())
      .map((item) => ({
        grn_item_id: item.grn_item_id.trim() || undefined,
        po_item_id: item.po_item_id.trim() || undefined,
        material_code: item.material_code.trim(),
        description: item.description.trim(),
        unit_of_measure: item.unit_of_measure.trim() || 'SQM',
        return_qty: parseFloat(item.return_qty) || 0,
        unit_price: parseFloat(item.unit_price) || 0,
        reason_code: item.reason_code.trim() || undefined,
        reason_description: item.reason_description.trim() || undefined,
      }));

    if (items.length === 0) {
      toast.error('Validation Failed', 'Add at least one return item');
      return;
    }

    try {
      await createReturn.mutateAsync({
        supplier_id: formData.get('supplier_id') as string,
        grn_id: (formData.get('grn_id') as string) || undefined,
        purchase_order_id: (formData.get('purchase_order_id') as string) || undefined,
        return_type: formData.get('return_type') as string,
        return_date: formData.get('return_date') as string,
        expected_credit_amount: parseFloat(formData.get('expected_credit_amount') as string) || 0,
        carrier: formData.get('carrier') as string,
        tracking_number: formData.get('tracking_number') as string,
        notes: formData.get('notes') as string,
        created_by: (formData.get('created_by') as string) || user?.id || '',
        items,
      });
      toast.success('Return Created', 'Purchase return created successfully');
      setDraftItems([createEmptyReturnItem()]);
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
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => {
                setDraftItems([createEmptyReturnItem()]);
                setModalOpen(true);
              }}
            >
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
                          aria-label={`View return ${ret.return_number}`}
                          onClick={() => setViewingId(ret.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && ret.status !== 'CLOSED' && ret.status !== 'CREDIT_NOTED' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setUpdatingId(ret.id);
                              setNewStatus(
                                ret.status === 'DRAFT'
                                  ? 'SUBMITTED'
                                  : ret.status === 'SUBMITTED'
                                    ? 'APPROVED'
                                    : ret.status === 'APPROVED'
                                      ? 'IN_TRANSIT'
                                      : ret.status === 'IN_TRANSIT'
                                        ? 'RECEIVED_BY_SUPPLIER'
                                        : 'CREDIT_NOTED'
                              );
                            }}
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
                  <option key={t} value={t}>
                    {t.replace('_', ' ')}
                  </option>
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
              <Input name="created_by" required defaultValue={user?.id ?? ''} placeholder="User UUID" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Notes</label>
            <textarea name="notes" rows={2} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[var(--color-text-primary)]">Return Items ({draftItems.length})</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setDraftItems((prev) => [...prev, createEmptyReturnItem()])}
              >
                Add Item
              </Button>
            </div>

            {draftItems.map((item, idx) => (
              <div key={item.id} className="space-y-2 p-2.5 rounded-lg border border-[var(--color-border)]">
                <div className="grid grid-cols-12 gap-2 items-center">
                  <Input
                    placeholder="Material Code"
                    value={item.material_code}
                    onChange={(e) => updateDraftItem(item.id, 'material_code', e.target.value)}
                    className="col-span-2"
                    required
                  />
                  <Input
                    placeholder="Description"
                    value={item.description}
                    onChange={(e) => updateDraftItem(item.id, 'description', e.target.value)}
                    className="col-span-3"
                    required
                  />
                  <Input
                    placeholder="UOM"
                    value={item.unit_of_measure}
                    onChange={(e) => updateDraftItem(item.id, 'unit_of_measure', e.target.value)}
                    className="col-span-1"
                    required
                  />
                  <Input
                    type="number"
                    step="0.001"
                    placeholder="Qty"
                    value={item.return_qty}
                    onChange={(e) => updateDraftItem(item.id, 'return_qty', e.target.value)}
                    className="col-span-2"
                    required
                  />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Unit Price"
                    value={item.unit_price}
                    onChange={(e) => updateDraftItem(item.id, 'unit_price', e.target.value)}
                    className="col-span-2"
                    required
                  />
                  <Input
                    placeholder="Reason Code"
                    value={item.reason_code}
                    onChange={(e) => updateDraftItem(item.id, 'reason_code', e.target.value)}
                    className="col-span-1"
                  />
                  <div className="col-span-1 flex justify-end">
                    {draftItems.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={`Remove return item ${idx + 1}`}
                        onClick={() => setDraftItems((prev) => prev.filter((row) => row.id !== item.id))}
                      >
                        <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                      </Button>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-12 gap-2">
                  <Input
                    placeholder="GRN Item ID (Optional)"
                    value={item.grn_item_id}
                    onChange={(e) => updateDraftItem(item.id, 'grn_item_id', e.target.value)}
                    className="col-span-3"
                  />
                  <Input
                    placeholder="PO Item ID (Optional)"
                    value={item.po_item_id}
                    onChange={(e) => updateDraftItem(item.id, 'po_item_id', e.target.value)}
                    className="col-span-3"
                  />
                  <Input
                    placeholder="Reason Description"
                    value={item.reason_description}
                    onChange={(e) => updateDraftItem(item.id, 'reason_description', e.target.value)}
                    className="col-span-6"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={createReturn.isPending}>Create Return</Button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      {viewingReturn && (
        <Modal
          isOpen={Boolean(viewingReturn)}
          onClose={() => setViewingId(null)}
          title={`Purchase Return ${viewingReturn.return_number}`}
          size="lg"
        >
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[var(--color-bg-tertiary)] text-xs">
              <div>
                <span className="text-[var(--color-text-muted)] block">Status</span>
                <StatusBadge status={viewingReturn.status?.toLowerCase().replace('_', '-') || 'draft'} />
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Return Type</span>
                <span className="font-medium">{viewingReturn.return_type}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Return Date</span>
                <span>{viewingReturn.return_date ? formatDate(viewingReturn.return_date) : '-'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Supplier</span>
                <span className="font-mono">{viewingReturn.supplier_id}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Expected / Actual Credit</span>
                <span className="font-mono font-semibold">
                  {viewingReturn.expected_credit_amount?.toLocaleString() ?? 0}
                  {viewingReturn.actual_credit_amount != null
                    ? ` / ${viewingReturn.actual_credit_amount.toLocaleString()}`
                    : ''}
                </span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Carrier / Tracking</span>
                <span>
                  {viewingReturn.carrier || '-'}
                  {viewingReturn.tracking_number ? ` · ${viewingReturn.tracking_number}` : ''}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2">
                Returned Items ({viewingReturn.items?.length ?? 0})
              </h4>
              {viewingReturn.items && viewingReturn.items.length > 0 ? (
                <div className="overflow-x-auto border border-[var(--color-border)] rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--color-bg-tertiary)]">
                      <tr>
                        <th className="px-3 py-2 text-left">Material</th>
                        <th className="px-3 py-2 text-left">Description</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-left">UOM</th>
                        <th className="px-3 py-2 text-right">Unit Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {viewingReturn.items.map((item, idx) => (
                        <tr key={item.id ?? `${item.material_code}-${idx}`}>
                          <td className="px-3 py-2 font-mono">{item.material_code}</td>
                          <td className="px-3 py-2">{item.description}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.return_qty}</td>
                          <td className="px-3 py-2">{item.unit_of_measure}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.unit_price}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[var(--color-text-muted)]">No line items recorded on this return.</p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Status Update Modal */}
      {updatingId && (
        <Modal isOpen={!!updatingId} onClose={() => setUpdatingId(null)} title="Update Return Status">
          <div className="space-y-4">
            <p>
              Change return status to <strong>{newStatus.replace('_', ' ')}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setUpdatingId(null)}>Cancel</Button>
              <Button
                variant="primary"
                onClick={() => {
                  void handleUpdateStatus(updatingId, newStatus);
                  setUpdatingId(null);
                }}
              >
                Confirm
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
