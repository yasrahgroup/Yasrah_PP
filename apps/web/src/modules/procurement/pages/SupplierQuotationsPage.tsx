import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, Check, X, Trash2 } from 'lucide-react';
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

interface QuotationItemDraft {
  id: string;
  material_code: string;
  description: string;
  unit_of_measure: string;
  quoted_qty: string;
  unit_price: string;
  lead_time_days: string;
}

const createEmptyQuotationItem = (): QuotationItemDraft => ({
  id: crypto.randomUUID(),
  material_code: '',
  description: '',
  unit_of_measure: 'SQM',
  quoted_qty: '',
  unit_price: '',
  lead_time_days: '',
});

export function SupplierQuotationsPage() {
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [draftItems, setDraftItems] = useState<QuotationItemDraft[]>([createEmptyQuotationItem()]);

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

  const viewingQuotation = useMemo(
    () => (viewingId ? (quotationsQuery.data ?? []).find((q) => q.id === viewingId) ?? null : null),
    [quotationsQuery.data, viewingId]
  );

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

  const updateDraftItem = (id: string, field: keyof QuotationItemDraft, value: string) => {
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
        quoted_qty: parseFloat(item.quoted_qty) || 0,
        unit_price: parseFloat(item.unit_price) || 0,
        lead_time_days: item.lead_time_days ? parseInt(item.lead_time_days, 10) : undefined,
      }));

    if (items.length === 0) {
      toast.error('Validation Failed', 'Add at least one quoted item');
      return;
    }

    try {
      await createQuotation.mutateAsync({
        supplier_id: formData.get('supplier_id') as string,
        requisition_id: (formData.get('requisition_id') as string) || undefined,
        currency_code: formData.get('currency_code') as string,
        valid_until: formData.get('valid_until') as string,
        terms_conditions: formData.get('terms_conditions') as string,
        items,
      });
      toast.success('Quotation Created', 'Supplier quotation created successfully');
      setDraftItems([createEmptyQuotationItem()]);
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
            <Button
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-3.5 h-3.5" />}
              onClick={() => {
                setDraftItems([createEmptyQuotationItem()]);
                setModalOpen(true);
              }}
            >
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
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{q.supplier_id}</td>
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
                          aria-label={`View quotation ${q.quotation_number}`}
                          onClick={() => setViewingId(q.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && (q.status === 'RECEIVED' || q.status === 'UNDER_REVIEW') && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setReviewingId(q.id);
                                setReviewStatus('ACCEPTED');
                              }}
                              leftIcon={<Check className="w-3.5 h-3.5" />}
                              className="text-[var(--color-status-success-text)]"
                            >
                              Accept
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => {
                                setReviewingId(q.id);
                                setReviewStatus('REJECTED');
                              }}
                              leftIcon={<X className="w-3.5 h-3.5" />}
                              className="text-[var(--color-status-error-text)]"
                            >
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
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Supplier Quotation" size="xl">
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
              <Input name="currency_code" defaultValue="AED" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Valid Until *</label>
              <Input type="date" name="valid_until" required />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Terms & Conditions</label>
            <textarea name="terms_conditions" rows={2} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="border-t border-[var(--color-border)] pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-[var(--color-text-primary)]">Quoted Items ({draftItems.length})</h3>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                leftIcon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => setDraftItems((prev) => [...prev, createEmptyQuotationItem()])}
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
                  value={item.quoted_qty}
                  onChange={(e) => updateDraftItem(item.id, 'quoted_qty', e.target.value)}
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
                  type="number"
                  placeholder="Lead (d)"
                  value={item.lead_time_days}
                  onChange={(e) => updateDraftItem(item.id, 'lead_time_days', e.target.value)}
                  className="col-span-1"
                />
                <div className="col-span-1 flex justify-end">
                  {draftItems.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove quotation line ${idx + 1}`}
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
            <Button type="submit" variant="primary" disabled={createQuotation.isPending}>Create Quotation</Button>
          </div>
        </form>
      </Modal>

      {/* View Detail Modal */}
      {viewingQuotation && (
        <Modal
          isOpen={Boolean(viewingQuotation)}
          onClose={() => setViewingId(null)}
          title={`Quotation ${viewingQuotation.quotation_number}`}
          size="lg"
        >
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-lg bg-[var(--color-bg-tertiary)] text-xs">
              <div>
                <span className="text-[var(--color-text-muted)] block">Status</span>
                <StatusBadge status={viewingQuotation.status?.toLowerCase() || 'received'} />
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Supplier</span>
                <span className="font-mono">{viewingQuotation.supplier_id}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Requisition</span>
                <span className="font-mono">{viewingQuotation.requisition_id || '-'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Total Amount</span>
                <span className="font-mono font-semibold">
                  {viewingQuotation.currency_code} {viewingQuotation.total_amount?.toLocaleString() || '0'}
                </span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Valid Until</span>
                <span>{viewingQuotation.valid_until ? formatDate(viewingQuotation.valid_until) : '-'}</span>
              </div>
              <div>
                <span className="text-[var(--color-text-muted)] block">Received</span>
                <span>{viewingQuotation.received_at ? formatDate(viewingQuotation.received_at) : '-'}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[var(--color-text-secondary)] mb-2">
                Quoted Items ({viewingQuotation.items?.length ?? 0})
              </h4>
              {viewingQuotation.items && viewingQuotation.items.length > 0 ? (
                <div className="overflow-x-auto border border-[var(--color-border)] rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-[var(--color-bg-tertiary)]">
                      <tr>
                        <th className="px-3 py-2 text-left">Material</th>
                        <th className="px-3 py-2 text-left">Description</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-left">UOM</th>
                        <th className="px-3 py-2 text-right">Unit Price</th>
                        <th className="px-3 py-2 text-right">Lead (d)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)]">
                      {viewingQuotation.items.map((item, idx) => (
                        <tr key={item.id ?? `${item.material_code}-${idx}`}>
                          <td className="px-3 py-2 font-mono">{item.material_code}</td>
                          <td className="px-3 py-2">{item.description}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.quoted_qty}</td>
                          <td className="px-3 py-2">{item.unit_of_measure}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.unit_price}</td>
                          <td className="px-3 py-2 text-right font-mono">{item.lead_time_days ?? '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-xs text-[var(--color-text-muted)]">No line items recorded on this quotation.</p>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Review Modal */}
      {reviewingId && (
        <Modal
          isOpen={!!reviewingId}
          onClose={() => setReviewingId(null)}
          title={`Mark Quotation as ${reviewStatus}`}
        >
          <div className="space-y-4">
            <p>
              Are you sure you want to mark this quotation as <strong>{reviewStatus}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReviewingId(null)}>Cancel</Button>
              <Button
                variant={reviewStatus === 'ACCEPTED' ? 'primary' : 'danger'}
                onClick={() => {
                  void handleReview(reviewingId, reviewStatus);
                  setReviewingId(null);
                }}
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
