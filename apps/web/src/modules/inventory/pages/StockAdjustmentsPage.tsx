import { useEffect, useState } from 'react';
import { Plus, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { Input } from '../../../shared/components/ui/Input';
import { Modal } from '../../../shared/components/ui/Modal';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useRawMaterialService } from '../../../shared/hooks/useRawMaterialService';
import type { RawMaterialItem, StockAvailabilityItem } from '../../../shared/api/endpoints';

export function StockAdjustmentsPage() {
  const toast = useAppToast();
  const { listMaterials, getAvailability, createMovement } = useRawMaterialService();
  const [searchTerm, setSearchTerm] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [materials, setMaterials] = useState<RawMaterialItem[]>([]);
  const [availability, setAvailability] = useState<StockAvailabilityItem[]>([]);
  const [materialId, setMaterialId] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [mats, avail] = await Promise.all([listMaterials(), getAvailability()]);
      setMaterials(mats);
      setAvailability(avail);
    } catch (err) {
      toast.error('Load Failed', getApiErrorMessage(err, 'Could not load stock data'));
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!materialId) return;
    setSubmitting(true);
    try {
      await createMovement({
        material_id: materialId,
        movement_type: 'ADJUSTMENT',
        quantity: Number(quantity),
        reference_type: 'CYCLE_COUNT',
        notes: notes || 'Stock adjustment',
      });
      toast.success('Adjusted', 'Stock adjustment recorded');
      setModalOpen(false);
      setNotes('');
      await loadData();
    } catch (err) {
      toast.error('Adjustment Failed', getApiErrorMessage(err, 'Could not adjust stock'));
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = availability.filter((item) => {
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return item.material_code.toLowerCase().includes(q) || item.material_name.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)] flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-blue-600" />
            Stock Adjustments
          </h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Cycle count corrections and physical inventory adjustments.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void loadData()} leftIcon={<RefreshCw className="w-4 h-4" />}>
            Refresh
          </Button>
          <Button size="sm" onClick={() => setModalOpen(true)} leftIcon={<Plus className="w-4 h-4" />}>
            New Adjustment
          </Button>
        </div>
      </div>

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

      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Record Stock Adjustment">
        <form onSubmit={handleCreate} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Material</label>
            <select className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" value={materialId} onChange={(e) => setMaterialId(e.target.value)} required>
              <option value="">Select Material...</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>{m.code} - {m.name}</option>
              ))}
            </select>
          </div>
          <Input label="Quantity" type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          <Input label="Reason / Reference" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Cycle count variance" required />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={submitting}>Apply Adjustment</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
