import { useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import type {
  HoldItemCreate,
  QcInspectionCreate,
  QcInspectionResponse,
  ReworkItemResponse,
  ReworkResolution,
} from '@yasrah/api-client';
import { qcApi, jobCardsApi, scansApi, workCentersApi } from '../../../shared/api/endpoints';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import { DataTable } from '../../../shared/components/DataTable';
import { QuantityInput } from '../../../shared/components/QuantityInput';
import { QRScanner, ManualQRInput } from '../../../shared/components/QRScanner';
import { CopyButton } from '../../../shared/components/CopyButton';
import { TableSkeleton } from '../../../shared/components/Loading';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useAppToast } from '../../../App';
import { useFocusTrap } from '../../../shared/hooks/useFocusTrap';
import { ConfirmModal } from '../../../shared/components/ConfirmDialog';
import { Plus, Search, AlertCircle, CheckCircle, XCircle, ClipboardCheck, Play, Square, QrCode, Loader2 } from 'lucide-react';
import { format } from 'date-fns';

export function QCPage() {
  const toast = useAppToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = searchParams.get('view');
  const activeTab = searchParams.get('tab');
  const resolvedSection: 'qc' | 'rework' | 'inspections' | 'ncr' =
    activeView === 'rework'
      ? 'rework'
      : activeTab === 'inspections'
        ? 'inspections'
        : activeTab === 'ncr'
          ? 'ncr'
          : 'qc';
  const [reworkFilter, setReworkFilter] = useState<'ALL' | 'REWORK_REQUIRED' | 'RELEASED' | 'SCRAPPED'>('ALL');
  const [selectedJobCard, setSelectedJobCard] = useState<string | null>(null);
  const [selectedStation, setSelectedStation] = useState<string>('');
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [showQrGate, setShowQrGate] = useState(false);
  const [qcStartedAt, setQcStartedAt] = useState<string | null>(null);
  const [showInspectionModal, setShowInspectionModal] = useState(false);
  const [showReworkModal, setShowReworkModal] = useState<{ rework: ReworkItemResponse } | null>(null);
  const inspectionModalRef = useFocusTrap(showInspectionModal, () => setShowInspectionModal(false));
  const reworkModalRef = useFocusTrap(showReworkModal !== null, () => setShowReworkModal(null));
  const [inspectionForm, setInspectionForm] = useState<{
    checked_qty: number;
    approved_qty: number;
    hold_qty: number;
    comments: string;
    holds: HoldItemCreate[];
  }>({
    checked_qty: 0,
    approved_qty: 0,
    hold_qty: 0,
    comments: '',
    holds: [],
  });
  const [inspectionErrors, setInspectionErrors] = useState<Record<string, string>>({});
  const [holdForm, setHoldForm] = useState<HoldItemCreate>({ reference_no: '', quantity: 1, reason: '' });

  const { data: jobCards } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => jobCardsApi.list(),
  });

  const { data: workCenters } = useQuery({
    queryKey: ['work-centers'],
    queryFn: () => workCentersApi.list(true),
  });

  const qcStations = (workCenters || []).filter(
    (wc) => wc.active && (wc.stage === 'QC' || wc.code.includes('QC'))
  );
  const activeStations = qcStations.length > 0 ? qcStations : (workCenters || []).filter((wc) => wc.active);
  const selectedJobCardObj = (jobCards || []).find((jc) => jc.id === selectedJobCard) || null;

  const inspectionsQuery = useQuery({
    queryKey: ['qc-inspections', selectedJobCard],
    queryFn: () => (selectedJobCard ? qcApi.listInspections(selectedJobCard) : Promise.resolve([])),
    enabled: !!selectedJobCard,
  });

  const reworkQuery = useQuery({
    queryKey: ['qc-rework', selectedJobCard],
    queryFn: () => (selectedJobCard ? qcApi.listRework(selectedJobCard) : Promise.resolve([])),
    enabled: !!selectedJobCard,
  });

  const allReworkQuery = useQuery({
    queryKey: ['qc-rework-all'],
    queryFn: () => qcApi.listAllRework(),
    enabled: resolvedSection === 'rework' || resolvedSection === 'ncr',
  });

  const balanceQuery = useQuery({
    queryKey: ['packable-balance', selectedJobCard],
    queryFn: () => (selectedJobCard ? qcApi.getPackableBalance(selectedJobCard) : Promise.resolve({ packable_balance: 0 })),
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
        completed_qty: action === 'CLOSE' ? Math.max(1, balanceQuery.data?.packable_balance || 1) : undefined,
      });
    },
    onSuccess: (res, action) => {
      if (action === 'START') {
        setQcStartedAt(res.server_time);
        toast.success('QC Started', `${res.job_card_no} started at ${selectedStation}`);
      } else {
        setQcStartedAt(null);
        toast.success('QC Closed', `${res.job_card_no} closed at ${selectedStation}`);
      }
      void queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['job-card', selectedJobCard] });
    },
    onError: (err: unknown) => {
      toast.error('Scan Failed', getApiErrorMessage(err, 'Could not record QC scan'));
    },
  });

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

  const createInspectionMutation = useMutation({
    mutationFn: (data: QcInspectionCreate) => qcApi.createInspection(data),
    onSuccess: () => {
      toast.success('Inspection saved', 'QC inspection recorded');
      void queryClient.invalidateQueries({ queryKey: ['qc-inspections', selectedJobCard] });
      void queryClient.invalidateQueries({ queryKey: ['packable-balance', selectedJobCard] });
      void queryClient.invalidateQueries({ queryKey: ['production-summary'] });
      setShowInspectionModal(false);
      resetInspectionForm();
    },
    onError: (error: unknown) => {
      toast.error('Could not save inspection', getApiErrorMessage(error, 'Could not save inspection'));
    },
  });

  const resolveReworkMutation = useMutation({
    mutationFn: ({ reworkId, data }: { reworkId: string; data: ReworkResolution }) =>
      qcApi.resolveRework(reworkId, data),
    onSuccess: () => {
      toast.success('Rework resolved', 'Rework item updated');
      void queryClient.invalidateQueries({ queryKey: ['qc-rework', selectedJobCard] });
      void queryClient.invalidateQueries({ queryKey: ['qc-rework-all'] });
      void queryClient.invalidateQueries({ queryKey: ['packable-balance', selectedJobCard] });
      void queryClient.invalidateQueries({ queryKey: ['production-summary'] });
      setShowReworkModal(null);
    },
    onError: (error: unknown) => {
      toast.error('Could not resolve rework', getApiErrorMessage(error, 'Could not resolve rework'));
    },
  });

  const resetInspectionForm = () => {
    setInspectionForm({ checked_qty: 0, approved_qty: 0, hold_qty: 0, comments: '', holds: [] });
    setInspectionErrors({});
    setHoldForm({ reference_no: '', quantity: 1, reason: '' });
  };

  const validateInspection = () => {
    const errors: Record<string, string> = {};
    if (!inspectionForm.checked_qty || inspectionForm.checked_qty <= 0) {
      errors.checked_qty = 'Checked quantity must be positive';
    }
    if (inspectionForm.approved_qty < 0) errors.approved_qty = 'Cannot be negative';
    if (inspectionForm.hold_qty < 0) errors.hold_qty = 'Cannot be negative';
    if (inspectionForm.approved_qty + inspectionForm.hold_qty !== inspectionForm.checked_qty) {
      errors.total = 'Approved + Hold must equal Checked quantity';
    }
    const holdsSum = inspectionForm.holds.reduce((sum, h) => sum + (Number(h.quantity) || 0), 0);
    if (inspectionForm.hold_qty > 0 && holdsSum !== inspectionForm.hold_qty) {
      errors.holds = `Hold items total (${holdsSum}) must match Hold Quantity (${inspectionForm.hold_qty})`;
    } else if (holdsSum > 0 && holdsSum !== inspectionForm.hold_qty) {
      errors.holds = `Hold items total (${holdsSum}) does not match Hold Quantity (${inspectionForm.hold_qty})`;
    }
    setInspectionErrors(errors);
    return Object.keys(errors).length === 0 ? true : errors;
  };

  const handleInspectionSubmit = () => {
    const validation = validateInspection();
    if (validation !== true || !selectedJobCard) {
      if (validation !== true) {
        const firstMsg = validation.total || validation.holds;
        if (firstMsg) {
          toast.warning('Validation Error', firstMsg);
        }
      }
      return;
    }
    createInspectionMutation.mutate({
      job_card_id: selectedJobCard,
      ...inspectionForm,
    });
  };

  const handleReworkSubmit = (data: ReworkResolution) => {
    if (!showReworkModal) return;
    resolveReworkMutation.mutate({
      reworkId: showReworkModal.rework.id,
      data,
    });
  };

  const handleAddHold = () => {
    if (!holdForm.reference_no || !holdForm.reason || holdForm.quantity <= 0) return;
    setInspectionForm((prev) => ({
      ...prev,
      holds: [...prev.holds, { ...holdForm }],
      hold_qty: prev.hold_qty + holdForm.quantity,
    }));
    setHoldForm({ reference_no: '', quantity: 1, reason: '' });
  };

  const handleRemoveHold = (index: number) => {
    setInspectionForm((prev) => {
      const hold = prev.holds[index];
      return {
        ...prev,
        holds: prev.holds.filter((_, i) => i !== index),
        hold_qty: prev.hold_qty - hold.quantity,
      };
    });
  };

  const availableJobCards = (jobCards || []).filter((jc) => jc.status !== 'LOCKED' && jc.status !== 'CLOSED');
  const isQrVerified = Boolean(verifiedToken && selectedJobCardObj?.qr_token === verifiedToken) || Boolean(verifiedToken && selectedJobCard);

  const displayedReworkItems = useMemo(() => {
    const base = selectedJobCard ? (reworkQuery.data || []) : (allReworkQuery.data || []);
    if (reworkFilter === 'ALL') return base;
    return base.filter((r) => r.disposition === reworkFilter);
  }, [selectedJobCard, reworkQuery.data, allReworkQuery.data, reworkFilter]);

  const reworkStats = useMemo(() => {
    const base = selectedJobCard ? (reworkQuery.data || []) : (allReworkQuery.data || []);
    return {
      total: base.length,
      pending: base.filter((r) => r.disposition === 'REWORK_REQUIRED').length,
      released: base.filter((r) => r.disposition === 'RELEASED').length,
      scrapped: base.filter((r) => r.disposition === 'SCRAPPED').length,
    };
  }, [selectedJobCard, reworkQuery.data, allReworkQuery.data]);

  const setSection = (section: 'qc' | 'rework' | 'inspections' | 'ncr') => {
    if (section === 'rework') setSearchParams({ view: 'rework' });
    else if (section === 'inspections') setSearchParams({ tab: 'inspections' });
    else if (section === 'ncr') setSearchParams({ tab: 'ncr' });
    else setSearchParams({});
  };

  const pageTitle =
    resolvedSection === 'rework'
      ? 'Rework Management'
      : resolvedSection === 'ncr'
        ? 'Non-Conformance (NCR)'
        : resolvedSection === 'inspections'
          ? 'QC Inspections'
          : 'Quality Control';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-display-md text-[var(--color-text-primary)]">{pageTitle}</h1>
          <div className="flex flex-wrap items-center gap-2 mt-2">
            {(
              [
                { id: 'qc', label: 'Quality Control' },
                { id: 'inspections', label: 'Inspections' },
                { id: 'rework', label: 'Rework Management' },
                { id: 'ncr', label: 'Non-Conformance (NCR)' },
              ] as const
            ).map((tabItem) => (
              <Button
                key={tabItem.id}
                type="button"
                size="sm"
                variant={resolvedSection === tabItem.id ? 'primary' : 'outline'}
                onClick={() => setSection(tabItem.id)}
              >
                {tabItem.label}
              </Button>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4">
          {selectedJobCard && (
            <>
              <CopyButton
                text={selectedJobCardObj?.job_card_no || selectedJobCard}
                label="Copy Job Card"
              />
              <div className="bg-[var(--color-status-info-bg)] border border-[var(--color-status-info-border)] rounded-lg px-4 py-2.5">
                <p className="text-body-sm font-medium text-[var(--color-status-info-text)]">
                  Packable Balance:{' '}
                  <span className="font-bold text-heading-md">{balanceQuery.data?.packable_balance || 0} Units</span>
                </p>
              </div>
            </>
          )}
        </div>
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
            <label htmlFor="qc-job-card" className="label">Job Card</label>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-muted)] w-4 h-4" aria-hidden="true" />
              <select
                id="qc-job-card"
                value={selectedJobCard || ''}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedJobCard(id || null);
                  setVerifiedToken(null);
                  setQcStartedAt(null);
                  resetInspectionForm();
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
            <label htmlFor="qc-station" className="label">QC Station</label>
            <select
              id="qc-station"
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
              Scan or enter the job card QR token to unlock QC inspection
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
              Start QC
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
              Close QC
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              leftIcon={<Plus className="w-4 h-4" />}
              disabled={createInspectionMutation.isPending || (showQrGate && !isQrVerified)}
              onClick={() => setShowInspectionModal(true)}
            >
              New Inspection
            </Button>
            {qcStartedAt && <StatusBadge status="STARTED" size="sm" />}
          </div>
        )}
      </div>

      {selectedJobCard && (
        <div className="card">
          <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4">Inspections</h2>
          {inspectionsQuery.isLoading ? (
            <TableSkeleton rows={4} columns={5} />
          ) : (
            <DataTable
              columns={[
                {
                  key: 'inspected_at',
                  header: 'Scan Timestamp',
                  render: (row: QcInspectionResponse) => format(new Date(row.inspected_at), 'MMM d, yyyy HH:mm'),
                  sortable: true,
                },
                { key: 'checked_qty', header: 'Checked', align: 'right', sortable: true },
                { key: 'approved_qty', header: 'Approved', align: 'right', sortable: true },
                { key: 'hold_qty', header: 'Held', align: 'right', sortable: true },
                { key: 'comments', header: 'Notes' },
              ]}
              data={inspectionsQuery.data || []}
              keyExtractor={(row) => row.id}
              emptyMessage="No records found"
              sortable
              ariaLabel="QC inspections"
            />
          )}
        </div>
      )}

      {(resolvedSection === 'rework' || resolvedSection === 'ncr') && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="card p-4">
              <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Total Held / NCR</p>
              <p className="text-display-sm text-[var(--color-text-primary)] mt-1">{reworkStats.total}</p>
            </div>
            <div className="card p-4">
              <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Pending Rework</p>
              <p className="text-display-sm text-[var(--color-status-warning-text)] mt-1">{reworkStats.pending}</p>
            </div>
            <div className="card p-4">
              <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Released</p>
              <p className="text-display-sm text-[var(--color-status-success-text)] mt-1">{reworkStats.released}</p>
            </div>
            <div className="card p-4">
              <p className="text-overline text-[var(--color-text-muted)] font-semibold uppercase">Scrapped</p>
              <p className="text-display-sm text-[var(--color-status-danger-text)] mt-1">{reworkStats.scrapped}</p>
            </div>
          </div>

          <div className="card space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h2 className="text-heading-sm text-[var(--color-text-primary)] flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-[var(--color-status-warning-text)]" aria-hidden="true" />
                {resolvedSection === 'ncr' ? 'Non-Conformance & Hold Log' : 'Rework Queue & Resolution'}
              </h2>
              <div className="flex flex-wrap gap-2">
                {(['ALL', 'REWORK_REQUIRED', 'RELEASED', 'SCRAPPED'] as const).map((status) => (
                  <Button
                    key={status}
                    type="button"
                    size="sm"
                    variant={reworkFilter === status ? 'primary' : 'outline'}
                    onClick={() => setReworkFilter(status)}
                  >
                    {status === 'ALL' ? 'All' : status === 'REWORK_REQUIRED' ? 'Pending' : status === 'RELEASED' ? 'Released' : 'Scrapped'}
                  </Button>
                ))}
              </div>
            </div>

            {allReworkQuery.isLoading ? (
              <TableSkeleton rows={4} columns={6} />
            ) : (
              <DataTable
                columns={[
                  {
                    key: 'reference_no',
                    header: 'Reference',
                    render: (row: ReworkItemResponse) => <span className="font-mono font-medium">{row.reference_no}</span>,
                  },
                  { key: 'quantity', header: 'Quantity', align: 'right' },
                  { key: 'reason', header: 'Reason' },
                  {
                    key: 'disposition',
                    header: 'Disposition',
                    render: (row: ReworkItemResponse) => <StatusBadge status={row.disposition} size="sm" />,
                  },
                  {
                    key: 'decision',
                    header: 'Decision',
                    render: (row: ReworkItemResponse) =>
                      row.decision ? <StatusBadge status={row.decision} size="sm" /> : <span className="text-[var(--color-text-muted)]">Pending</span>,
                  },
                  {
                    key: 'actions',
                    header: 'Actions',
                    render: (row: ReworkItemResponse) =>
                      row.disposition === 'REWORK_REQUIRED' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="primary"
                          onClick={() => setShowReworkModal({ rework: row })}
                        >
                          Resolve Rework
                        </Button>
                      ) : (
                        <span className="text-caption text-[var(--color-text-muted)]">
                          {row.corrective_action || 'Resolved'}
                        </span>
                      ),
                  },
                ]}
                data={displayedReworkItems}
                keyExtractor={(row) => row.id}
                emptyMessage="No rework or hold items found"
                sortable
                ariaLabel="Rework management items"
              />
            )}
          </div>
        </div>
      )}

      {selectedJobCard && reworkQuery.data && reworkQuery.data.length > 0 && resolvedSection !== 'rework' && resolvedSection !== 'ncr' && (
        <div className="card">
          <h2 className="text-heading-sm text-[var(--color-text-primary)] mb-4 flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-[var(--color-status-warning-text)]" aria-hidden="true" />
            Rework Items
          </h2>
          <DataTable
            columns={[
              {
                key: 'reference_no',
                header: 'Reference',
                render: (row: ReworkItemResponse) => <span className="font-mono font-medium">{row.reference_no}</span>,
              },
              { key: 'quantity', header: 'Quantity', align: 'right' },
              { key: 'reason', header: 'Reason' },
              {
                key: 'disposition',
                header: 'Disposition',
                render: (row: ReworkItemResponse) => <StatusBadge status={row.disposition} />,
              },
              {
                key: 'decision',
                header: 'Decision',
                render: (row: ReworkItemResponse) =>
                  row.decision ? <StatusBadge status={row.decision} /> : <span className="text-[var(--color-text-disabled)]">Pending</span>,
              },
              { key: 'corrective_action', header: 'Corrective Action' },
              {
                key: 'actions',
                header: 'Actions',
                render: (row: ReworkItemResponse) =>
                  row.disposition === 'REWORK_REQUIRED' && !row.decision ? (
                    <Button size="sm" variant="primary" onClick={() => setShowReworkModal({ rework: row })}>
                      Resolve Rework
                    </Button>
                  ) : (
                    <span className="text-[var(--color-text-muted)] text-caption">Resolved</span>
                  ),
              },
            ]}
            data={reworkQuery.data || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No records found"
            ariaLabel="Rework items"
          />
        </div>
      )}

      {showInspectionModal && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--color-bg-modal-backdrop)] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-qc-inspection-title"
        >
          <div ref={inspectionModalRef} className="bg-[var(--color-bg-surface)] rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto border border-[var(--color-border-subtle)]">
            <div className="p-6 border-b border-[var(--color-border-default)] flex items-center justify-between sticky top-0 bg-[var(--color-bg-surface)] z-10">
              <h3 id="new-qc-inspection-title" className="text-heading-md text-[var(--color-text-primary)]">
                New QC Inspection
              </h3>
              <button
                type="button"
                onClick={() => setShowInspectionModal(false)}
                className="p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-secondary)] rounded focus-ring"
                disabled={createInspectionMutation.isPending}
                aria-label="Close modal"
              >
                <XCircle className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <QuantityInput
                  label="Checked Qty"
                  unit="Units"
                  value={inspectionForm.checked_qty}
                  onChange={(v) => setInspectionForm((prev) => ({ ...prev, checked_qty: v }))}
                  required
                  min={1}
                  error={inspectionErrors.checked_qty}
                />
                <QuantityInput
                  label="Approved Qty"
                  unit="Units"
                  value={inspectionForm.approved_qty}
                  onChange={(v) => setInspectionForm((prev) => ({ ...prev, approved_qty: v }))}
                  min={0}
                  error={inspectionErrors.approved_qty}
                />
                <QuantityInput
                  label="Hold Qty"
                  unit="Units"
                  value={inspectionForm.hold_qty}
                  onChange={(v) => setInspectionForm((prev) => ({ ...prev, hold_qty: v }))}
                  min={0}
                  error={inspectionErrors.hold_qty}
                />
              </div>

              <div>
                <label className="label">Hold Items (if any)</label>
                <div className="space-y-3">
                  {inspectionForm.holds.map((hold, index) => (
                    <div key={`${hold.reference_no}-${index}`} className="flex items-center gap-2 p-3 bg-[var(--color-bg-primary)] rounded-lg">
                      <span className="font-mono text-body-sm text-[var(--color-text-primary)]">{hold.reference_no}</span>
                      <span className="text-body-sm text-[var(--color-text-secondary)]">Quantity: {hold.quantity}</span>
                      <span className="text-sm text-[var(--color-text-secondary)] flex-1 truncate">{hold.reason}</span>
                      <button onClick={() => handleRemoveHold(index)} className="text-[var(--color-status-danger-text)] hover:text-[var(--color-status-danger-text)]">
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={holdForm.reference_no}
                      onChange={(e) => setHoldForm((prev) => ({ ...prev, reference_no: e.target.value }))}
                      placeholder="Enter hold reference"
                      className="input flex-1"
                    />
                    <input
                      type="number"
                      value={holdForm.quantity}
                      onChange={(e) => setHoldForm((prev) => ({ ...prev, quantity: Number(e.target.value) }))}
                      className="input w-24"
                      min={1}
                    />
                    <input
                      type="text"
                      value={holdForm.reason}
                      onChange={(e) => setHoldForm((prev) => ({ ...prev, reason: e.target.value }))}
                      placeholder="Reason for hold"
                      className="input flex-1"
                    />
                    <button type="button" onClick={handleAddHold} className="btn-secondary">
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                  {inspectionErrors.holds && (
                    <p className="text-sm text-[var(--color-status-danger-text)]" role="alert">
                      {inspectionErrors.holds}
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label className="label">Comments</label>
                <textarea
                  value={inspectionForm.comments}
                  onChange={(e) => setInspectionForm((prev) => ({ ...prev, comments: e.target.value }))}
                  className="input"
                  rows={3}
                  placeholder="Inspection notes..."
                />
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-[var(--color-border-default)]">
                <button
                  onClick={() => setShowInspectionModal(false)}
                  className="btn-secondary"
                  disabled={createInspectionMutation.isPending}
                >
                  Cancel
                </button>
                <button
                  onClick={handleInspectionSubmit}
                  className="btn-primary"
                  disabled={createInspectionMutation.isPending}
                >
                  {createInspectionMutation.isPending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <ClipboardCheck className="w-4 h-4 mr-2" />
                      Save Inspection
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showReworkModal && (
        <div
          className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--color-bg-modal-backdrop)] p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resolve-rework-title"
        >
          <div ref={reworkModalRef} className="bg-[var(--color-bg-surface)] rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-[var(--color-border-subtle)]">
            <div className="p-6 border-b border-[var(--color-border-default)]">
              <h3 id="resolve-rework-title" className="text-heading-md text-[var(--color-text-primary)]">
                Resolve Rework: {showReworkModal.rework.reference_no}
              </h3>
            </div>
            <ReworkResolutionForm
              rework={showReworkModal.rework}
              onClose={() => setShowReworkModal(null)}
              onSubmit={handleReworkSubmit}
              isLoading={resolveReworkMutation.isPending}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function ReworkResolutionForm({
  rework,
  onClose,
  onSubmit,
  isLoading,
}: {
  rework: ReworkItemResponse;
  onClose: () => void;
  onSubmit: (data: ReworkResolution) => void;
  isLoading: boolean;
}) {
  const [formData, setFormData] = useState<ReworkResolution>({
    corrective_action: '',
    decision: 'RELEASED',
    comments: '',
    expected_version: rework.version,
  });
  const [showScrapConfirm, setShowScrapConfirm] = useState(false);

  const submitResolution = () => onSubmit(formData);

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (formData.decision === 'REJECTED') {
          setShowScrapConfirm(true);
        } else {
          submitResolution();
        }
      }}
      className="p-6 space-y-4"
    >
      <div className="bg-[var(--color-bg-primary)] p-4 rounded-lg">
        <p className="text-sm text-[var(--color-text-secondary)]">
          <strong>Original Quantity:</strong> {rework.quantity}
        </p>
        <p className="text-sm text-[var(--color-text-secondary)]">
          <strong>Reason:</strong> {rework.reason}
        </p>
      </div>

      <div>
        <label className="label">
          Corrective Action Taken <span className="text-[var(--color-status-danger-text)]">*</span>
        </label>
        <textarea
          value={formData.corrective_action}
          onChange={(e) => setFormData((prev) => ({ ...prev, corrective_action: e.target.value }))}
          className="input"
          rows={3}
          placeholder="Describe the corrective action performed..."
          required
        />
      </div>

      <div>
        <label className="label">
          Decision <span className="text-[var(--color-status-danger-text)]">*</span>
        </label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              value="RELEASED"
              checked={formData.decision === 'RELEASED'}
              onChange={() => setFormData((prev) => ({ ...prev, decision: 'RELEASED' }))}
              className="text-[var(--color-brand-primary)] focus:ring-[var(--color-brand-primary)]"
            />
            <span className="text-[var(--color-status-success-text)] font-medium">Release (Pass QC)</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="radio"
              value="REJECTED"
              checked={formData.decision === 'REJECTED'}
              onChange={() => setFormData((prev) => ({ ...prev, decision: 'REJECTED' }))}
              className="text-[var(--color-status-danger-text)] focus:ring-[var(--color-status-danger-text)]"
            />
            <span className="text-[var(--color-status-danger-text)] font-medium">Reject (Scrap)</span>
          </label>
        </div>
      </div>

      <div>
        <label className="label">Comments</label>
        <textarea
          value={formData.comments || ''}
          onChange={(e) => setFormData((prev) => ({ ...prev, comments: e.target.value }))}
          className="input"
          rows={3}
          placeholder="Additional notes..."
        />
      </div>

      <div className="flex justify-end gap-3 pt-4 border-t border-[var(--color-border-subtle)]">
        <button type="button" onClick={onClose} className="btn-secondary" disabled={isLoading}>
          Cancel
        </button>
        <button
          type="submit"
          className={formData.decision === 'RELEASED' ? 'btn-success' : 'btn-danger'}
          disabled={isLoading || !formData.corrective_action.trim() || !rework?.id}
        >
          {isLoading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin mr-2" />
              Processing...
            </>
          ) : formData.decision === 'RELEASED' ? (
            <>
              <CheckCircle className="w-4 h-4 mr-2" />
              Release to Packing
            </>
          ) : (
            <>
              <XCircle className="w-4 h-4 mr-2" />
              Reject & Scrap
            </>
          )}
        </button>
      </div>
      <ConfirmModal
        isOpen={showScrapConfirm}
        onClose={() => setShowScrapConfirm(false)}
        onConfirm={() => {
          setShowScrapConfirm(false);
          submitResolution();
        }}
        title="Reject and scrap this item?"
        message={`This will permanently scrap ${rework.quantity} unit(s) from rework reference ${rework.reference_no}. This action cannot be undone.`}
        confirmText="Reject & Scrap"
        cancelText="Cancel"
        loading={isLoading}
      />
    </form>
  );
}
