import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageOpen, Search, RefreshCw, AlertTriangle, ArrowUpRight, XCircle, QrCode } from 'lucide-react';
import { rawMaterialsApi, ordersApi, scansApi, workCentersApi, type StockAvailabilityItem } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { Badge } from '../../../shared/components/ui/Badge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { QRScanner, ManualQRInput } from '../../../shared/components/QRScanner';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useAppToast } from '../../../App';
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap';

export function MaterialIssuePage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [selectedOrderNo, setSelectedOrderNo] = useState('');
  const [selectedStation, setSelectedStation] = useState('');
  const [scannedToken, setScannedToken] = useState<string | null>(null);
  const [showQrGate, setShowQrGate] = useState(false);
  const [issueItem, setIssueItem] = useState<StockAvailabilityItem | null>(null);
  const [issueQty, setIssueQty] = useState<string>('1');
  const [issueNotes, setIssueNotes] = useState('');

  const modalRef = useFocusTrap(issueItem !== null, () => setIssueItem(null));

  const {
    data: availability,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ['raw-materials-availability', lowStockOnly],
    queryFn: () => rawMaterialsApi.getAvailability({ low_stock_only: lowStockOnly }),
  });

  const { data: ordersData } = useQuery({
    queryKey: ['orders-in-production-materials'],
    queryFn: () => ordersApi.list({ status: 'IN_PRODUCTION', page: 1, page_size: 25 }),
  });

  const { data: workCenters } = useQuery({
    queryKey: ['work-centers'],
    queryFn: () => workCentersApi.list(true),
  });

  const issueMutation = useMutation({
    mutationFn: async (payload: Parameters<typeof rawMaterialsApi.createMovement>[0]) => {
      const result = await rawMaterialsApi.createMovement(payload);
      if (scannedToken && selectedStation) {
        await scansApi.submit({
          qr_token: scannedToken,
          station_code: selectedStation,
          action: 'START',
          comments: `Material issue: ${payload.quantity} (${payload.notes || payload.reference_no || 'Issue'})`,
        }).catch(() => {
          // Do not roll back material movement if optional scan audit log fails
        });
      }
      return result;
    },
    onSuccess: () => {
      toast.success('Material Issued', 'Stock movement recorded');
      void queryClient.invalidateQueries({ queryKey: ['raw-materials-availability'] });
      setIssueItem(null);
      setIssueQty('1');
      setIssueNotes('');
    },
    onError: (err: unknown) => {
      toast.error('Issue Failed', getApiErrorMessage(err, 'Could not issue material'));
    },
  });

  const activeOrders = useMemo(() => ordersData?.items ?? [], [ordersData]);

  const filteredMaterials = useMemo(() => {
    const items = availability ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (m) =>
        m.material_code.toLowerCase().includes(q) ||
        m.material_name.toLowerCase().includes(q)
    );
  }, [availability, search]);

  const lowStockCount = useMemo(
    () => (availability ?? []).filter((m) => m.low_stock || m.reorder_needed).length,
    [availability]
  );

  const handleQrGateScan = async (token: string) => {
    setScannedToken(token);
    try {
      const lookup = await scansApi.lookup(token, selectedStation || undefined);
      if (lookup.order_no) setSelectedOrderNo(lookup.order_no);
      setShowQrGate(false);
      toast.success('Job Card Verified', lookup.job_card_no);
    } catch (err: unknown) {
      toast.error('Verification Failed', getApiErrorMessage(err, 'Could not verify QR token'));
    }
  };

  const handleIssueSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!issueItem) return;
    const qty = Number(issueQty);
    if (!qty || qty <= 0) {
      toast.warning('Invalid Quantity', 'Enter a positive quantity');
      return;
    }
    if (qty > issueItem.total_available) {
      toast.warning('Insufficient Stock', `Only ${issueItem.total_available} ${issueItem.unit_of_measure} available`);
      return;
    }

    issueMutation.mutate({
      material_id: issueItem.material_id,
      movement_type: 'ISSUE',
      quantity: qty,
      reference_type: selectedOrderNo ? 'PRODUCTION_ORDER' : undefined,
      reference_no: selectedOrderNo || undefined,
      notes: issueNotes.trim() || undefined,
    });
  };

  if (isLoading) {
    return <TableSkeleton rows={6} columns={7} />;
  }

  if (error) {
    return (
      <div className="card text-center py-10 space-y-3" role="alert">
        <p className="text-[var(--color-status-danger-text)]">
          {getApiErrorMessage(error, 'Could not load raw material availability')}
        </p>
        <Button type="button" variant="secondary" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--color-border-subtle)]">
        <div>
          <h1 className="text-display-md text-[var(--color-text-primary)]">Material Issue & Allocation</h1>
          <p className="text-caption text-[var(--color-text-muted)] mt-1">
            Raw glass sheets, spacer bars, and sealant stock levels.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {lowStockCount > 0 && (
            <Badge variant="warning" size="sm">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              {lowStockCount} Low Stock
            </Badge>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<QrCode className="w-3.5 h-3.5" />}
            onClick={() => setShowQrGate((prev) => !prev)}
          >
            {showQrGate ? 'Hide QR Gate' : 'Scan QR Gate'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void refetch()}
          >
            Refresh
          </Button>
        </div>
      </div>

      {showQrGate && (
        <div className="card p-4 space-y-3">
          <p className="text-body-sm font-medium text-[var(--color-text-primary)]">
            Scan job card QR to link material issues to the production audit trail
          </p>
          <QRScanner onScan={(t) => void handleQrGateScan(t)} />
          <ManualQRInput onScan={(t) => void handleQrGateScan(t)} />
        </div>
      )}

      <div className="card p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[var(--color-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search material code or name"
            className="input pl-9"
            aria-label="Search raw materials"
          />
        </div>

        <select
          value={selectedOrderNo}
          onChange={(e) => setSelectedOrderNo(e.target.value)}
          className="input lg:w-56"
          aria-label="Target production order"
        >
          <option value="">General Issue</option>
          {activeOrders.map((o) => (
            <option key={o.id} value={o.order_no}>
              {o.order_no} {o.job_card_no ? `(${o.job_card_no})` : ''}
            </option>
          ))}
        </select>

        <select
          value={selectedStation}
          onChange={(e) => setSelectedStation(e.target.value)}
          className="input lg:w-52"
          aria-label="Work station for audit scan"
        >
          <option value="">Station (Optional)</option>
          {(workCenters || []).filter((wc) => wc.active).map((wc) => (
            <option key={wc.id} value={wc.code}>
              {wc.code} - {wc.name}
            </option>
          ))}
        </select>

        <label className="flex items-center gap-2 text-body-sm font-medium text-[var(--color-text-secondary)] cursor-pointer select-none px-2">
          <input
            type="checkbox"
            checked={lowStockOnly}
            onChange={(e) => setLowStockOnly(e.target.checked)}
            className="rounded border-[var(--color-border-default)]"
          />
          Low stock only
        </label>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="p-4 border-b border-[var(--color-border-subtle)] flex items-center justify-between bg-[var(--color-bg-surface)]">
          <h2 className="text-heading-sm text-[var(--color-text-primary)] flex items-center gap-2">
            <PackageOpen className="w-4 h-4 text-[var(--color-brand-primary)]" aria-hidden="true" />
            Raw Materials ({filteredMaterials.length})
          </h2>
        </div>

        {filteredMaterials.length === 0 ? (
          <div className="py-12 text-center text-body-sm text-[var(--color-text-muted)]">
            No records found
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-body-sm">
              <thead className="bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] font-semibold uppercase text-overline tracking-wider border-b border-[var(--color-border-subtle)]">
                <tr>
                  <th className="py-3 px-4">Item Code</th>
                  <th className="py-3 px-4">Material</th>
                  <th className="py-3 px-4 text-right">On Hand</th>
                  <th className="py-3 px-4 text-right">Reserved</th>
                  <th className="py-3 px-4 text-right">Available</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-subtle)]">
                {filteredMaterials.map((m) => (
                  <tr key={m.material_id} className="hover:bg-[var(--color-bg-surface-hover)] transition-colors">
                    <td className="py-3 px-4 font-mono font-medium text-[var(--color-text-primary)]">
                      {m.material_code}
                    </td>
                    <td className="py-3 px-4 font-semibold text-[var(--color-text-primary)]">
                      {m.material_name}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[var(--color-text-secondary)]">
                      {Number(m.total_on_hand).toLocaleString()} {m.unit_of_measure}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[var(--color-text-muted)]">
                      {Number(m.total_reserved).toLocaleString()} {m.unit_of_measure}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-bold text-[var(--color-brand-primary-text)]">
                      {Number(m.total_available).toLocaleString()} {m.unit_of_measure}
                    </td>
                    <td className="py-3 px-4">
                      {m.low_stock ? (
                        <Badge variant="danger" size="sm">Low Stock</Badge>
                      ) : m.reorder_needed ? (
                        <Badge variant="warning" size="sm">Reorder</Badge>
                      ) : (
                        <Badge variant="success" size="sm">Available</Badge>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        rightIcon={<ArrowUpRight className="w-3.5 h-3.5" />}
                        disabled={m.total_available <= 0}
                        onClick={() => {
                          setIssueItem(m);
                          setIssueQty('1');
                          setIssueNotes('');
                        }}
                      >
                        Issue
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {issueItem && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--color-bg-modal-backdrop)] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="issue-material-title"
        >
          <div ref={modalRef} className="bg-[var(--color-bg-surface)] rounded-xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto border border-[var(--color-border-subtle)]">
            <div className="p-5 border-b border-[var(--color-border-subtle)] flex items-center justify-between">
              <h3 id="issue-material-title" className="text-heading-md text-[var(--color-text-primary)]">
                Issue Material: {issueItem.material_code}
              </h3>
              <button
                type="button"
                onClick={() => setIssueItem(null)}
                className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] rounded focus-ring"
                aria-label="Close modal"
              >
                <XCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <form onSubmit={handleIssueSubmit} className="p-5 space-y-4">
              <div className="text-body-sm text-[var(--color-text-secondary)]">
                <p className="font-semibold text-[var(--color-text-primary)]">{issueItem.material_name}</p>
                <p className="mt-1">
                  Available: <strong className="font-mono">{issueItem.total_available} {issueItem.unit_of_measure}</strong>
                </p>
              </div>
              <div>
                <label htmlFor="issue-qty" className="label">
                  Quantity ({issueItem.unit_of_measure})
                </label>
                <input
                  id="issue-qty"
                  type="number"
                  min={1}
                  step={1}
                  max={issueItem.total_available}
                  value={issueQty}
                  onChange={(e) => setIssueQty(e.target.value)}
                  className="input"
                  required
                />
              </div>
              <div>
                <label htmlFor="issue-notes" className="label">Reference / Notes</label>
                <input
                  id="issue-notes"
                  type="text"
                  value={issueNotes}
                  onChange={(e) => setIssueNotes(e.target.value)}
                  placeholder="Enter reference or batch notes"
                  className="input"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setIssueItem(null)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" loading={issueMutation.isPending}>
                  Confirm Issue
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
