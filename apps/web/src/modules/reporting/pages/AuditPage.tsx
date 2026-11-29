import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ScanEventResponse } from '@yasrah/api-client';
import { ordersApi, scansApi, jobCardsApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { Badge } from '../../../shared/components/ui/Badge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { Search, Filter, Download, FileDown, ShieldCheck, ChevronLeft, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';

function resolveStageLabel(event: ScanEventResponse): string {
  if (event.stage) return event.stage.replace(/_/g, ' ');
  const code = event.work_center_code || '';
  if (code.includes('CUT')) return 'Glass Cutting';
  if (code.includes('EDG')) return 'Edge Grinding';
  if (code.includes('TMP')) return 'Tempering';
  if (code.includes('IGU')) return 'IGU Assembly';
  if (code.includes('QC')) return 'Quality Control';
  return 'Packing & Dispatch';
}

export function AuditPage() {
  const [selectedJobCard, setSelectedJobCard] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [searchQuery, setSearchQuery] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [stationFilter, setStationFilter] = useState('');

  const { data: ordersData } = useQuery({
    queryKey: ['orders-for-audit'],
    queryFn: () => ordersApi.list({ page: 1, page_size: 100 }),
  });

  const availableJobCards = useMemo(
    () => ordersData?.items.filter((o) => Boolean(o.job_card_no)) ?? [],
    [ordersData]
  );

  useEffect(() => {
    if (!selectedJobCard && availableJobCards.length > 0) {
      setSelectedJobCard(availableJobCards[0].id);
    }
  }, [availableJobCards, selectedJobCard]);

  const { data: auditData, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-events', selectedJobCard],
    queryFn: async () => {
      if (selectedJobCard) {
        return jobCardsApi.getAuditEvents(selectedJobCard);
      }
      return scansApi.audit({ limit: 200 });
    },
  });

  const selectedOrder = availableJobCards.find((j) => j.id === selectedJobCard);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (auditData || []).filter((event) => {
      if (actionFilter && event.action !== actionFilter) return false;
      if (stationFilter && event.work_center_code !== stationFilter) return false;
      if (q) {
        const hay = [
          event.event_uuid,
          event.job_card_no,
          event.operator_name,
          event.work_center_code,
          event.stage,
          event.reason,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditData, actionFilter, stationFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / pageSize));
  const paginatedEvents = filteredEvents.slice((page - 1) * pageSize, page * pageSize);

  const exportAuditCSV = () => {
    const headers = ['Event ID', 'Department', 'Station', 'Operator', 'Action', 'Result', 'Server Timestamp', 'Reason'];
    const rows = filteredEvents.map((e, idx) => [
      e.event_uuid || `EVT-${1001 + idx}`,
      e.stage || e.work_center_code || '',
      e.work_center_code || '',
      e.operator_name || '',
      e.action === 'START' ? 'Start' : 'Close',
      e.accepted !== false ? 'Server recorded' : 'Rejected',
      e.scanned_at,
      e.reason || '',
    ]);
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvContent = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `audit_trail_${selectedOrder?.job_card_no || 'all'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="breadcrumb">QR Scan Audit Trail</div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-display-md text-[var(--color-text-primary)]">QR Scan Audit Trail</h1>
            <Badge variant="success" size="sm">
              {filteredEvents.length} Validated Events
            </Badge>
          </div>
          <p className="text-caption text-[var(--color-text-muted)] mt-1">
            All start and close scans, station IDs, operators, and timestamps are read-only.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button type="button" variant="secondary" size="sm" leftIcon={<Download className="w-3.5 h-3.5" />} onClick={() => void refetch()}>
            Refresh
          </Button>
          <Button type="button" variant="primary" size="sm" leftIcon={<FileDown className="w-3.5 h-3.5" />} onClick={exportAuditCSV}>
            Export CSV
          </Button>
        </div>
      </div>

      {selectedOrder && (
        <div className="card p-4 grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
          <div>
            <span className="text-[var(--color-text-muted)] block uppercase tracking-wider text-[10px] font-bold">Job Card</span>
            <span className="font-mono font-bold text-[var(--color-text-primary)] text-sm">{selectedOrder.job_card_no}</span>
          </div>
          <div>
            <span className="text-[var(--color-text-muted)] block uppercase tracking-wider text-[10px] font-bold">Order</span>
            <span className="font-mono font-bold text-[var(--color-text-primary)] text-sm">{selectedOrder.order_no}</span>
          </div>
          <div>
            <span className="text-[var(--color-text-muted)] block uppercase tracking-wider text-[10px] font-bold">Product</span>
            <span className="font-medium text-[var(--color-text-primary)] truncate block">{selectedOrder.product_name}</span>
          </div>
          <div>
            <span className="text-[var(--color-text-muted)] block uppercase tracking-wider text-[10px] font-bold">Order Qty</span>
            <span className="font-bold text-[var(--color-text-primary)]">
              {selectedOrder.quantity} units · {selectedOrder.area_m2?.toFixed(2)} m²
            </span>
          </div>
          <div>
            <span className="text-[var(--color-text-muted)] block uppercase tracking-wider text-[10px] font-bold">Delivery</span>
            <span className="font-medium text-[var(--color-text-primary)]">
              {selectedOrder.delivery_date ? format(new Date(selectedOrder.delivery_date), 'dd MMM yyyy') : '—'}
            </span>
          </div>
        </div>
      )}

      <div className="card py-3">
        <div className="flex flex-col sm:flex-row gap-3 items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] w-4 h-4" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search operator, event ID, station, reason..."
              className="input pl-9 text-xs"
              aria-label="Search audit events"
            />
          </div>
          <div className="relative flex-1 w-full">
            <select
              value={selectedJobCard || ''}
              onChange={(e) => {
                setSelectedJobCard(e.target.value || null);
                setPage(1);
              }}
              className="input text-xs"
              aria-label="Filter by job card"
            >
              <option value="">All Job Cards</option>
              {availableJobCards.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.job_card_no} — {job.customer_name} ({job.product_name})
                </option>
              ))}
            </select>
          </div>
          <div className="relative w-full sm:w-40">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] w-4 h-4" aria-hidden="true" />
            <select
              value={actionFilter}
              onChange={(e) => {
                setActionFilter(e.target.value);
                setPage(1);
              }}
              className="input pl-9 text-xs"
              aria-label="Filter by action"
            >
              <option value="">All Actions</option>
              <option value="START">Start</option>
              <option value="CLOSE">Close</option>
            </select>
          </div>
          <div className="relative w-full sm:w-48">
            <select
              value={stationFilter}
              onChange={(e) => {
                setStationFilter(e.target.value);
                setPage(1);
              }}
              className="input text-xs"
              aria-label="Filter by work center"
            >
              <option value="">All Work Centers</option>
              <option value="WC-CUT-01">WC-CUT-01 (Cutting)</option>
              <option value="WC-EDG-01">WC-EDG-01 (Edge Grinding)</option>
              <option value="WC-TMP-01">WC-TMP-01 (Tempering)</option>
              <option value="WC-IGU-01">WC-IGU-01 (IGU Assembly)</option>
              <option value="WC-QC-01">WC-QC-01 (Quality Control)</option>
              <option value="WC-PACK-01">WC-PACK-01 (Packing)</option>
            </select>
          </div>
        </div>
      </div>

      <div className="card overflow-hidden p-0">
        <div className="p-4 border-b border-[var(--color-border-subtle)] flex items-center justify-between bg-[var(--color-bg-surface)]">
          <h3 className="font-bold text-[var(--color-text-primary)] text-sm">Immutable QR-Scan Event History</h3>
          <span className="text-xs text-[var(--color-text-muted)]">Showing {filteredEvents.length} events</span>
        </div>

        {error ? (
          <div className="text-center py-12 text-[var(--color-status-danger-text)] text-body-sm" role="alert">
            {getApiErrorMessage(error, 'Could not load audit events')}
          </div>
        ) : isLoading ? (
          <div className="p-4">
            <TableSkeleton rows={6} columns={6} />
          </div>
        ) : filteredEvents.length === 0 ? (
          <div className="text-center py-12 text-[var(--color-text-muted)] text-body-sm">No records found</div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-body-sm">
                <thead className="bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] font-semibold uppercase text-overline tracking-wider border-b border-[var(--color-border-subtle)]">
                  <tr>
                    <th className="py-3 px-4">Event ID</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Server Timestamp</th>
                    <th className="py-3 px-4">Work Center</th>
                    <th className="py-3 px-4">Operator</th>
                    <th className="py-3 px-4">Action</th>
                    <th className="py-3 px-4">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-subtle)]">
                  {paginatedEvents.map((e, idx) => {
                    const eventId = e.event_uuid?.startsWith('EVT-') ? e.event_uuid : `EVT-${1001 + (page - 1) * pageSize + idx}`;
                    const isStart = e.action === 'START';

                    return (
                      <tr key={e.event_uuid || idx} className="hover:bg-[var(--color-bg-surface-hover)] transition-colors">
                        <td className="py-3 px-4 font-mono font-medium text-[var(--color-text-secondary)]">{eventId}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[var(--color-text-primary)]">{resolveStageLabel(e)}</div>
                          <div className="text-caption text-[var(--color-text-muted)]">
                            {isStart ? `Job card: ${e.job_card_no || 'None'}` : 'Validated'}
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--color-text-secondary)]">
                          {e.scanned_at ? format(new Date(e.scanned_at), 'dd MMM yyyy HH:mm:ss') : 'None'}
                        </td>
                        <td className="py-3 px-4 font-mono text-[var(--color-text-secondary)]">{e.work_center_code}</td>
                        <td className="py-3 px-4 font-medium text-[var(--color-text-primary)]">{e.operator_name}</td>
                        <td className="py-3 px-4">
                          <Badge variant={isStart ? 'info' : 'success'} size="sm">
                            {isStart ? 'Start' : 'Close'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4">
                          <Badge variant={e.accepted !== false ? 'success' : 'danger'} size="sm">
                            {e.accepted !== false ? 'Server recorded' : e.reason || 'Rejected'}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div className="p-4 border-t border-[var(--color-border-subtle)] flex items-center justify-between">
                <span className="text-caption text-[var(--color-text-muted)]">
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page === 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-caption">
        <div className="p-4 bg-[var(--color-status-info-bg)] border border-[var(--color-status-info-border)] rounded-xl">
          <p className="font-bold text-[var(--color-status-info-text)] mb-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Audit policy
          </p>
          <p className="text-[var(--color-text-secondary)] leading-relaxed">
            Timestamps are recorded by the server when the scan is validated.
          </p>
        </div>
        <div className="p-4 bg-[var(--color-status-success-bg)] border border-[var(--color-status-success-border)] rounded-xl">
          <p className="font-bold text-[var(--color-status-success-text)] mb-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Control
          </p>
          <p className="text-[var(--color-text-secondary)] leading-relaxed">
            Only authorized supervisors can correct scan records.
          </p>
        </div>
      </div>
    </div>
  );
}
