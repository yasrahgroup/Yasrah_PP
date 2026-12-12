import { useCallback, useEffect, useState } from 'react';
import { ArrowLeftRight, Plus, RefreshCw } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { Input } from '../../../shared/components/ui/Input';
import { Modal } from '../../../shared/components/ui/Modal';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useRawMaterialService } from '../../../shared/hooks/useRawMaterialService';
import type { RawMaterialItem, StockAvailabilityItem } from '../../../shared/api/endpoints';

export function StockTransfersPage() {
  const toast = useAppToast();
  const { listMaterials, getAvailability, createMovement } = useRawMaterialService();
  const [modalOpen, setModalOpen] = useState(false);
  const [materials, setMaterials] = useState<RawMaterialItem[]>([]);
  const [availability, setAvailability] = useState<StockAvailabilityItem[]>([]);
  const [materialId, setMaterialId] = useState('');
  const [fromLocation, setFromLocation] = useState('MAIN');
  const [toLocation, setToLocation] = useState('CUTTING-BAY');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [mats, avail] = await Promise.all([listMaterials(), getAvailability()]);
      setMaterials(mats);
      setAvailability(avail);
    } catch (err) {
      toast.error('Load Failed', getApiErrorMessage(err, 'Could not load stock'));
    }
  }, [getAvailability, listMaterials, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleTransfer = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!materialId) return;
    setSubmitting(true);
    try {
      await createMovement({
        material_id: materialId,
        movement_type: 'TRANSFER',
        quantity: Number(quantity),
        from_location: fromLocation,
        to_location: toLocation,
        notes: notes || `Transfer ${fromLocation} -> ${toLocation}`,
      });
      toast.success('Transferred', 'Stock transfer completed');
      setModalOpen(false);
      await loadData();
    } catch (err) {
      toast.error('Transfer Failed', getApiErrorMessage(err, 'Could not transfer stock'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)] flex items-center gap-2">
            <ArrowLeftRight className="w-5 h-5 text-indigo-600" />
            Stock Transfers
          </h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Transfer raw glass sheets and consumables between warehouse locations and production bays.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} leftIcon={<RefreshCw className="w-4 h-4" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => setModalOpen(true)} leftIcon={<Plus className="w-4 h-4" />}>
            New Transfer
          </Button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b text-slate-600 text-left">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3">On Hand</th>
              <th className="px-4 py-3">Locations</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {availability.map((item) => (
              <tr key={item.material_id}>
                <td className="px-4 py-3 font-mono text-xs">{item.material_code}</td>
                <td className="px-4 py-3 font-medium">{item.material_name}</td>
                <td className="px-4 py-3">{item.total_on_hand} {item.unit_of_measure}</td>
                <td className="px-4 py-3 text-xs text-slate-500">
                  {item.stock_entries?.map((s) => `${s.location || 'MAIN'}: ${s.quantity_on_hand}`).join(', ') || 'MAIN'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Inter-Location Stock Transfer">
        <form onSubmit={handleTransfer} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Material</label>
            <select className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" value={materialId} onChange={(e) => setMaterialId(e.target.value)} required>
              <option value="">Select Material...</option>
              {materials.map((m) => <option key={m.id} value={m.id}>{m.code} - {m.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="From Location" value={fromLocation} onChange={(e) => setFromLocation(e.target.value)} required />
            <Input label="To Location" value={toLocation} onChange={(e) => setToLocation(e.target.value)} required />
          </div>
          <Input label="Quantity" type="number" min="0.01" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          <Input label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Execute Transfer</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
