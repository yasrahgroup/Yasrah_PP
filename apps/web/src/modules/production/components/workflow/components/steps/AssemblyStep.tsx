import { ArrowRight } from 'lucide-react';

const ROUTING_FLOW = [
  { title: 'Cutting', done: true },
  { title: 'Grinding', done: true },
  { title: 'Tempering', done: true },
  { title: 'IGU Assembly', active: true },
  { title: 'QC', pending: true },
  { title: 'Packing', pending: true },
] as const;

export function AssemblyStep({ onNextStep }: { onNextStep: () => void }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Step 6 · IGU Assembly</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            One job card tracks 40 DGU units; 24 have been assembled and 16 remain outstanding awaiting assembly.
          </p>
        </div>
        <span className="bg-blue-100 text-blue-800 text-xs font-semibold px-2.5 py-1 rounded">In Progress</span>
      </div>

      <div className="card p-4">
        <span className="text-xs font-bold text-gray-700 uppercase tracking-wider block mb-3">
          Shop-Floor Routing Flow
        </span>
        <div className="flex items-center justify-between relative px-6 text-xs">
          {ROUTING_FLOW.map((s, idx) => {
            const isDone = 'done' in s && s.done;
            const isActive = 'active' in s && s.active;
            return (
              <div key={s.title} className="flex flex-col items-center z-10">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs mb-1.5 ${
                    isDone
                      ? 'bg-emerald-600 text-white'
                      : isActive
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'bg-gray-200 text-gray-500'
                  }`}
                >
                  {isDone ? '✓' : idx + 1}
                </div>
                <span className={`font-semibold ${isActive ? 'text-blue-900 font-bold' : isDone ? 'text-emerald-800' : 'text-gray-400'}`}>
                  {s.title}
                </span>
              </div>
            );
          })}
          <div className="absolute top-4 left-10 right-10 h-0.5 bg-gray-200 -z-0" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card space-y-4">
          <h3 className="font-bold text-gray-900 text-sm">IGU Assembly · Work Center Event</h3>
          <div className="p-3 bg-blue-50 border border-blue-200 rounded text-xs text-blue-950">
            <div className="font-bold">✓ Job Card QR scanned in START mode</div>
            Station WC-IGU-01 · Operator Imran · OP-004
          </div>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="p-3 bg-gray-50 rounded border">
              <span className="text-gray-500 block text-[10px] uppercase">START · AUTO CAPTURED</span>
              <span className="font-mono font-bold text-gray-900">24 Oct 2026 · 08:00:33</span>
              <span className="text-[10px] text-gray-400 block">🔒 Non-editable server time</span>
            </div>
            <div className="p-3 bg-gray-50 rounded border">
              <span className="text-gray-500 block text-[10px] uppercase">END · AUTO CAPTURED</span>
              <span className="font-mono font-bold text-amber-700">— Pending CLOSE scan</span>
              <span className="text-[10px] text-gray-400 block">🔒 Captured upon completion</span>
            </div>
          </div>
          <div>
            <span className="text-gray-500 text-xs block mb-1">Department Comments</span>
            <div className="p-2.5 bg-gray-50 rounded border text-xs text-gray-800">
              24 IGUs assembled; remaining 16 awaiting assembly and curing.
            </div>
          </div>
        </div>

        <div className="card space-y-4">
          <h3 className="font-bold text-gray-900 text-sm">Assembly Quantity Tracker</h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-3 bg-gray-50 rounded-lg border">
              <span className="text-gray-500 text-xs block">Planned</span>
              <span className="text-2xl font-bold text-gray-900">40 units</span>
              <span className="text-[10px] text-gray-400 block mt-0.5">80 component lites</span>
            </div>
            <div className="p-3 bg-blue-50 rounded-lg border border-blue-200">
              <span className="text-blue-700 text-xs block font-semibold">Assembled (60%)</span>
              <span className="text-2xl font-bold text-blue-900">24 units</span>
              <span className="text-[10px] text-blue-600 block mt-0.5">Outstanding: 16 units</span>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs text-gray-500">
              <span>Order Progress</span>
              <span className="font-bold text-blue-900">24 / 40 (60%)</span>
            </div>
            <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full" style={{ width: '60%' }} />
            </div>
          </div>

          <div className="p-3 bg-amber-50 border border-amber-200 rounded text-xs text-amber-900">
            <span className="font-bold">Partial production active:</span> The first 24 completed units are now available to present for Quality Control inspection in Step 7.
          </div>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button onClick={onNextStep} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
          Next: Step 7 · Quality Control <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
