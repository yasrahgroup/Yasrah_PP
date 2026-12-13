import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, Truck, Trash2 } from 'lucide-react';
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
  useCreateGoodsReceiptNote,
  useGoodsReceiptNotes,
  useUpdateGrnStatus,
} from '../queries/useProcurementQueries';
import type { GRNStatus } from '../types/procurement.types';

interface GrnItemDraft {
  id: string;
  purchase_order_item_id: string;
  material_code: string;
  received_qty: string;
  accepted_qty: string;
  rejected_qty: string;
  unit_of_measure: string;
  batch_no: string;
  notes: string;
}

const createEmptyGrnItem = (): GrnItemDraft => ({
  id: crypto.randomUUID(),
  purchase_order_item_id: '',
  material_code: '',
  received_qty: '',
  accepted_qty: '0',
  rejected_qty: '0',
  unit_of_measure: 'SQM',
  batch_no: '',
  notes: '',
});

export function GoodsReceiptNotesPage() {
  const toast = useAppToast();
  const { user } = useAuth();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<GRNStatus>('RECEIVED');
  const [draftItems, setDraftItems] = useState<GrnItemDraft[]>([createEmptyGrnItem()]);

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

  const viewingGrn = useMemo(
    () => (viewingId ? (grnsQuery.data ?? []).find((g) => g.id === viewingId) ?? null : null),
    [grnsQuery.data, viewingId]
  );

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

  const updateDraftItem = (id: string, field: keyof GrnItemDraft, value: string) => {
    setDraftItems((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const items = draftItems
      .filter((item) => item.material_code.trim())
      .map((item) => ({
        purchase_order_item_id: item.purchase_order_item_id.trim(),
        material_code: item.material_code.trim(),
        received_qty: parseFloat(item.received_qty) || 0,
        accepted_qty: parseFloat(item.accepted_qty) || 0,
        rejected_qty: parseFloat(item.rejected_qty) || 0,
        unit_of_measure: item.unit_of_measure.trim() || 'SQM',
        batch_no: item.batch_no.trim() || undefined,
        notes: item.notes.trim() || undefined,
      }));

    if (items.length === 0) {
      toast.error('Validation Failed', 'Add at least one received material item');
      return;
    }

    try {
      await createGrn.mutateAsync({
        purchase_order_id: formData.get('purchase_order_id') as string,
        supplier_id: formData.get('supplier_id') as string,
        warehouse_id: (formData.get('warehouse_id') as string) || undefined,
        received_by: (formData.get('received_by') as string) || user?.id || '',
        carrier: formData.get('carrier') as string,
        delivery_note_ref: formData.get('delivery_note_ref') as string,
        notes: formData.get('notes') as string,
        items,
      });
      toast.success('GRN Created', 'Goods receipt note created successfully');
      setDraftItems([createEmptyGrnItem()]);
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
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => {
                setDraftItems([createEmptyGrnItem()]);
                setModalOpen(true);
              }}
            >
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
                          aria-label={`View GRN ${grn.grn_number}`}
                          onClick={() => setViewingId(grn.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && grn.status !== 'CLOSED' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setUpdatingId(grn.id);
                              setNewStatus(
                                grn.status === 'RECEIVED'
                                  ? 'INSPECTION_PENDING'
                                  : grn.status === 'INSPECTION_PENDING'
                                    ? 'INSPECTION_COMPLETE'
                                    : 'CLOSED'
                              );
                            }}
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
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Goods Receipt Note" size="xl">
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
              <Input name="received_by" required defaultValue={user?.id ?? ''} placeholder="User UUID" />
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
            <textarea name="notes" rows={2} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[var(--color-text-primary)]">Received Items ({draftItems.length})</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setDraftItems((prev) => [...prev, createEmptyGrnItem()])}
              >
                Add Item
              </Button>
            </div>

            {draftItems.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center p-2 rounded-lg border border-[var(--color-border)]">
                <Input
                  placeholder="PO Item ID"
                  value={item.purchase_order_item_id}
                  onChange={(e) => updateDraftItem(item.id, 'purchase_order_item_id', e.target.value)}
                  className="col-span-2"
                  required
                />
                <Input
                  placeholder="Material Code"
                  value={item.material_code}
                  onChange={(e) => updateDraftItem(item.id, 'material_code', e.target.value)}
                  className="col-span-2"
                  required
                />
                <Input
                  type="number"
                  step="0.001"
                  placeholder="Recv Qty"
                  value={item.received_qty}
                  onChange={(e) => updateDraftItem(item.id, 'received_qty', e.target.value)}
                  className="col-span-2"
                  required
                />
                <Input
                  type="number"
                  step="0.001"
                  placeholder="Acc Qty"
                  value={item.accepted_qty}
                  onChange={(e) => updateDraftItem(item.id, 'accepted_qty', e.target.value)}
                  className="col-span-1"
                />
                <Input
                  type="number"
                  step="0.001"
                  placeholder="Rej Qty"
                  value={item.rejected_qty}
                  onChange={(e) => updateDraftItem(item.id, 'rejected_qty', e.target.value)}
                  className="col-span-1"
                />
                <Input
                  placeholder="UOM"
                  value={item.unit_of_measure}
                  onChange={(e) => updateDraftItem(item.id, 'unit_of_measure', e.target.value)}
                  className="col-span-1"
                  required
                />
                <Input
                  placeholder="Batch"
                  value={item.batch_no}
                  onChange={(e) => updateDraftItem(item.id, 'batch_no', e.target.value)}
                  className="col-span-2"
                />
                <div className="col-span-1 flex justify-end">
                  {draftItems.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove GRN line ${idx + 1}`}
                      onClick={() => setDraftItems((prev) => prev.filter((row) => row.id !== item.id))}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={createGrn.isPending}>Create GRN</Button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      {viewingGrn && (
        <Modal isOpen={Boolean(viewingGrn)} onClose={() => setViewingId(null)} title={`GRN ${viewingGrn.grn_number}`} size="lg">
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[var(--color-bg-tertiary)] text-xs">
              <div>
                <span className="text-[var(--color-text-muted)] block">Status</span>
                <StatusBadge status={viewingGrn.status?.toLowerCase().replace('_', '-') || 'received'} />
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Purchase Order</span>
                <span className="font-mono font-medium">{viewingGrn.purchase_order_id}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Supplier</span>
                <span className="font-mono font-medium">{viewingGrn.supplier_id}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Warehouse</span>
                <span className="font-mono">{viewingGrn.warehouse_id || 'Default'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Carrier / Delivery Ref</span>
                <span>{viewingGrn.carrier || '-'} {viewingGrn.delivery_note_ref ? `(${viewingGrn.delivery_note_ref})` : ''}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Received At</span>
                <span>{viewingGrn.received_at ? formatDate(viewingGrn.received_at) : '-'}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2">
                Line Items ({viewingGrn.items?.length ?? 0})
              </h4>
              {viewingGrn.items && viewingGrn.items.length > 0 ? (
                <div className="overflow-x-auto border border-[var(--color-border)] rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--color-bg-tertiary)]">
                      <tr>
                        <th className="px-3 py-2 text-left">Material</th>
                        <th className="px-3 py-2 text-right">Received</th>
                        <th className="px-3 py-2 text-right">Accepted</th>
                        <th className="px-3 py-2 text-right">Rejected</th>
                        <th className="px-3 py-2 text-left">UOM</th>
                        <th className="px-3 py-2 text-left">Batch</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {viewingGrn.items.map((item, index) => (
                        <tr key={item.id ?? `${item.material_code}-${index}`}>
                          <td className="px-3 py-2 font-mono">{item.material_code}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.received_qty}</td>
                          <td className="px-3 py-2 text-right font-mono text-emerald-600">{item.accepted_qty}</td>
                          <td className="px-3 py-2 text-right font-mono text-rose-600">{item.rejected_qty}</td>
                          <td className="px-3 py-2">{item.unit_of_measure}</td>
                          <td className="px-3 py-2 font-mono">{item.batch_no || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[var(--color-text-muted)]">No line items recorded on this GRN.</p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Status Update Modal */}
      {updatingId && (
        <Modal isOpen={!!updatingId} onClose={() => setUpdatingId(null)} title="Update GRN Status">
          <div className="space-y-4">
            <p>
              Change GRN status to <strong>{newStatus}</strong>?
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
