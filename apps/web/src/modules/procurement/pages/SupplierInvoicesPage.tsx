import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, CreditCard, AlertTriangle } from 'lucide-react';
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
  useCreateSupplierInvoice,
  useSupplierInvoices,
  useUpdateInvoiceStatus,
} from '../queries/useProcurementQueries';
import type { SupplierInvoiceStatus } from '../types/procurement.types';

export function SupplierInvoicesPage() {
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [matchFilter, setMatchFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [newStatus, setNewStatus] = useState<SupplierInvoiceStatus>('PENDING');

  const invoicesQuery = useSupplierInvoices(canView);
  const createInvoice = useCreateSupplierInvoice();
  const updateInvoiceStatus = useUpdateInvoiceStatus();

  const invoices = useMemo(() => {
    let filtered = invoicesQuery.data ?? [];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (inv) =>
          inv.invoice_number?.toLowerCase().includes(term) ||
          inv.notes?.toLowerCase().includes(term)
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((inv) => inv.status === statusFilter);
    }
    if (matchFilter !== 'ALL') {
      filtered = filtered.filter((inv) => inv.match_status === matchFilter);
    }
    return filtered;
  }, [invoicesQuery.data, searchTerm, statusFilter, matchFilter]);

  const viewingInvoice = useMemo(
    () => (invoicesQuery.data ?? []).find((inv) => inv.id === viewingId) ?? null,
    [invoicesQuery.data, viewingId]
  );

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <FileText className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access Supplier Invoices.</span>
        </div>
      </div>
    );
  }

  const isLoading = invoicesQuery.isLoading;
  const error = invoicesQuery.error;

  const handleRefresh = () => {
    void invoicesQuery.refetch();
  };

  const handleUpdateStatus = async (id: string, status: SupplierInvoiceStatus) => {
    try {
      const updated = await updateInvoiceStatus.mutateAsync({ id, status });
      toast.success('Invoice Updated', `${updated.invoice_number} status changed to ${status}`);
    } catch (err) {
      toast.error('Update Failed', getApiErrorMessage(err, 'Could not update invoice status'));
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createInvoice.mutateAsync({
        invoice_number: formData.get('invoice_number') as string,
        supplier_id: formData.get('supplier_id') as string,
        purchase_order_id: formData.get('purchase_order_id') as string || undefined,
        grn_id: formData.get('grn_id') as string || undefined,
        invoice_date: formData.get('invoice_date') as string,
        due_date: formData.get('due_date') as string || undefined,
        currency_code: formData.get('currency_code') as string,
        total_amount: parseFloat(formData.get('total_amount') as string),
        tax_amount: parseFloat(formData.get('tax_amount') as string) || 0,
        notes: formData.get('notes') as string,
      });
      toast.success('Invoice Created', 'Supplier invoice created successfully');
      setModalOpen(false);
      handleRefresh();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create invoice'));
    }
  };

  const statuses = ['ALL', 'PENDING', 'MATCHED', 'DISPUTED', 'APPROVED', 'PAID', 'CANCELLED'];
  const matchStatuses = ['ALL', 'UNMATCHED', 'TWO_WAY_MATCH', 'THREE_WAY_MATCH', 'EXCEPTION'];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Supplier Invoices</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Track supplier invoices and 3-way matching against POs and GRNs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
          {canManage && (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              New Invoice
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <Input
            placeholder="Search invoices..."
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
        <select
          value={matchFilter}
          onChange={(e) => setMatchFilter(e.target.value)}
          className="px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm text-[var(--color-text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
        >
          {matchStatuses.map((s) => (
            <option key={s} value={s}>
              {s.replace('_', ' ')}
            </option>
          ))}
        </select>
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} columns={8} />
      ) : error ? (
        <div className="rounded-xl border border-[var(--color-status-error-border)] bg-[var(--color-status-error-bg)] p-6 text-sm text-[var(--color-status-error-text)]">
          Failed to load invoices: {getApiErrorMessage(error, 'Unknown error')}
        </div>
      ) : invoices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-text-muted)]">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-sm">No supplier invoices found</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-bg-tertiary)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Invoice #</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Supplier</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">PO / GRN</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Amount</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Invoice Date</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Match</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-[var(--color-bg-tertiary)]">
                    <td className="px-4 py-3 font-mono text-[var(--color-text-primary)]">{inv.invoice_number}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{inv.supplier_id}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)] text-xs">
                      {inv.purchase_order_id && <div>PO: {inv.purchase_order_id.slice(0,8)}...</div>}
                      {inv.grn_id && <div>GRN: {inv.grn_id.slice(0,8)}...</div>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--color-text-primary)]">
                      {inv.currency_code} {inv.total_amount?.toLocaleString() || '0'}
                      {inv.tax_amount && inv.tax_amount > 0 && (
                        <span className="text-[var(--color-text-muted)] text-xs"> (+tax {inv.tax_amount})</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {inv.invoice_date ? formatDate(inv.invoice_date) : '-'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.status?.toLowerCase().replace('_', '-') || 'pending'} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={inv.match_status || 'UNMATCHED'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`View invoice ${inv.invoice_number}`}
                          onClick={() => setViewingId(inv.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && inv.status !== 'PAID' && inv.status !== 'CANCELLED' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => { setUpdatingId(inv.id); setNewStatus(
                              inv.status === 'PENDING' ? 'MATCHED' :
                              inv.status === 'MATCHED' ? 'APPROVED' : 'PAID'
                            ); }}
                            leftIcon={inv.match_status === 'UNMATCHED' ? <AlertTriangle className="w-3.5 h-3.5" /> : <CreditCard className="w-3.5 h-3.5" />}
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
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Supplier Invoice">
        <form onSubmit={handleCreate} className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Invoice Number *</label>
              <Input name="invoice_number" required placeholder="INV-2024-001" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Supplier ID *</label>
              <Input name="supplier_id" required placeholder="Supplier UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">PO ID (Optional)</label>
              <Input name="purchase_order_id" placeholder="PO UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">GRN ID (Optional)</label>
              <Input name="grn_id" placeholder="GRN UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Invoice Date *</label>
              <Input type="date" name="invoice_date" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Due Date</label>
              <Input type="date" name="due_date" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Currency *</label>
              <Input name="currency_code" defaultValue="USD" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Total Amount *</label>
              <Input type="number" step="0.01" name="total_amount" required placeholder="0.00" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Tax Amount</label>
              <Input type="number" step="0.01" name="tax_amount" defaultValue="0" placeholder="0.00" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Notes</label>
            <textarea name="notes" rows={3} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Invoice</Button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      {viewingId && (
        <Modal isOpen={!!viewingId} onClose={() => setViewingId(null)} title="Invoice Details" size="lg">
          {viewingInvoice ? (
            <div className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Invoice Number</div>
                  <div className="font-mono font-semibold text-[var(--color-text-primary)]">{viewingInvoice.invoice_number}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Supplier ID</div>
                  <div className="font-mono text-xs text-[var(--color-text-primary)] break-all">{viewingInvoice.supplier_id}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Status</div>
                  <div className="mt-1">
                    <StatusBadge status={viewingInvoice.status?.toLowerCase().replace('_', '-') || 'pending'} />
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">3-Way Match Status</div>
                  <div className="mt-1">
                    <StatusBadge status={viewingInvoice.match_status || 'UNMATCHED'} />
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Purchase Order</div>
                  <div className="font-mono text-xs text-[var(--color-text-primary)] break-all">
                    {viewingInvoice.purchase_order_id || 'Not linked'}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Goods Receipt (GRN)</div>
                  <div className="font-mono text-xs text-[var(--color-text-primary)] break-all">
                    {viewingInvoice.grn_id || 'Not linked'}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Invoice Date / Due Date</div>
                  <div className="text-[var(--color-text-primary)]">
                    {viewingInvoice.invoice_date ? formatDate(viewingInvoice.invoice_date) : '-'}
                    {viewingInvoice.due_date ? ` -> ${formatDate(viewingInvoice.due_date)}` : ''}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Total Amount (Tax)</div>
                  <div className="font-mono font-semibold text-[var(--color-text-primary)]">
                    {viewingInvoice.currency_code} {viewingInvoice.total_amount?.toLocaleString() || '0'}
                    {viewingInvoice.tax_amount ? ` (Tax: ${viewingInvoice.tax_amount.toLocaleString()})` : ''}
                  </div>
                </div>
              </div>

              {viewingInvoice.notes && (
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)] mb-1">Notes</div>
                  <div className="text-[var(--color-text-secondary)] whitespace-pre-wrap">{viewingInvoice.notes}</div>
                </div>
              )}

              <div className="flex justify-end border-t border-[var(--color-border)] pt-3">
                <Button variant="secondary" onClick={() => setViewingId(null)}>Close</Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--color-text-muted)]">Invoice record not found.</p>
          )}
        </Modal>
      )}

      {/* Status Update Modal */}
      {updatingId && (
        <Modal isOpen={!!updatingId}
          onClose={() => setUpdatingId(null)}
          title="Update Invoice Status"
        >
          <div className="space-y-4">
            <p>Change invoice status to <strong>{newStatus}</strong>?</p>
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
