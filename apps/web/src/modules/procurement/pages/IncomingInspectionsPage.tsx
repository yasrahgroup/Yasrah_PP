import { useMemo, useState } from 'react';
import { FileText, Plus, RefreshCw, Search, Eye, CheckCircle, XCircle } from 'lucide-react';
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
  useCreateIncomingInspection,
  useIncomingInspections,
  useCompleteIncomingInspection,
} from '../queries/useProcurementQueries';
import type { InspectionStatus } from '../types/procurement.types';

export function IncomingInspectionsPage() {
  const toast = useAppToast();
  const { user } = useAuth();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [completeStatus, setCompleteStatus] = useState<InspectionStatus>('PASSED');

  const inspectionsQuery = useIncomingInspections(canView);
  const createInspection = useCreateIncomingInspection();
  const completeInspection = useCompleteIncomingInspection();

  const inspections = useMemo(() => {
    let filtered = inspectionsQuery.data ?? [];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (i) =>
          i.inspection_number?.toLowerCase().includes(term) ||
          i.defect_codes?.toLowerCase().includes(term)
      );
    }
    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.status === statusFilter);
    }
    return filtered;
  }, [inspectionsQuery.data, searchTerm, statusFilter]);

  const viewingInspection = useMemo(
    () => (inspectionsQuery.data ?? []).find((item) => item.id === viewingId) ?? null,
    [inspectionsQuery.data, viewingId]
  );

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <FileText className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access Incoming Inspections.</span>
        </div>
      </div>
    );
  }

  const isLoading = inspectionsQuery.isLoading;
  const error = inspectionsQuery.error;

  const handleRefresh = () => {
    void inspectionsQuery.refetch();
  };

  const handleComplete = async (id: string, status: InspectionStatus) => {
    try {
      const updated = await completeInspection.mutateAsync({ id, status });
      toast.success('Inspection Completed', `${updated.inspection_number} marked as ${status}`);
    } catch (err) {
      toast.error('Complete Failed', getApiErrorMessage(err, 'Could not complete inspection'));
    }
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createInspection.mutateAsync({
        grn_id: formData.get('grn_id') as string,
        grn_item_id: formData.get('grn_item_id') as string,
        inspected_by: (formData.get('inspected_by') as string) || user?.id || '',
        sampled_qty: parseFloat(formData.get('sampled_qty') as string),
        passed_qty: parseFloat(formData.get('passed_qty') as string) || 0,
        failed_qty: parseFloat(formData.get('failed_qty') as string) || 0,
        defect_codes: formData.get('defect_codes') as string,
        remarks: formData.get('remarks') as string,
        requires_rework: formData.get('requires_rework') === 'on',
      });
      toast.success('Inspection Created', 'Incoming inspection created successfully');
      setModalOpen(false);
      handleRefresh();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create inspection'));
    }
  };

  const statuses = ['ALL', 'PENDING', 'IN_PROGRESS', 'PASSED', 'FAILED', 'CONDITIONAL'];

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Incoming Inspections</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Manage quality inspections for received materials.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
          {canManage && (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              New Inspection
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
          <Input
            placeholder="Search inspections..."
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
          Failed to load inspections: {getApiErrorMessage(error, 'Unknown error')}
        </div>
      ) : inspections.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-text-muted)]">
          <FileText className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-sm">No incoming inspections found</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-bg-tertiary)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Inspection #</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">GRN Reference</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Inspected By</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Date</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Sampled / Passed / Failed</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Status</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {inspections.map((insp) => (
                  <tr key={insp.id} className="hover:bg-[var(--color-bg-tertiary)]">
                    <td className="px-4 py-3 font-mono text-[var(--color-text-primary)]">{insp.inspection_number}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{insp.grn_id}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">{insp.inspected_by}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {insp.inspected_at ? formatDate(insp.inspected_at) : '-'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-[var(--color-text-secondary)]">
                      {insp.sampled_qty} / {insp.passed_qty} / {insp.failed_qty}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={insp.status?.toLowerCase() || 'pending'} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`View inspection ${insp.inspection_number}`}
                          onClick={() => setViewingId(insp.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                        {canManage && (insp.status === 'PENDING' || insp.status === 'IN_PROGRESS') && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => { setCompletingId(insp.id); setCompleteStatus('PASSED'); }}
                              leftIcon={<CheckCircle className="w-3.5 h-3.5" />}
                              className="text-[var(--color-status-success-text)]"
                            >
                              Pass
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => { setCompletingId(insp.id); setCompleteStatus('FAILED'); }}
                              leftIcon={<XCircle className="w-3.5 h-3.5" />}
                              className="text-[var(--color-status-error-text)]"
                            >
                              Fail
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
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Incoming Inspection">
        <form onSubmit={handleCreate} className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">GRN ID *</label>
              <Input name="grn_id" required placeholder="GRN UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">GRN Item ID *</label>
              <Input name="grn_item_id" required placeholder="GRN Item UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Inspected By *</label>
              <Input name="inspected_by" required defaultValue={user?.id ?? ''} placeholder="User UUID" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Sampled Qty *</label>
              <Input type="number" step="0.001" name="sampled_qty" required placeholder="0.001" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Passed Qty</label>
              <Input type="number" step="0.001" name="passed_qty" defaultValue="0" placeholder="0.000" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Failed Qty</label>
              <Input type="number" step="0.001" name="failed_qty" defaultValue="0" placeholder="0.000" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Requires Rework</label>
              <div className="flex items-center gap-2">
                <input type="checkbox" name="requires_rework" className="rounded border-[var(--color-border)]" />
                <span className="text-sm text-[var(--color-text-secondary)]">Yes</span>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Defect Codes</label>
            <Input name="defect_codes" placeholder="Comma-separated defect codes" />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Remarks</label>
            <textarea name="remarks" rows={3} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" />
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Inspection</Button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      {viewingId && (
        <Modal isOpen={!!viewingId} onClose={() => setViewingId(null)} title="Inspection Details" size="lg">
          {viewingInspection ? (
            <div className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Inspection Number</div>
                  <div className="font-mono font-semibold text-[var(--color-text-primary)]">{viewingInspection.inspection_number}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Status</div>
                  <div className="mt-1">
                    <StatusBadge status={viewingInspection.status?.toLowerCase() || 'pending'} />
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">GRN ID</div>
                  <div className="font-mono text-xs text-[var(--color-text-primary)] break-all">{viewingInspection.grn_id}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">GRN Item ID</div>
                  <div className="font-mono text-xs text-[var(--color-text-primary)] break-all">{viewingInspection.grn_item_id}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Inspected By</div>
                  <div className="text-[var(--color-text-primary)]">{viewingInspection.inspected_by || '-'}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Inspected At</div>
                  <div className="text-[var(--color-text-primary)]">
                    {viewingInspection.inspected_at ? formatDate(viewingInspection.inspected_at) : '-'}
                  </div>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-[var(--color-border)] p-3 text-center">
                  <div className="text-xs text-[var(--color-text-muted)]">Sampled</div>
                  <div className="font-mono text-base font-semibold text-[var(--color-text-primary)]">{viewingInspection.sampled_qty}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3 text-center">
                  <div className="text-xs text-[var(--color-text-muted)]">Passed</div>
                  <div className="font-mono text-base font-semibold text-[var(--color-status-success-text)]">{viewingInspection.passed_qty}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3 text-center">
                  <div className="text-xs text-[var(--color-text-muted)]">Failed</div>
                  <div className="font-mono text-base font-semibold text-[var(--color-status-error-text)]">{viewingInspection.failed_qty}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3 text-center">
                  <div className="text-xs text-[var(--color-text-muted)]">Requires Rework</div>
                  <div className="font-semibold text-[var(--color-text-primary)]">{viewingInspection.requires_rework ? 'Yes' : 'No'}</div>
                </div>
              </div>

              {viewingInspection.defect_codes && (
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)] mb-1">Defect Codes</div>
                  <div className="font-mono text-xs text-[var(--color-text-primary)]">{viewingInspection.defect_codes}</div>
                </div>
              )}

              {viewingInspection.remarks && (
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)] mb-1">Remarks</div>
                  <div className="text-[var(--color-text-secondary)] whitespace-pre-wrap">{viewingInspection.remarks}</div>
                </div>
              )}

              <div className="flex justify-end border-t border-[var(--color-border)] pt-3">
                <Button variant="secondary" onClick={() => setViewingId(null)}>Close</Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--color-text-muted)]">Inspection record not found.</p>
          )}
        </Modal>
      )}

      {/* Complete Modal */}
      {completingId && (
        <Modal isOpen={!!completingId}
          onClose={() => setCompletingId(null)}
          title={`Mark Inspection as ${completeStatus}`}
        >
          <div className="space-y-4">
            <p>Mark this inspection as <strong>{completeStatus}</strong>?</p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setCompletingId(null)}>Cancel</Button>
              <Button
                variant={completeStatus === 'PASSED' ? 'primary' : 'danger'}
                onClick={() => { handleComplete(completingId!, completeStatus); setCompletingId(null); }}
              >
                Confirm {completeStatus}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
