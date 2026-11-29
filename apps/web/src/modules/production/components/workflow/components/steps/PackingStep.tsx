import { ArrowRight, ExternalLink } from 'lucide-react';

export function PackingStep({
  onOpenPackingScreen,
  onNextStep,
}: {
  onOpenPackingScreen: () => void;
  onNextStep: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Step 8 · Packing and Dispatch</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Packing scans the job-card QR, captures start time and records rack number and remarks. Enforces QC release limits.
          </p>
        </div>
        <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-1 rounded">In Progress</span>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <span className="text-xs text-gray-500 block">Packing Target</span>
          <span className="text-2xl font-bold text-gray-900">40 units</span>
          <span className="text-[10px] text-gray-400 block mt-0.5">Final dispatch quantity</span>
        </div>
        <div className="card p-4 bg-emerald-50/50 border-emerald-200">
          <span className="text-xs text-emerald-800 font-semibold block">Packed</span>
          <span className="text-2xl font-bold text-emerald-700">20 units</span>
          <span className="text-[10px] text-emerald-600 block mt-0.5">Rack D-14</span>
        </div>
        <div className="card p-4 bg-blue-50/50 border-blue-200">
          <span className="text-xs text-blue-800 font-semibold block">QC Approved Stock</span>
          <span className="text-2xl font-bold text-blue-900">22 units</span>
          <span className="text-[10px] text-blue-600 block mt-0.5">Remaining packable: 2 units</span>
        </div>
        <div className="card p-4 bg-amber-50/50 border-amber-200">
          <span className="text-xs text-amber-800 font-semibold block">Blocked from Packing</span>
          <span className="text-2xl font-bold text-amber-700">18 units</span>
          <span className="text-[10px] text-amber-600 block mt-0.5">16 pending + 2 in rework</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card space-y-4">
          <h3 className="font-bold text-gray-900 text-sm">Packing Station · Job Progress</h3>
          <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
            <div className="font-bold">✓ Packing START scan validated</div>
            One job-card QR · Station WC-PACK-01 · Operator Suresh (OP-006)
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-gray-50 rounded border">
              <span className="text-gray-500 block text-[10px] uppercase">START · AUTO CAPTURED</span>
              <span className="font-mono font-bold text-gray-900">24 Oct 2026 · 16:00:18</span>
              <span className="text-[10px] text-gray-400 block">🔒 Read-only</span>
            </div>
            <div className="p-3 bg-gray-50 rounded border">
              <span className="text-gray-500 block text-[10px] uppercase">END · AUTO CAPTURED</span>
              <span className="font-mono font-bold text-amber-700">— Pending CLOSE scan</span>
              <span className="text-[10px] text-gray-400 block">🔒 Read-only</span>
            </div>
          </div>
          <div className="space-y-3 text-xs">
            <div>
              <label className="label">Packed Quantity</label>
              <input className="input font-bold" defaultValue="20 units" readOnly />
            </div>
            <div>
              <label className="label">Rack Number</label>
              <input className="input font-bold" defaultValue="D-14" readOnly />
            </div>
            <div>
              <label className="label">Packing Comments</label>
              <input
                className="input"
                defaultValue="20 approved IGUs packed on rack D-14; balance pending QC clearance."
                readOnly
              />
            </div>
          </div>
        </div>

        <div className="card space-y-4 flex flex-col justify-between">
          <div>
            <h3 className="font-bold text-gray-900 text-sm mb-3">Packing Release Control</h3>
            <div className="text-lg font-bold text-gray-900 mb-1">20 / 40 units packed</div>
            <div className="h-3 bg-gray-100 rounded-full overflow-hidden mb-4">
              <div className="h-full bg-blue-600 rounded-full" style={{ width: '50%' }} />
            </div>
            <div className="p-3.5 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900 space-y-1 mb-4">
              <div className="font-bold">QC authorization is mandatory.</div>
              <div>
                Packable Quantity = QC-Released Quantity (22) - Already-Packed Quantity (20) = 2 units maximum. System strictly prevents packing the remaining 18 units until rework and final QC pass.
              </div>
            </div>
          </div>
          <div className="p-3.5 bg-blue-50 border border-blue-200 rounded text-xs text-blue-950">
            <span className="font-semibold">Next:</span> Proceed to Step 9 to resolve held rework and release the order balance.
          </div>
        </div>
      </div>

      <div className="flex justify-between items-center pt-2">
        <button
          onClick={onOpenPackingScreen}
          className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 text-blue-700"
        >
          <ExternalLink className="w-3.5 h-3.5" /> Open Packing Operations Screen
        </button>
        <button onClick={onNextStep} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
          Next: Step 9 · Rework Resolution <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
