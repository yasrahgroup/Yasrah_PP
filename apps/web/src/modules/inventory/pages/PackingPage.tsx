import { useState, type ComponentType } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type { PackingBatchCreate, PackingBatchResponse } from '@yasrah/api-client';
import { dispatchApi, jobCardsApi, packingApi, scansApi, workCentersApi } from '../../../shared/api/endpoints';
import { DataTable } from '../../../shared/components/DataTable';
import { QuantityInput } from '../../../shared/components/QuantityInput';
import { QRScanner, ManualQRInput } from '../../../shared/components/QRScanner';
import { Button } from '../../../shared/components/ui/Button';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { TableSkeleton } from '../../../shared/components/Loading';
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap';
import { useAppToast } from '../../../App';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { Plus, Search, Package, CheckCircle, XCircle, TrendingUp, Play, Square, QrCode } from 'lucide-react';
import { format } from 'date-fns';

export function PackingPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [selectedJobCard, setSelectedJobCard] = useState<string | null>(null);
  const [selectedStation, setSelectedStation] = useState<string>('');
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [showQrGate, setShowQrGate] = useState(false);
  const [packingStartedAt, setPackingStartedAt] = useState<string | null>(null);
  const [showPackingModal, setShowPackingModal] = useState(false);
  const [packingForm, setPackingForm] = useState({
    rack_no: '',
    packed_qty: 0,
    comments: '',
  });
  const [packingErrors, setPackingErrors] = useState<Record<string, string>>({});
  const [dispatchForm, setDispatchForm] = useState({
    vehicleNo: '',
    driverName: '',
    deliveryAddress: '',
    description: 'Packed Glass Units',
    quantity: 1,
  });

  const { data: dispatchNotes = [] } = useQuery({
    queryKey: ['dispatch-notes'],
    queryFn: () => dispatchApi.list(),
  });

  const createDispatchMutation = useMutation({
    mutationFn: () =>
      dispatchApi.create({
        jobCardId: selectedJobCard || undefined,
        vehicleNo: dispatchForm.vehicleNo,
        driverName: dispatchForm.driverName,
        deliveryAddress: dispatchForm.deliveryAddress,
        items: [
          {
            jobCardId: selectedJobCard || undefined,
            description: dispatchForm.description,
            quantity: Number(dispatchForm.quantity) || 1,
          },
        ],
      }),
    onSuccess: (dn) => {
      toast.success('Dispatch Note Created', dn.dispatchNo);
      setDispatchForm({ vehicleNo: '', driverName: '', deliveryAddress: '', description: 'Packed Glass Units', quantity: 1 });
      void queryClient.invalidateQueries({ queryKey: ['dispatch-notes'] });
    },
    onError: (err) => toast.error('Dispatch Error', getApiErrorMessage(err, 'Failed to create dispatch note')),
  });

  const updateDispatchStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => dispatchApi.updateStatus(id, { status }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['dispatch-notes'] });
    },
  });

  const modalRef = useFocusTrap(showPackingModal, () => setShowPackingModal(false));

  const { data: jobCards } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => jobCardsApi.list(),
  });

  const { data: workCenters } = useQuery({
    queryKey: ['work-centers'],
    queryFn: () => workCentersApi.list(true),
  });

  const packingStations = (workCenters || []).filter(
    (wc) => wc.active && (wc.stage === 'PACKING' || wc.code.includes('PACK'))
  );
  const activeStations = packingStations.length > 0 ? packingStations : (workCenters || []).filter((wc) => wc.active);

  const selectedJobCardObj = (jobCards || []).find((jc) => jc.id === selectedJobCard) || null;

  const batchesQuery = useQuery({
    queryKey: ['packing-batches', selectedJobCard],
    queryFn: () => (selectedJobCard ? packingApi.listBatches(selectedJobCard) : Promise.resolve([])),
    enabled: !!selectedJobCard,
  });

  const balanceQuery = useQuery({
    queryKey: ['packing-balance', selectedJobCard],
    queryFn: () =>
      selectedJobCard
        ? packingApi.getBalance(selectedJobCard)
        : Promise.resolve({ qc_approved: 0, total_packed: 0, packable_balance: 0 }),
    enabled: !!selectedJobCard,
  });

  const scanMutation = useMutation({
    mutationFn: (action: 'START' | 'CLOSE') => {
      const token = verifiedToken || selectedJobCardObj?.qr_token;
      if (!token || !selectedStation) {
        throw new Error('Scan a QR code and select a station first');
      }
      return scansApi.submit({
        qr_token: token,
        station_code: selectedStation,
        action,
        completed_qty: action === 'CLOSE' ? balanceQuery.data?.total_packed || 1 : undefined,
      });
    },
    onSuccess: (res, action) => {
      if (action === 'START') {
        setPackingStartedAt(res.server_time);
        toast.success('Packing Started', `${res.job_card_no} started at ${selectedStation}`);
      } else {
        setPackingStartedAt(null);
        toast.success('Packing Closed', `${res.job_card_no} closed at ${selectedStation}`);
      }
      void queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['job-card', selectedJobCard] });
    },
    onError: (err: unknown) => {
      toast.error('Scan Failed', getApiErrorMessage(err, 'Could not record packing scan'));
    },
  });

  const createBatchMutation = useMutation({
    mutationFn: (data: PackingBatchCreate) => packingApi.createBatch(data),
    onSuccess: () => {
      toast.success('Batch Saved', 'Packing batch recorded');
      void queryClient.invalidateQueries({ queryKey: ['packing-batches', selectedJobCard] });
      void queryClient.invalidateQueries({ queryKey: ['packing-balance', selectedJobCard] });
      void queryClient.invalidateQueries({ queryKey: ['production-summary'] });
      setShowPackingModal(false);
      resetPackingForm();
    },
    onError: (error: unknown) => {
      const msg = getApiErrorMessage(error, 'Could not save packing batch');
      setPackingErrors({ submit: msg });
      toast.error('Save Failed', msg);
    },
  });

  const resetPackingForm = () => {
    setPackingForm({ rack_no: '', packed_qty: 0, comments: '' });
    setPackingErrors({});
  };

  const validatePacking = () => {
    const errors: Record<string, string> = {};
    if (!packingForm.rack_no.trim()) errors.rack_no = 'Rack number is required';
    const balance = balanceQuery.data?.packable_balance || 0;
    if (balance <= 0) {
      errors.packed_qty = 'No QC-approved units available to pack yet. Complete QC inspection first.';
    } else if (!packingForm.packed_qty || packingForm.packed_qty <= 0) {
      errors.packed_qty = 'Packed quantity must be positive';
    } else if (packingForm.packed_qty > balance) {
      errors.packed_qty = `Cannot exceed packable balance (${balance})`;
    }
    setPackingErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handlePackingSubmit = () => {
    if (!validatePacking() || !selectedJobCard) return;
    if (!selectedStation) {
      toast.warning('Select Station', 'Select a packing station before saving a batch');
      return;
    }
    createBatchMutation.mutate({
      job_card_id: selectedJobCard,
      station_code: selectedStation,
      ...packingForm,
    });
  };

  const handleQrGateScan = async (token: string) => {
    setVerifiedToken(token);
    const matched = (jobCards || []).find((jc) => jc.qr_token === token);
    if (matched) {
      setSelectedJobCard(matched.id);
      setShowQrGate(false);
      toast.success('Job Card Verified', matched.job_card_no);
      return;
    }
    try {
      const lookup = await scansApi.lookup(token, selectedStation || undefined);
      setSelectedJobCard(lookup.job_card_id);
      setShowQrGate(false);
      toast.success('Job Card Verified', lookup.job_card_no);
    } catch (err: unknown) {
      toast.error('Verification Failed', getApiErrorMessage(err, 'Could not verify QR token'));
    }
  };

  const availableJobCards = (jobCards || []).filter((jc) => jc.status !== 'LOCKED' && jc.status !== 'CLOSED');
  const isQrVerified = Boolean(verifiedToken && selectedJobCardObj?.qr_token === verifiedToken) || Boolean(verifiedToken && selectedJobCard);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h1 className="text-display-md text-[var(--color-text-primary)]">Packing & Dispatch</h1>
        {selectedJobCard && (
          <div className="bg-[var(--color-status-info-bg)] border border-[var(--color-status-info-border)] rounded-lg px-4 py-2.5">
            <p className="text-body-sm font-medium text-[var(--color-status-info-text)]">
              Packable Balance:{' '}
              <span className="font-bold text-heading-md">{balanceQuery.data?.packable_balance || 0} Units</span>
            </p>
          </div>
        )}
      </div>

      <div className="card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="text-heading-sm text-[var(--color-text-primary)]">Select Job Card & Station</h2>
          <Button
            type="button"
            variant="outline"
            size="sm"
            leftIcon={<QrCode className="w-4 h-4" />}
            onClick={() => setShowQrGate((prev) => !prev)}
          >
            {showQrGate ? 'Hide QR Gate' : 'Scan QR Gate'}
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="packing-job-card" className="label">Job Card</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] w-4 h-4" aria-hidden="true" />
              <select
                id="packing-job-card"
                value={selectedJobCard || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedJobCard(id || null);
                  setVerifiedToken(null);
                  setPackingStartedAt(null);
                  resetPackingForm();
                }}
                className="input pl-9"
              >
                <option value="">Select job card...</option>
                {availableJobCards.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.job_card_no}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="packing-station" className="label">Packing Station</label>
            <select
              id="packing-station"
              value={selectedStation}
              onChange={(e) => setSelectedStation(e.target.value)}
              className="input"
            >
              <option value="">Select work station...</option>
              {activeStations.map((wc) => (
                <option key={wc.id} value={wc.code}>
                  {wc.code} - {wc.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {showQrGate && (
          <div className="p-4 rounded-lg bg-[var(--color-bg-primary)] border border-[var(--color-border-subtle)] space-y-2">
            <p className="text-body-sm font-medium text-[var(--color-text-primary)]">
              Scan or enter the job card QR token to unlock packing operations
            </p>
            <QRScanner onScan={(t) => void handleQrGateScan(t)} />
            <ManualQRInput onScan={(t) => void handleQrGateScan(t)} />
          </div>
        )}

        {selectedJobCard && (
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--color-border-subtle)]">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              leftIcon={<Play className="w-4 h-4" />}
              loading={scanMutation.isPending}
              disabled={!selectedStation}
              onClick={() => scanMutation.mutate('START')}
            >
              Start Packing
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              leftIcon={<Square className="w-4 h-4" />}
              loading={scanMutation.isPending}
              disabled={!selectedStation}
              onClick={() => scanMutation.mutate('CLOSE')}
            >
              Close Packing
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              disabled={
                createBatchMutation.isPending ||
                !selectedStation ||
                (showQrGate && !isQrVerified) ||
                (balanceQuery.data?.packable_balance ?? 0) <= 0
              }
              onClick={() => {
                const avail = balanceQuery.data?.packable_balance ?? 0;
                setPackingForm({ rack_no: '', packed_qty: avail > 0 ? 1 : 0, comments: '' });
                setPackingErrors({});
                setShowPackingModal(true);
              }}
            >
              New Packing Batch
            </Button>
            {packingStartedAt && (
              <StatusBadge status="STARTED" size="sm" />
            )}
          </div>
        )}
        {selectedJobCard && (balanceQuery.data?.packable_balance ?? 0) <= 0 && !balanceQuery.isLoading && (
          <div className="p-3 rounded-lg bg-[var(--color-status-warning-bg)] border border-[var(--color-status-warning-border)] text-body-sm text-[var(--color-status-warning-text)]">
            Packable balance is <strong>0</strong>. Approve units in <strong>Quality Control</strong> before creating a packing batch.
          </div>
        )}
      </div>

      {selectedJobCard && balanceQuery.data && (
        <div className="card">
          <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4">Packing Balance</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <BalanceCard label="QC Approved" value={balanceQuery.data.qc_approved} unit="Units" variant="info" icon={Package} />
            <BalanceCard label="Total Packed" value={balanceQuery.data.total_packed} unit="Units" variant="success" icon={CheckCircle} />
            <BalanceCard label="Packable Balance" value={balanceQuery.data.packable_balance} unit="Units" variant="warning" icon={TrendingUp} />
          </div>
        </div>
      )}

      {selectedJobCard && (
        <div className="card">
          <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4">Packing Batches</h2>
          {batchesQuery.isLoading ? (
            <TableSkeleton rows={4} columns={4} />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'packed_at',
                  header: 'Date',
                  render: (row: PackingBatchResponse) => format(new Date(row.packed_at), 'MMM d, yyyy HH:mm'),
                  sortable: true,
                },
                {
                  key: 'rack_no',
                  header: 'Rack Number',
                  render: (row: PackingBatchResponse) => <span className="font-mono font-medium">{row.rack_no}</span>,
                  sortable: true,
                },
                { key: 'packed_qty', header: 'Packed Qty', align: 'right', sortable: true },
                { key: 'comments', header: 'Notes' },
              ]}
              data={batchesQuery.data || []}
              keyExtractor={(row) => row.id}
              emptyMessage="No records found"
              sortable
              ariaLabel="Packing batches"
            />
          )}
        </div>
      )}

      {showPackingModal && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--color-bg-modal-backdrop)] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-packing-batch-title"
        >
          <div ref={modalRef} className="bg-[var(--color-bg-surface)] rounded-xl shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto border border-[var(--color-border-subtle)]">
            <div className="p-6 border-b border-[var(--color-border-subtle)] flex items-center justify-between sticky top-0 bg-[var(--color-bg-surface)]">
              <h3 id="new-packing-batch-title" className="text-heading-md text-[var(--color-text-primary)]">
                New Packing Batch
              </h3>
              <button
                type="button"
                onClick={() => setShowPackingModal(false)}
                className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] rounded focus-ring"
                disabled={createBatchMutation.isPending}
                aria-label="Close modal"
              >
                <XCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              {balanceQuery.data && (
                <div className="bg-[var(--color-status-info-bg)] border border-[var(--color-status-info-border)] rounded-lg p-4">
                  <p className="text-body-sm font-medium text-[var(--color-status-info-text)]">
                    Available to Pack:{' '}
                    <span className="font-bold text-heading-md">{balanceQuery.data.packable_balance} Units</span>
                  </p>
                  <p className="text-caption text-[var(--color-status-info-text)] mt-1">
                    QC Approved: {balanceQuery.data.qc_approved} · Already Packed: {balanceQuery.data.total_packed}
                  </p>
                </div>
              )}

              <div>
                <label htmlFor="packing-rack-no" className="label">
                  Rack Number <span className="text-[var(--color-status-danger-text)]">*</span>
                </label>
                <input
                  id="packing-rack-no"
                  type="text"
                  value={packingForm.rack_no}
                  onChange={(e) => {
                    setPackingForm((prev) => ({ ...prev, rack_no: e.target.value }));
                    if (packingErrors.rack_no) setPackingErrors((prev) => ({ ...prev, rack_no: '' }));
                  }}
                  className={`input ${packingErrors.rack_no ? 'input-error' : ''}`}
                  placeholder="Enter rack number"
                  maxLength={40}
                />
                {packingErrors.rack_no && (
                  <p className="mt-1 text-body-sm text-[var(--color-status-danger-text)]" role="alert">
                    {packingErrors.rack_no}
                  </p>
                )}
              </div>

              <QuantityInput
                label="Packed Qty"
                unit="Units"
                value={packingForm.packed_qty}
                onChange={(v) => {
                  setPackingForm((prev) => ({ ...prev, packed_qty: v }));
                  if (packingErrors.packed_qty) setPackingErrors((prev) => ({ ...prev, packed_qty: '' }));
                }}
                required
                min={1}
                max={balanceQuery.data?.packable_balance}
                error={packingErrors.packed_qty}
              />

              <div>
                <label htmlFor="packing-comments" className="label">Notes</label>
                <textarea
                  id="packing-comments"
                  value={packingForm.comments}
                  onChange={(e) => setPackingForm((prev) => ({ ...prev, comments: e.target.value }))}
                  className="input"
                  rows={3}
                  placeholder="Add packing notes"
                />
              </div>

              {packingErrors.submit && (
                <div className="p-3 bg-[var(--color-status-danger-bg)] border border-[var(--color-status-danger-border)] rounded-lg text-[var(--color-status-danger-text)] text-body-sm" role="alert">
                  {packingErrors.submit}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setShowPackingModal(false)}
                  disabled={createBatchMutation.isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  loading={createBatchMutation.isPending}
                  leftIcon={<Package className="w-4 h-4" />}
                  onClick={handlePackingSubmit}
                >
                  Save Batch
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 7.12 Dispatch Notes & Delivery Tracking */}
      <div className="card space-y-4 mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-heading-md font-semibold text-[var(--color-text-primary)]">Dispatch Notes & Delivery Tracking</h2>
            <p className="text-body-sm text-[var(--color-text-secondary)]">Create delivery challans, assign vehicles/drivers, and confirm site delivery (POD).</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
          <input
            className="input text-sm"
            placeholder="Vehicle No (e.g. DXB-A-4821)"
            value={dispatchForm.vehicleNo}
            onChange={(e) => setDispatchForm({ ...dispatchForm, vehicleNo: e.target.value })}
          />
          <input
            className="input text-sm"
            placeholder="Driver Name"
            value={dispatchForm.driverName}
            onChange={(e) => setDispatchForm({ ...dispatchForm, driverName: e.target.value })}
          />
          <input
            className="input text-sm"
            placeholder="Delivery Address"
            value={dispatchForm.deliveryAddress}
            onChange={(e) => setDispatchForm({ ...dispatchForm, deliveryAddress: e.target.value })}
          />
          <input
            type="number"
            min={1}
            className="input text-sm"
            placeholder="Qty"
            value={dispatchForm.quantity}
            onChange={(e) => setDispatchForm({ ...dispatchForm, quantity: Number(e.target.value) })}
          />
          <Button
            type="button"
            variant="primary"
            disabled={createDispatchMutation.isPending}
            onClick={() => createDispatchMutation.mutate()}
          >
            Create Dispatch
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[var(--color-bg-secondary)] text-left text-xs uppercase text-[var(--color-text-muted)]">
              <tr>
                <th className="p-2.5">Dispatch #</th>
                <th className="p-2.5">Vehicle / Driver</th>
                <th className="p-2.5">Address</th>
                <th className="p-2.5">Total Qty</th>
                <th className="p-2.5">Status</th>
                <th className="p-2.5">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {dispatchNotes.map((dn: { id: string; dispatchNo?: string; vehicleNo?: string; driverName?: string; deliveryAddress?: string; totalQty?: number; status: string }) => (
                <tr key={dn.id}>
                  <td className="p-2.5 font-medium">{dn.dispatchNo}</td>
                  <td className="p-2.5">{dn.vehicleNo || '—'} {dn.driverName ? `(${dn.driverName})` : ''}</td>
                  <td className="p-2.5">{dn.deliveryAddress || '—'}</td>
                  <td className="p-2.5">{dn.totalQty}</td>
                  <td className="p-2.5"><StatusBadge status={dn.status} /></td>
                  <td className="p-2.5 flex gap-2">
                    {dn.status === 'DRAFT' && (
                      <Button size="sm" variant="secondary" onClick={() => updateDispatchStatusMutation.mutate({ id: dn.id, status: 'DISPATCHED' })}>
                        Dispatch
                      </Button>
                    )}
                    {dn.status === 'DISPATCHED' && (
                      <Button size="sm" variant="secondary" onClick={() => updateDispatchStatusMutation.mutate({ id: dn.id, status: 'DELIVERED' })}>
                        Mark Delivered
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function BalanceCard({
  label,
  value,
  unit,
  variant,
  icon: Icon,
}: {
  label: string;
  value: number;
  unit: string;
  variant: 'info' | 'success' | 'warning';
  icon: ComponentType<{ className?: string }>;
}) {
  const iconStyle =
    variant === 'success'
      ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]'
      : variant === 'warning'
        ? 'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]'
        : 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)]';

  return (
    <div className="card flex items-center gap-4">
      <div className={`p-3 rounded-xl ${iconStyle}`}>
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <div>
        <p className="text-display-sm text-[var(--color-text-primary)]">
          {value} <span className="text-body-md font-normal text-[var(--color-text-muted)]">{unit}</span>
        </p>
        <p className="text-body-sm text-[var(--color-text-secondary)]">{label}</p>
      </div>
    </div>
  );
}
