import { useMemo, useState } from 'react';
import { Warehouse, Plus, RefreshCw, Search, Eye, MapPin } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { Input } from '../../../shared/components/ui/Input';
import { Modal } from '../../../shared/components/ui/Modal';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useProcurementPermissions } from '../hooks/useProcurementPermissions';
import {
  useCreateWarehouse,
  useWarehouses,
} from '../queries/useProcurementQueries';

export function WarehousesPage() {
  const toast = useAppToast();
  const { canView, canManage } = useProcurementPermissions();

  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [viewingId, setViewingId] = useState<string | null>(null);

  const warehousesQuery = useWarehouses(canView);
  const createWarehouse = useCreateWarehouse();

  const warehouses = useMemo(() => {
    let filtered = warehousesQuery.data ?? [];
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter(
        (w) =>
          w.code?.toLowerCase().includes(term) ||
          w.name?.toLowerCase().includes(term) ||
          w.address?.toLowerCase().includes(term)
      );
    }
    return filtered;
  }, [warehousesQuery.data, searchTerm]);

  const viewingWarehouse = useMemo(
    () => (warehousesQuery.data ?? []).find((w) => w.id === viewingId) ?? null,
    [warehousesQuery.data, viewingId]
  );

  if (!canView) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] p-6 text-sm text-[var(--color-status-warning-text)] flex items-center gap-3">
          <Warehouse className="w-5 h-5 flex-shrink-0" />
          <span>You do not have permission to access Warehouses.</span>
        </div>
      </div>
    );
  }

  const isLoading = warehousesQuery.isLoading;
  const error = warehousesQuery.error;

  const handleRefresh = () => {
    void warehousesQuery.refetch();
  };

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    try {
      await createWarehouse.mutateAsync({
        code: formData.get('code') as string,
        name: formData.get('name') as string,
        address: formData.get('address') as string,
        contact_person: formData.get('contact_person') as string,
        contact_phone: formData.get('contact_phone') as string,
        is_default: formData.get('is_default') === 'on',
      });
      toast.success('Warehouse Created', 'Warehouse created successfully');
      setModalOpen(false);
      handleRefresh();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create warehouse'));
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)]">Warehouses</h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Manage warehouse locations for inventory storage and goods receipt.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" size="sm" leftIcon={<RefreshCw className="w-3.5 h-3.5" />} onClick={handleRefresh}>
            Refresh
          </Button>
          {canManage && (
            <Button variant="primary" size="sm" leftIcon={<Plus className="w-3.5 h-3.5" />} onClick={() => setModalOpen(true)}>
              New Warehouse
            </Button>
          )}
        </div>
      </div>

      <div className="relative flex-1 max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--color-text-muted)]" />
        <Input
          placeholder="Search warehouses..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="pl-10"
        />
      </div>

      {isLoading ? (
        <TableSkeleton rows={5} columns={6} />
      ) : error ? (
        <div className="rounded-xl border border-[var(--color-status-error-border)] bg-[var(--color-status-error-bg)] p-6 text-sm text-[var(--color-status-error-text)]">
          Failed to load warehouses: {getApiErrorMessage(error, 'Unknown error')}
        </div>
      ) : warehouses.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--color-border)] p-12 text-center text-[var(--color-text-muted)]">
          <Warehouse className="w-12 h-12 mx-auto mb-4 opacity-50" />
          <p className="text-sm">No warehouses found</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--color-border)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[var(--color-bg-tertiary)]">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Code</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Name</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Address</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Contact</th>
                  <th className="px-4 py-3 text-left font-medium text-[var(--color-text-secondary)]">Default</th>
                  <th className="px-4 py-3 text-right font-medium text-[var(--color-text-secondary)]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {warehouses.map((w) => (
                  <tr key={w.id} className="hover:bg-[var(--color-bg-tertiary)]">
                    <td className="px-4 py-3 font-mono text-[var(--color-text-primary)]">{w.code}</td>
                    <td className="px-4 py-3 font-medium text-[var(--color-text-primary)]">{w.name}</td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)] max-w-xs truncate">
                      {w.address ? (
                        <div className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 flex-shrink-0" />
                          <span>{w.address}</span>
                        </div>
                      ) : '-'}
                    </td>
                    <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                      {w.contact_person && <div>{w.contact_person}</div>}
                      {w.contact_phone && <div className="text-xs text-[var(--color-text-muted)]">{w.contact_phone}</div>}
                    </td>
                    <td className="px-4 py-3">
                      {w.is_default && <StatusBadge status="ACTIVE" />}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={`View warehouse ${w.code}`}
                          onClick={() => setViewingId(w.id)}
                          disabled={!canView}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="New Warehouse">
        <form onSubmit={handleCreate} className="space-y-4 max-h-[70vh] overflow-y-auto">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Code *</label>
              <Input name="code" required placeholder="WH-001" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Name *</label>
              <Input name="name" required placeholder="Main Warehouse" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Contact Person</label>
              <Input name="contact_person" placeholder="John Doe" />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Contact Phone</label>
              <Input name="contact_phone" placeholder="+971 50 123 4567" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">Address</label>
              <textarea name="address" rows={3} className="w-full px-3 py-2 border border-[var(--color-border)] rounded-lg bg-[var(--color-bg-secondary)] text-sm" placeholder="Warehouse address" />
            </div>
            <div className="sm:col-span-2 flex items-center gap-2">
              <input type="checkbox" name="is_default" id="is_default" className="rounded border-[var(--color-border)]" />
              <label htmlFor="is_default" className="text-sm text-[var(--color-text-secondary)]">
                Set as default warehouse
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-[var(--color-border)] pt-4">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Warehouse</Button>
          </div>
        </form>
      </Modal>

      {/* View Modal */}
      {viewingId && (
        <Modal isOpen={!!viewingId} onClose={() => setViewingId(null)} title="Warehouse Details" size="lg">
          {viewingWarehouse ? (
            <div className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Warehouse Code</div>
                  <div className="font-mono font-semibold text-[var(--color-text-primary)]">{viewingWarehouse.code}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Name</div>
                  <div className="font-semibold text-[var(--color-text-primary)]">{viewingWarehouse.name}</div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Status</div>
                  <div className="mt-1 flex items-center gap-2">
                    <StatusBadge status={viewingWarehouse.active !== false ? 'ACTIVE' : 'INACTIVE'} />
                    {viewingWarehouse.is_default && (
                      <span className="text-xs font-medium text-[var(--color-primary)]">Default Location</span>
                    )}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-text-muted)]">Contact</div>
                  <div className="text-[var(--color-text-primary)]">{viewingWarehouse.contact_person || '-'}</div>
                  {viewingWarehouse.contact_phone && (
                    <div className="text-xs text-[var(--color-text-muted)]">{viewingWarehouse.contact_phone}</div>
                  )}
                </div>
              </div>

              <div className="rounded-lg border border-[var(--color-border)] p-3">
                <div className="text-xs text-[var(--color-text-muted)] mb-1">Address</div>
                <div className="text-[var(--color-text-secondary)] whitespace-pre-wrap">
                  {viewingWarehouse.address || 'No address recorded'}
                </div>
              </div>

              <div className="flex justify-end border-t border-[var(--color-border)] pt-3">
                <Button variant="secondary" onClick={() => setViewingId(null)}>Close</Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[var(--color-text-muted)]">Warehouse record not found.</p>
          )}
        </Modal>
      )}
    </div>
  );
}
