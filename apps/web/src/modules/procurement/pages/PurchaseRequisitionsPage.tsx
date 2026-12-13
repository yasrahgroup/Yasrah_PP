import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, ChevronDown, ChevronUp, Eye, Trash2 } from 'lucide-react';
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
  useCreatePurchaseRequisition,
  usePurchaseRequisitions,
  useSubmitPurchaseRequisition,
  useApprovePurchaseRequisition,
  useRejectPurchaseRequisition,
} from '../queries/useProcurementQueries';

interface RequisitionItemDraft {
  id: string;
  material_code: string;
  description: string;
  unit_of_measure: string;
  requested_qty: string;
  estimated_unit_price: string;
  notes: string;
}

const createEmptyPrItem = (): RequisitionItemDraft => ({
  id: crypto.randomUUID(),
  material_code: '',
  description: '',
  unit_of_measure: 'SQM',
  requested_qty: '',
  estimated_unit_price: '',
  notes: '',
});

export function PurchaseRequisitionsPage() {
  const toast = useAppToast();
  const { user } = useAuth();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [draftItems, setDraftItems] = useState<RequisitionItemDraft[]>([createEmptyPrItem()]);

  const requisitionsQuery = usePurchaseRequisitions(canView);
  const createPr = useCreatePurchaseRequisition();
  const submitPr = useSubmitPurchaseRequisition();
  const approvePr = useApprovePurchaseRequisition();
  const rejectPr = useRejectPurchaseRequisition();

  const requisitions = useMemo(() => {
    let filtered = requisitionsQuery.data ?? [];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (r) =>
          r.pr_number?.toLowerCase().includes(term) ||
          r.department?.toLowerCase().includes(term) ||
          r.items?.some((i: { material_code?: string }) => i.material_code?.toLowerCase().includes(term))
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((r) => r.status === statusFilter);
    }
    return filtered;
  }, [requisitionsQuery.data, searchTerm, statusFilter]);

  const viewingPr = useMemo(
    () => (viewingId ? (requisitionsQuery.data ?? []).find((r) => r.id === viewingId) ?? null : null),
    [requisitionsQuery.data, viewingId]
  );

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <FileText className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access Purchase Requisitions.</span>
        </div>
      </div>
    );
  }

  const isLoading = requisitionsQuery.isLoading;
  const error = requisitionsQuery.error;

  const handleRefresh = () => {
    void requisitionsQuery.refetch();
  };

  const handleSubmit = async (id: string) => {
    try {
      const updated = await submitPr.mutateAsync(id);
      toast.success('Requisition Submitted', `${updated.pr_number} submitted for approval`);
    } catch (err) {
      toast.error('Submit Failed', getApiErrorMessage(err, 'Could not submit requisition'));
    }
  };

  const handleApprove = async (id: string) => {
    try {
      const updated = await approvePr.mutateAsync(id);
      toast.success('Requisition Approved', `${updated.pr_number} approved`);
    } catch (err) {
      toast.error('Approval Failed', getApiErrorMessage(err, 'Could not approve requisition'));
    }
  };

  const handleReject = async (id: string) => {
    try {
      const updated = await rejectPr.mutateAsync({ id });
      toast.success('Requisition Rejected', `${updated.pr_number} rejected`);
    } catch (err) {
      toast.error('Rejection Failed', getApiErrorMessage(err, 'Could not reject requisition'));
    }
  };

  const updateDraftItem = (id: string, field: keyof RequisitionItemDraft, value: string) => {
    setDraftItems((prev) => prev.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const items = draftItems
      .filter((item) => item.material_code.trim())
      .map((item) => ({
        material_code: item.material_code.trim(),
        description: item.description.trim(),
        unit_of_measure: item.unit_of_measure.trim() || 'SQM',
        requested_qty: parseFloat(item.requested_qty) || 0,
        estimated_unit_price: parseFloat(item.estimated_unit_price) || 0,
        notes: item.notes.trim() || undefined,
      }));

    if (items.length === 0) {
      toast.error('Validation Failed', 'Add at least one requisition item');
      return;
    }

    try {
      await createPr.mutateAsync({
        requested_by: (formData.get('requested_by') as string) || user?.id || '',
        department: formData.get('department') as string,
        priority: formData.get('priority') as string,
        required_date: (formData.get('required_date') as string) || undefined,
        notes: formData.get('notes') as string,
        items,
      });
      toast.success('Requisition Created', 'Purchase requisition created successfully');
      setDraftItems([createEmptyPrItem()]);
      setModalOpen(false);
      handleRefresh();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create requisition'));
    }
  };

  const statuses = ['ALL', 'DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED', 'CONVERTED', 'CANCELLED'];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Purchase Requisitions</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Manage material purchase requisitions from draft to approval.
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
                setDraftItems([createEmptyPrItem()]);
                setModalOpen(true);
              }}
            >
              New Requisition
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <Input
            placeholder="Search requisitions..."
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
          Failed to load requisitions: {getApiErrorMessage(error, 'Unknown error')}
        </div>
      ) : requisitions.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-text-muted)]">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-sm">No purchase requisitions found</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-bg-tertiary)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">PR Number</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Department</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Priority</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Required Date</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Items</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Status</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {requisitions.map((pr) => (
                  <tr key={pr.id} className="hover:bg-[var(--color-bg-tertiary)]">
                    <td className="px-4 py-3 font-mono text-[var(--color-text-primary)]">{pr.pr_number}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{pr.department || '-'}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={pr.priority?.toLowerCase() || 'normal'} />
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {pr.required_date ? formatDate(pr.required_date) : '-'}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{pr.items?.length || 0}</td>
                    <td className="px-4 py-3">
                      <StatusBadge status={pr.status?.toLowerCase() || 'draft'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`View requisition ${pr.pr_number}`}
                          onClick={() => setViewingId(pr.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && pr.status === 'DRAFT' && (
                          <Button variant="ghost" size="sm" onClick={() => void handleSubmit(pr.id)}>
                            <ChevronUp className="w-3.5 h-3.5" />
                          </Button>
                        )}
                        {canManage && pr.status === 'SUBMITTED' && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleApprove(pr.id)}
                              leftIcon={<ChevronUp className="w-3.5 h-3.5" />}
                            >
                              Approve
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => void handleReject(pr.id)}
                              className="text-[var(--color-status-error-text)]"
                            >
                              <ChevronDown className="w-3.5 h-3.5" />
                            </Button>
                          </>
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
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Purchase Requisition" size="xl">
        <form onSubmit={handleCreate} className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Requested By *</label>
              <Input name="requested_by" required defaultValue={user?.id ?? ''} placeholder="User UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Department</label>
              <Input name="department" placeholder="Department name" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Priority *</label>
              <select
                name="priority"
                defaultValue="NORMAL"
                className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm"
                required
              >
                <option value="LOW">Low</option>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Required Date</label>
              <Input type="date" name="required_date" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Notes</label>
            <textarea name="notes" rows={2} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[var(--color-text-primary)]">Requisition Items ({draftItems.length})</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setDraftItems((prev) => [...prev, createEmptyPrItem()])}
              >
                Add Item
              </Button>
            </div>

            {draftItems.map((item, idx) => (
              <div key={item.id} className="grid grid-cols-12 gap-2 items-center p-2 rounded-lg border border-[var(--color-border)]">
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
                  value={item.requested_qty}
                  onChange={(e) => updateDraftItem(item.id, 'requested_qty', e.target.value)}
                  className="col-span-2"
                  required
                />
                <Input
                  type="number"
                  step="0.01"
                  placeholder="Est. Price"
                  value={item.estimated_unit_price}
                  onChange={(e) => updateDraftItem(item.id, 'estimated_unit_price', e.target.value)}
                  className="col-span-2"
                />
                <Input
                  placeholder="Notes"
                  value={item.notes}
                  onChange={(e) => updateDraftItem(item.id, 'notes', e.target.value)}
                  className="col-span-1"
                />
                <div className="col-span-1 flex justify-end">
                  {draftItems.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove requisition line ${idx + 1}`}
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
            <Button type="submit" variant="primary" disabled={createPr.isPending}>Create Requisition</Button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      {viewingPr && (
        <Modal
          isOpen={Boolean(viewingPr)}
          onClose={() => setViewingId(null)}
          title={`Requisition ${viewingPr.pr_number}`}
          size="lg"
        >
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[var(--color-bg-tertiary)] text-xs">
              <div>
                <span className="text-[var(--color-text-muted)] block">Status</span>
                <StatusBadge status={viewingPr.status?.toLowerCase() || 'draft'} />
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Priority</span>
                <StatusBadge status={viewingPr.priority?.toLowerCase() || 'normal'} />
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Department</span>
                <span>{viewingPr.department || '-'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Required Date</span>
                <span>{viewingPr.required_date ? formatDate(viewingPr.required_date) : '-'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Created</span>
                <span>{viewingPr.created_at ? formatDate(viewingPr.created_at) : '-'}</span>
              </div>
            </div>

            {viewingPr.notes && (
              <div className="text-xs">
                <span className="text-[var(--color-text-muted)] block mb-1">Notes</span>
                <p className="p-2.5 rounded-lg border border-[var(--color-border)]">{viewingPr.notes}</p>
              </div>
            )}

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2">
                Requested Items ({viewingPr.items?.length ?? 0})
              </h4>
              {viewingPr.items && viewingPr.items.length > 0 ? (
                <div className="overflow-x-auto border border-[var(--color-border)] rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--color-bg-tertiary)]">
                      <tr>
                        <th className="px-3 py-2 text-left">Material</th>
                        <th className="px-3 py-2 text-left">Description</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-left">UOM</th>
                        <th className="px-3 py-2 text-right">Est. Unit Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {viewingPr.items.map((item, idx) => (
                        <tr key={item.id ?? `${item.material_code}-${idx}`}>
                          <td className="px-3 py-2 font-mono">{item.material_code}</td>
                          <td className="px-3 py-2">{item.description}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.requested_qty}</td>
                          <td className="px-3 py-2">{item.unit_of_measure}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.estimated_unit_price ?? '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[var(--color-text-muted)]">No line items recorded on this requisition.</p>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
