import { useCallback, useEffect, useState } from 'react';
import { DollarSign, RefreshCw } from 'lucide-react';
import { useAppToast } from '../../../App';
import { Button } from '../../../shared/components/ui/Button';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useRawMaterialService, type InventoryValuationSummary } from '../../../shared/hooks/useRawMaterialService';
import type { RawMaterialItem, StockAvailabilityItem } from '../../../shared/api/endpoints';

export function StockValuationPage() {
  const toast = useAppToast();
  const { listMaterials, getAvailability, getValuation } = useRawMaterialService();
  const [valuation, setValuation] = useState<InventoryValuationSummary | null>(null);
  const [materials, setMaterials] = useState<RawMaterialItem[]>([]);
  const [availability, setAvailability] = useState<StockAvailabilityItem[]>([]);

  const loadData = useCallback(async () => {
    try {
      const [val, mats, avail] = await Promise.all([getValuation(), listMaterials(), getAvailability()]);
      setValuation(val);
      setMaterials(mats);
      setAvailability(avail);
    } catch (err) {
      toast.error('Load Failed', getApiErrorMessage(err, 'Could not load valuation'));
    }
  }, [getAvailability, getValuation, listMaterials, toast]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const costMap = new Map(materials.map((m) => [m.id, m.unit_cost || 0]));

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--color-text-primary)] flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-600" />
            Stock Valuation
          </h1>
          <p className="text-xs text-[var(--color-text-muted)]">
            Inventory valuation summary across raw glass sheets, spacers, sealants, and consumables.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void loadData()} leftIcon={<RefreshCw className="w-4 h-4" />}>
          Refresh
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total SKUs</div>
          <div className="text-2xl font-bold mt-1">{valuation?.totalSkus ?? materials.length}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Qty On Hand</div>
          <div className="text-2xl font-bold mt-1">{Number(valuation?.totalQtyOnHand ?? 0).toFixed(2)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Qty Reserved</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">{Number(valuation?.totalQtyReserved ?? 0).toFixed(2)}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Valuation</div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">{Number(valuation?.totalValuation ?? 0).toFixed(2)}</div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 border-b text-slate-600 text-left">
            <tr>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Material</th>
              <th className="px-4 py-3">On Hand</th>
              <th className="px-4 py-3">Unit Cost</th>
              <th className="px-4 py-3">Total Value</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {availability.map((item) => {
              const unitCost = costMap.get(item.material_id) || 0;
              return (
                <tr key={item.material_id}>
                  <td className="px-4 py-3 font-mono text-xs">{item.material_code}</td>
                  <td className="px-4 py-3 font-medium">{item.material_name}</td>
                  <td className="px-4 py-3">{item.total_on_hand} {item.unit_of_measure}</td>
                  <td className="px-4 py-3">{Number(unitCost).toFixed(2)}</td>
                  <td className="px-4 py-3 font-semibold">{(item.total_on_hand * unitCost).toFixed(2)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
