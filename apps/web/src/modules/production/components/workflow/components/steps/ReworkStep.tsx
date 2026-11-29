import { ArrowRight, CheckCircle } from 'lucide-react';

const REWORK_CLEARANCE_ROWS = [
  { ref: 'RW-1048-01', action: 'Primary seal corrected', inspector: 'Mohammed (OP-005)', comments: 'Seal integrity verified; accepted' },
  { ref: 'RW-1048-02', action: 'Secondary seal corrected', inspector: 'Mohammed (OP-005)', comments: 'Leakage check passed; accepted' },
] as const;

export function ReworkStep({ onNextStep }: { onNextStep: () => void }) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Step 9 · Rework Resolution</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Held units are corrected and re-inspected; QC releases all 40 before Packing can finish.
          </p>
        </div>
        <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-1 rounded">QC Released</span>
      </div>

      <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-950 flex items-start gap-2.5">
        <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
        <div>
          <span className="font-bold">✓ Both held units re-inspected and released.</span> The remaining 16 IGUs have also completed assembly and passed QC. Supervisor may now authorize final packing and job closure.
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <span className="text-xs text-gray-500 block">Previously QC Passed</span>
          <span className="text-2xl font-bold text-gray-900">22 units</span>
          <span className="text-[10px] text-gray-400 block mt-0.5">Original QC batch</span>
        </div>
        <div className="card p-4 bg-emerald-50/50 border-emerald-200">
          <span className="text-xs text-emerald-800 font-semibold block">Rework Cleared</span>
          <span className="text-2xl font-bold text-emerald-700">2 units</span>
          <span className="text-[10px] text-emerald-600 block mt-0.5">Both approved after re-check</span>
        </div>
        <div className="card p-4 bg-blue-50/50 border-blue-200">
          <span className="text-xs text-blue-800 font-semibold block">Remaining Units Passed</span>
          <span className="text-2xl font-bold text-blue-900">16 units</span>
          <span className="text-[10px] text-blue-600 block mt-0.5">Later assembly batch</span>
        </div>
        <div className="card p-4 bg-emerald-100/70 border-emerald-300">
          <span className="text-xs text-emerald-900 font-bold block">TOTAL QC RELEASED</span>
          <span className="text-2xl font-bold text-emerald-900">40 units</span>
          <span className="text-[10px] text-emerald-700 block mt-0.5">100% of order</span>
        </div>
      </div>

      <div className="card space-y-3">
        <h3 className="font-bold text-gray-900 text-sm">Rework Clearance History</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-gray-500 uppercase text-[10px]">
                <th className="text-left py-2">Rework Ref.</th>
                <th className="text-left py-2">Action Taken</th>
                <th className="text-left py-2">Re-inspected By</th>
                <th className="text-left py-2">QC Decision</th>
                <th className="text-left py-2">Comments</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {REWORK_CLEARANCE_ROWS.map((item) => (
                <tr key={item.ref}>
                  <td className="py-2.5 font-mono font-bold text-blue-900">{item.ref}</td>
                  <td className="py-2.5 font-medium">{item.action}</td>
                  <td className="py-2.5">{item.inspector}</td>
                  <td className="py-2.5">
                    <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                      Released
                    </span>
                  </td>
                  <td className="py-2.5 text-gray-600">{item.comments}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs">
          <div className="font-bold text-emerald-950">IGU Assembly: 40 / 40 completed</div>
          <div className="text-emerald-800 mt-0.5">Final assembly CLOSE scan recorded automatically on 26 Oct at 15:12:40.</div>
        </div>
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs">
          <div className="font-bold text-emerald-950">Quality Control: 40 / 40 released</div>
          <div className="text-emerald-800 mt-0.5">Final QC CLOSE scan recorded automatically on 27 Oct at 11:06:10.</div>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button onClick={onNextStep} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
          Next: Step 10 · Final Completion & Audit Trail <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
