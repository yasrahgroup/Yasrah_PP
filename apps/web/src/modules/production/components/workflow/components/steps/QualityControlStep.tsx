import { ArrowRight, ExternalLink } from 'lucide-react';

const HOLD_EXCEPTIONS = [
  { ref: 'RW-1048-01', product: 'DGU 1200 × 1800 mm', qty: '1 unit', reason: 'Primary seal butyl gap detected' },
  { ref: 'RW-1048-02', product: 'DGU 1200 × 1800 mm', qty: '1 unit', reason: 'Secondary silicone seal underfill' },
] as const;

export function QualityControlStep({
  onOpenQcScreen,
  onNextStep,
}: {
  onOpenQcScreen: () => void;
  onNextStep: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Step 7 · Quality Control</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            QC records inspected, approved and held units. Business rule enforced: Checked Quantity = Approved + Held.
          </p>
        </div>
        <span className="bg-amber-100 text-amber-900 text-xs font-bold px-3 py-1 rounded-full border border-amber-300">
          22 Passed / 2 Held
        </span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <span className="text-xs text-gray-500 block">Presented for QC</span>
          <span className="text-2xl font-bold text-gray-900">24 units</span>
          <span className="text-[10px] text-gray-400 block mt-0.5">From IGU Assembly</span>
        </div>
        <div className="card p-4 bg-emerald-50/50 border-emerald-200">
          <span className="text-xs text-emerald-800 font-semibold block">QC Approved</span>
          <span className="text-2xl font-bold text-emerald-700">22 units</span>
          <span className="text-[10px] text-emerald-600 block mt-0.5">Available for packing</span>
        </div>
        <div className="card p-4 bg-red-50/50 border-red-200">
          <span className="text-xs text-red-800 font-semibold block">Held for Rework</span>
          <span className="text-2xl font-bold text-red-700">2 units</span>
          <span className="text-[10px] text-red-600 block mt-0.5">Sealant defects logged</span>
        </div>
        <div className="card p-4 bg-amber-50/50 border-amber-200">
          <span className="text-xs text-amber-800 font-semibold block">To Be Inspected</span>
          <span className="text-2xl font-bold text-amber-700">16 units</span>
          <span className="text-[10px] text-amber-600 block mt-0.5">Remaining from order</span>
        </div>
      </div>

      <div className="card space-y-4">
        <h3 className="font-bold text-gray-900 text-sm border-b pb-2">Quality Control · Inspection & Form</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="label">QC Work Center</label>
            <input className="input bg-gray-50" defaultValue="WC-QC-01" readOnly />
          </div>
          <div>
            <label className="label">Checked Quantity (Inspected)</label>
            <input className="input font-bold" defaultValue="24 units" readOnly />
          </div>
          <div>
            <label className="label">Inspector</label>
            <input className="input bg-gray-50" defaultValue="Mohammed · OP-005" readOnly />
          </div>
          <div>
            <label className="label">Approved Quantity</label>
            <input className="input font-bold text-emerald-700" defaultValue="22 units" readOnly />
          </div>
          <div>
            <label className="label">Inspection Started · AUTO</label>
            <input className="input bg-gray-50 font-mono" defaultValue="24 Oct 2026 · 14:00:21" readOnly />
          </div>
          <div>
            <label className="label">Rework / Hold Quantity</label>
            <input className="input font-bold text-red-700" defaultValue="2 units" readOnly />
          </div>
          <div>
            <label className="label">Inspection Closed · AUTO</label>
            <input className="input bg-gray-50 font-mono text-amber-700" defaultValue="— Pending final QC CLOSE scan" readOnly />
          </div>
          <div>
            <label className="label">Department Comments</label>
            <input
              className="input"
              defaultValue="22 IGUs passed. Two units held due to sealant issues; send for corrective rework."
              readOnly
            />
          </div>
        </div>

        <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900">
          <span className="font-bold">Hold / rework rule:</span> Two held units cannot be released to packing until corrective work and QC reinspection are approved. End time remains blank while the department is open.
        </div>
      </div>

      <div className="card space-y-3">
        <h3 className="font-bold text-gray-900 text-sm">Held Units · Exception Log</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-gray-500 uppercase text-[10px]">
                <th className="text-left py-2">Hold Reference</th>
                <th className="text-left py-2">Product</th>
                <th className="text-left py-2">Qty</th>
                <th className="text-left py-2">Reason</th>
                <th className="text-left py-2">Disposition</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {HOLD_EXCEPTIONS.map((item) => (
                <tr key={item.ref}>
                  <td className="py-2.5 font-mono font-bold text-blue-900">{item.ref}</td>
                  <td className="py-2.5">{item.product}</td>
                  <td className="py-2.5 font-bold">{item.qty}</td>
                  <td className="py-2.5">{item.reason}</td>
                  <td className="py-2.5">
                    <span className="bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded text-[10px] font-bold">
                      Rework required
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-between items-center pt-2">
        <button onClick={onOpenQcScreen} className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 text-blue-700">
          <ExternalLink className="w-3.5 h-3.5" /> Open QC Inspection Screen
        </button>
        <button onClick={onNextStep} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
          Next: Step 8 · Packing and Dispatch <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
