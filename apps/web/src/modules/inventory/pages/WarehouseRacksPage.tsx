import { useCallback, useEffect, useState } from 'react';
import { Grid3x3, Plus, RefreshCw } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { Input } from '../../../shared/components/ui/Input';
import { Modal } from '../../../shared/components/ui/Modal';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useRawMaterialService, type WarehouseRack } from '../../../shared/hooks/useRawMaterialService';

export function WarehouseRacksPage() {
  const toast = useAppToast();
  const { listRacks, createRack } = useRawMaterialService();
  const [racks, setRacks] = useState<WarehouseRack[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [rackCode, setRackCode] = useState('');
  const [zone, setZone] = useState('A-FRAME');
  const [capacityQty, setCapacityQty] = useState('100');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setRacks(await listRacks());
    } catch (err) {
      toast.error('Load Failed', getApiErrorMessage(err, 'Could not load racks'));
    }
  }, [listRacks, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createRack({ rackCode, zone, capacityQty: Number(capacityQty), notes });
      toast.success('Rack Created', `Rack ${rackCode} created`);
      setModalOpen(false);
      setRackCode('');
      setNotes('');
      await loadData();
    } catch (err) {
      toast.error('Create Failed', getApiErrorMessage(err, 'Could not create rack'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)] flex items-center gap-2">
            <Grid3x3 className="w-5 h-5 text-blue-600" />
            Warehouse Racks & Locations
          </h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Manage A-frame glass racks, storage zones, and capacity utilization.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} leftIcon={<RefreshCw className="w-4 h-4" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => setModalOpen(true)} leftIcon={<Plus className="w-4 h-4" />}>
            Add Rack
          </Button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b text-slate-600 text-left">
            <tr>
              <th className="px-4 py-3">Rack Code</th>
              <th className="px-4 py-3">Zone</th>
              <th className="px-4 py-3">Capacity</th>
              <th className="px-4 py-3">Current Qty</th>
              <th className="px-4 py-3">Notes</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {racks.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">No racks configured yet.</td></tr>
            ) : racks.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-mono font-medium">{r.rackCode}</td>
                <td className="px-4 py-3">{r.zone || '-'}</td>
                <td className="px-4 py-3">{r.capacityQty}</td>
                <td className="px-4 py-3">{r.currentQty}</td>
                <td className="px-4 py-3 text-slate-500">{r.notes || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Add Warehouse Rack">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Rack Code" value={rackCode} onChange={(e) => setRackCode(e.target.value)} placeholder="e.g. RACK-A01" required />
          <Input label="Zone" value={zone} onChange={(e) => setZone(e.target.value)} placeholder="e.g. A-FRAME" />
          <Input label="Capacity Qty" type="number" min="1" value={capacityQty} onChange={(e) => setCapacityQty(e.target.value)} required />
          <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Save Rack</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
