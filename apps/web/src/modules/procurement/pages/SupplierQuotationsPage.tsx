import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, Check, X } from 'lucide-react';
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
  useCreateSupplierQuotation,
  useSupplierQuotations,
  useReviewSupplierQuotation,
} from '../queries/useProcurementQueries';

export function SupplierQuotationsPage() {
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');

  const quotationsQuery = useSupplierQuotations(canView);
  const createQuotation = useCreateSupplierQuotation();
  const reviewQuotation = useReviewSupplierQuotation();

  const quotations = useMemo(() => {
    let filtered = quotationsQuery.data ?? [];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (q) =>
          q.quotation_number?.toLowerCase().includes(term) ||
          q.items?.some((i: { material_code?: string }) => i.material_code?.toLowerCase().includes(term))
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((q) => q.status === statusFilter);
    }
    return filtered;
  }, [quotationsQuery.data, searchTerm, statusFilter]);

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <FileText className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access Supplier Quotations.</span>
        </div>
      </div>
    );
  }

  const isLoading = quotationsQuery.isLoading;
  const error = quotationsQuery.error;

  const handleRefresh = () => {
    void quotationsQuery.refetch();
  };

  const handleReview = async (id: string, status: 'ACCEPTED' | 'REJECTED') => {
    try {
      const updated = await reviewQuotation.mutateAsync({ id, status });
      toast.success('Quotation Reviewed', `${updated.quotation_number} marked as ${status}`);
    } catch (err) {
      toast.error('Review Failed', getApiErrorMessage(err, 'Could not review quotation'));
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    const items: Array<Record<string, unknown>> = [];
    let lineNumber = 1;
    while (formData.get(`material_code_${lineNumber}`)) {
      items.push({
        material_code: formData.get(`material_code_${lineNumber}`) as string,
        description: formData.get(`description_${lineNumber}`) as string,
        unit_of_measure: formData.get(`unit_of_measure_${lineNumber}`) as string,
        quoted_qty: parseFloat(formData.get(`quoted_qty_${lineNumber}`) as string),
        unit_price: parseFloat(formData.get(`unit_price_${lineNumber}`) as string),
        lead_time_days: parseInt(formData.get(`lead_time_days_${lineNumber}`) as string) || undefined,
      });
      lineNumber++;
    }

    try {
      await createQuotation.mutateAsync({
        supplier_id: formData.get('supplier_id') as string,
        requisition_id: formData.get('requisition_id') as string || undefined,
        currency_code: formData.get('currency_code') as string,
        valid_until: formData.get('valid_until') as string,
        terms_conditions: formData.get('terms_conditions') as string,
        items,
      });
      toast.success('Quotation Created', 'Supplier quotation created successfully');
      setModalOpen(false);
      handleRefresh();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create quotation'));
    }
  };

  const statuses = ['ALL', 'RECEIVED', 'UNDER_REVIEW', 'ACCEPTED', 'REJECTED', 'EXPIRED'];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Supplier Quotations</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Review and manage supplier quotations for material purchases.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
          {canManage && (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              New Quotation
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <Input
            placeholder="Search quotations..."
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
          Failed to load quotations: {getApiErrorMessage(error, 'Unknown error')}
        </div>
      ) : quotations.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-text-muted)]">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-sm">No supplier quotations found</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-bg-tertiary)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Quotation #</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Supplier</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Currency</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Total Amount</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Valid Until</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Status</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {quotations.map((q) => (
                  <tr key={q.id} className="hover:bg-[var(--color-bg-tertiary)]">
                    <td className="px-4 py-3 font-mono text-[var(--color-text-primary)]">{q.quotation_number}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{q.supplierId}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{q.currency_code}</td>
                    <td className="px-4 py-3 text-right text-[var(--color-text-primary)]">{q.total_amount?.toLocaleString() || '0'}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {q.valid_until ? formatDate(q.valid_until) : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={q.status?.toLowerCase() || 'received'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setViewingId(q.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && (q.status === 'RECEIVED' || q.status === 'UNDER_REVIEW') && (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => { setReviewingId(q.id); setReviewStatus('ACCEPTED'); }} leftIcon={<Check className="w-3.5 h-3.5" />} className="text-[var(--color-status-success-text)]">
                              Accept
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => { setReviewingId(q.id); setReviewStatus('REJECTED'); }} leftIcon={<X className="w-3.5 h-3.5" />} className="text-[var(--color-status-error-text)]">
                              Reject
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
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Supplier Quotation">
        <form onSubmit={handleCreate} className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Supplier ID *</label>
              <Input name="supplier_id" required placeholder="Supplier UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Requisition ID (Optional)</label>
              <Input name="requisition_id" placeholder="Requisition UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Currency *</label>
              <Input name="currency_code" defaultValue="USD" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Valid Until *</label>
              <Input type="date" name="valid_until" required />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Terms & Conditions</label>
            <textarea name="terms_conditions" rows={3} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="border-t border-[var(--color-border)] pt-4">
            <h3 className="text-sm font-medium text-[var(--color-text-primary)] mb-3">Items</h3>
            <div id="q-items">
              <div className="grid grid-cols-12 gap-2 mb-2">
                <Input placeholder="Material Code" name="material_code_1" className="col-span-2" required />
                <Input placeholder="Description" name="description_1" className="col-span-3" required />
                <Input placeholder="UOM" name="unit_of_measure_1" className="col-span-1" defaultValue="SQM" required />
                <Input type="number" step="0.001" placeholder="Qty" name="quoted_qty_1" className="col-span-2" required />
                <Input type="number" step="0.01" placeholder="Unit Price" name="unit_price_1" className="col-span-2" required />
                <Input type="number" placeholder="Lead Time (days)" name="lead_time_days_1" className="col-span-2" />
              </div>
            </div>
            <Button type="button" variant="secondary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => {
              const container = document.getElementById('q-items');
              const count = container?.children.length || 0;
              const newLine = count + 1;
              const div = document.createElement('div');
              div.className = 'grid grid-cols-12 gap-2 mb-2';
              div.innerHTML = `
                <input placeholder="Material Code" name="material_code_${newLine}" className="col-span-2" required />
                <input placeholder="Description" name="description_${newLine}" className="col-span-3" required />
                <input placeholder="UOM" name="unit_of_measure_${newLine}" className="col-span-1" defaultValue="SQM" required />
                <input type="number" step="0.001" placeholder="Qty" name="quoted_qty_${newLine}" className="col-span-2" required />
                <input type="number" step="0.01" placeholder="Unit Price" name="unit_price_${newLine}" className="col-span-2" required />
                <input type="number" placeholder="Lead Time (days)" name="lead_time_days_${newLine}" className="col-span-2" />
              `;
              container?.appendChild(div);
            }}>
              Add Item
            </Button>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Quotation</Button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      {viewingId && (
        <Modal isOpen={!!viewingId} onClose={() => setViewingId(null)} title="Quotation Details" size="lg">
          <div className="space-y-4">
            <p>Detail view for quotation {viewingId} - to be implemented</p>
          </div>
        </Modal>
      )}

      {/* Review Modal */}
      {reviewingId && (
        <Modal isOpen={!!reviewingId}
          onClose={() => setReviewingId(null)}
          title={`Mark Quotation as ${reviewStatus}`}
        >
          <div className="space-y-4">
            <p>Are you sure you want to mark this quotation as <strong>{reviewStatus}</strong>?</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReviewingId(null)}>Cancel</Button>
              <Button
                variant={reviewStatus === 'ACCEPTED' ? 'primary' : 'danger'}
                onClick={() => { handleReview(reviewingId!, reviewStatus); setReviewingId(null); }}
              >
                Confirm {reviewStatus}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
