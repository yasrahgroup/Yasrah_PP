import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Plus, RefreshCw, Scale, Search, ShieldAlert, SlidersHorizontal, XCircle } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { Input } from '../../../shared/components/ui/Input';
import { Modal } from '../../../shared/components/ui/Modal';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useRawMaterialService } from '../../../shared/hooks/useRawMaterialService';
import { inventoryExtApi, type RawMaterialItem, type StockAvailabilityItem } from '../../../shared/api/endpoints';
import { PermissionGate } from '../../../platform/authorization/PermissionGate';

type AdjTab = 'requests' | 'reconciliation' | 'stock';

interface StockAdjustmentRequestItem {
  id: string;
  requestNo: string;
  materialId: string;
  location?: string;
  currentQty: number;
  targetQty: number;
  deltaQty: number;
  reason?: string;
  status: string;
  requestedBy: string;
  approvedBy?: string | null;
}

interface ReconciliationLineItem {
  materialId: string;
  materialCode: string;
  materialName: string;
  stockOnHand: number;
  ledgerNetQty: number;
  varianceQty: number;
  reconciled: boolean;
}

interface InventoryReconciliationReport {
  reconciledAt: string;
  totalSkus: number;
  matchedSkus: number;
  varianceSkus: number;
  totalAbsoluteVariance: number;
  lines: ReconciliationLineItem[];
}

export function StockAdjustmentsPage() {
  const toast = useAppToast();
  const { listMaterials, getAvailability } = useRawMaterialService();
  const [tab, setTab] = useState<AdjTab>('requests');
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [materials, setMaterials] = useState<RawMaterialItem[]>([]);
  const [availability, setAvailability] = useState<StockAvailabilityItem[]>([]);
  const [requests, setRequests] = useState<StockAdjustmentRequestItem[]>([]);
  const [reconciliation, setReconciliation] = useState<InventoryReconciliationReport | null>(null);
  const [materialId, setMaterialId] = useState('');
  const [targetQty, setTargetQty] = useState('0');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [mats, avail, reqs, recon] = await Promise.all([
        listMaterials(),
        getAvailability(),
        inventoryExtApi.listAdjustmentRequests().catch(() => []),
        inventoryExtApi.getReconciliation().catch(() => null),
      ]);
      setMaterials(mats);
      setAvailability(avail);
      setRequests(reqs);
      setReconciliation(recon);
    } catch (err) {
      toast.error('Load Failed', getApiErrorMessage(err, 'Could not load stock adjustment data'));
    }
  }, [getAvailability, listMaterials, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!materialId) return;
    setSubmitting(true);
    try {
      await inventoryExtApi.createAdjustmentRequest({
        materialId,
        location: 'MAIN',
        targetQty: Number(targetQty),
        reason: notes.trim() || 'Cycle count variance',
      });
      toast.success('Adjustment Requested', 'Submitted for Maker-Checker approval');
      setModalOpen(false);
      setNotes('');
      await loadData();
    } catch (err) {
      toast.error('Request Failed', getApiErrorMessage(err, 'Could not submit adjustment request'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (id: string) => {
    try {
      await inventoryExtApi.approveAdjustmentRequest(id);
      toast.success('Adjustment Approved', 'Stock balance and movement ledger updated.');
      await loadData();
    } catch (err) {
      toast.error('Approval Blocked', getApiErrorMessage(err, 'Maker-Checker or permission restriction prevented approval.'));
    }
  };

  const handleReject = async (id: string) => {
    try {
      await inventoryExtApi.rejectAdjustmentRequest(id, 'Rejected by warehouse manager');
      toast.info('Adjustment Rejected', 'Stock balance left unchanged.');
      await loadData();
    } catch (err) {
      toast.error('Reject Failed', getApiErrorMessage(err, 'Could not reject request'));
    }
  };

  const filtered = availability.filter((item) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return item.material_code.toLowerCase().includes(q) || item.material_name.toLowerCase().includes(q);
  });

  const materialNameById = new Map(materials.map((m) => [m.id, `${m.code} — ${m.name}`]));

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)] flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-blue-600" />
            Stock Adjustments &amp; Ledger Reconciliation
          </h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Two-step Maker-Checker stock adjustment approvals with ledger-to-stock balance reconciliation.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} leftIcon={<RefreshCw className="w-4 h-4" />}>
            Refresh
          </Button>
          <PermissionGate permissions="inventory:write">
            <Button size="sm" onClick={() => setModalOpen(true)} leftIcon={<Plus className="w-4 h-4" />}>
              Request Adjustment
            </Button>
          </PermissionGate>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {([
          ['requests', `Approval Queue (${requests.filter((r) => r.status === 'PENDING_APPROVAL').length} pending)`],
          ['reconciliation', 'Ledger Reconciliation'],
          ['stock', 'Current On-Hand Stock'],
        ] as const).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 rounded-md text-sm font-medium transition-colors ${
              tab === key
                ? 'bg-[var(--color-brand-primary)] text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'requests' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b text-slate-600 text-left">
              <tr>
                <th className="px-4 py-3">Request #</th>
                <th className="px-4 py-3">Material</th>
                <th className="px-4 py-3">Current → Target</th>
                <th className="px-4 py-3">Delta</th>
                <th className="px-4 py-3">Reason</th>
                <th className="px-4 py-3">Requested By</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Checker Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {requests.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-mono text-xs font-semibold">{r.requestNo}</td>
                  <td className="px-4 py-3">{materialNameById.get(r.materialId) || r.materialId}</td>
                  <td className="px-4 py-3 font-mono text-xs">{r.currentQty} → {r.targetQty}</td>
                  <td className={`px-4 py-3 font-mono text-xs font-semibold ${Number(r.deltaQty) >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>
                    {Number(r.deltaQty) >= 0 ? '+' : ''}{r.deltaQty}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{r.reason}</td>
                  <td className="px-4 py-3 text-xs">{r.requestedBy}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status === 'APPROVED' ? 'COMPLETED' : r.status === 'REJECTED' ? 'CANCELLED' : 'PENDING'} />
                  </td>
                  <td className="px-4 py-3">
                    {r.status === 'PENDING_APPROVAL' ? (
                      <PermissionGate
                        permissions="inventory.stock.adjustment.approve"
                        sodOperation="STOCK_ADJUSTMENT_APPROVE"
                        initiatorUserId={r.requestedBy}
                        fallback={
                          <span className="inline-flex items-center gap-1 text-xs text-amber-700">
                            <ShieldAlert className="w-3.5 h-3.5" /> Checker required
                          </span>
                        }
                      >
                        <div className="flex gap-1.5">
                          <Button size="sm" variant="primary" onClick={() => void handleApprove(r.id)}>
                            <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Approve
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => void handleReject(r.id)}>
                            <XCircle className="w-3.5 h-3.5 mr-1" /> Reject
                          </Button>
                        </div>
                      </PermissionGate>
                    ) : (
                      <span className="text-xs text-slate-500">By {r.approvedBy || '-'}</span>
                    )}
                  </td>
                </tr>
              ))}
              {requests.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No stock adjustment requests yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reconciliation' && (
        <div className="space-y-4">
          {reconciliation && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="card-sm"><div className="text-xs text-slate-500">Total SKUs Audited</div><div className="text-xl font-bold mt-1">{reconciliation.totalSkus}</div></div>
              <div className="card-sm"><div className="text-xs text-slate-500">Reconciled SKUs</div><div className="text-xl font-bold text-emerald-600 mt-1">{reconciliation.matchedSkus}</div></div>
              <div className="card-sm"><div className="text-xs text-slate-500">Variance SKUs</div><div className="text-xl font-bold text-amber-600 mt-1">{reconciliation.varianceSkus}</div></div>
              <div className="card-sm"><div className="text-xs text-slate-500">Total Abs Variance</div><div className="text-xl font-bold mt-1">{Number(reconciliation.totalAbsoluteVariance || 0).toFixed(2)}</div></div>
            </div>
          )}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-slate-600 text-left">
                <tr>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Material</th>
                  <th className="px-4 py-3">Stock On Hand</th>
                  <th className="px-4 py-3">Ledger Net Sum</th>
                  <th className="px-4 py-3">Variance</th>
                  <th className="px-4 py-3">Reconciled</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {(reconciliation?.lines || []).map((line) => (
                  <tr key={line.materialId}>
                    <td className="px-4 py-3 font-mono text-xs">{line.materialCode}</td>
                    <td className="px-4 py-3 font-medium">{line.materialName}</td>
                    <td className="px-4 py-3">{Number(line.stockOnHand).toFixed(2)}</td>
                    <td className="px-4 py-3">{Number(line.ledgerNetQty).toFixed(2)}</td>
                    <td className={`px-4 py-3 font-mono text-xs font-semibold ${line.reconciled ? 'text-emerald-700' : 'text-red-600'}`}>
                      {Number(line.varianceQty).toFixed(2)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={line.reconciled ? 'badge-success' : 'badge-danger'}>
                        <Scale className="w-3 h-3 inline mr-1" />
                        {line.reconciled ? 'Matched' : 'Variance'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'stock' && (
        <>
          <div className="max-w-sm">
            <Input
              placeholder="Search material..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              leftIcon={<Search className="w-4 h-4" />}
            />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b text-slate-600 text-left">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">On Hand</th>
                  <th className="px-4 py-3">Reserved</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((item) => (
                  <tr key={item.material_id}>
                    <td className="px-4 py-3 font-mono text-xs">{item.material_code}</td>
                    <td className="px-4 py-3 font-medium">{item.material_name}</td>
                    <td className="px-4 py-3">{item.total_on_hand} {item.unit_of_measure}</td>
                    <td className="px-4 py-3">{item.total_reserved}</td>
                    <td className="px-4 py-3"><StatusBadge status={item.low_stock ? 'ON_HOLD' : 'ACTIVE'} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Request Stock Adjustment (Maker-Checker)">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Material</label>
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm"
              value={materialId}
              onChange={(e) => {
                setMaterialId(e.target.value);
                const found = availability.find((a) => a.material_id === e.target.value);
                if (found) setTargetQty(String(found.total_on_hand));
              }}
              required
            >
              <option value="">Select Material...</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>{m.code} - {m.name}</option>
              ))}
            </select>
          </div>
          <Input label="Counted Target Quantity" type="number" step="0.01" min="0" value={targetQty} onChange={(e) => setTargetQty(e.target.value)} required />
          <Input label="Cycle Count Reason / Variance Note" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Physical count variance in Rack A" required />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Submit for Approval</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
