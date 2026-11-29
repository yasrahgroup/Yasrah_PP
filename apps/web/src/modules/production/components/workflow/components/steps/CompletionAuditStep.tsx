import { ArrowRight, CheckCircle, Download, Printer, RotateCcw } from 'lucide-react';
import { downloadReferenceAuditCsv, REFERENCE_AUDIT_EVENTS } from '../../workflowData';

const FINAL_DEPARTMENT_SUMMARY = [
  { name: '01. Glass Cutting', wc: 'WC-CUT-01', p: '80 lites', c: '80 lites', s: '22 Oct 08:00:12', e: '22 Oct 12:30:45' },
  { name: '02. Edge Grinding', wc: 'WC-EDG-01', p: '80 lites', c: '80 lites', s: '22 Oct 13:00:05', e: '22 Oct 17:15:28' },
  { name: '03. Tempering', wc: 'WC-TMP-01', p: '80 lites', c: '80 lites', s: '23 Oct 08:00:09', e: '23 Oct 12:45:17' },
  { name: '04. IGU Assembly', wc: 'WC-IGU-01', p: '40 units', c: '40 units', s: '24 Oct 08:00:33', e: '26 Oct 15:12:40' },
  { name: '05. Quality Control', wc: 'WC-QC-01', p: '40 units', c: '40 passed', s: '24 Oct 14:00:21', e: '27 Oct 11:06:10' },
  { name: '06. Packing & Dispatch', wc: 'WC-PACK-01', p: '40 units', c: '40 packed', s: '24 Oct 16:00:18', e: '27 Oct 16:40:52' },
] as const;

export function CompletionAuditStep({
  onResetToStepOne,
  onOpenAuditLog,
}: {
  onResetToStepOne: () => void;
  onOpenAuditLog: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold text-gray-900">Step 10 · Final Job Card Completion & Audit Trail</h1>
            <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-2.5 py-0.5 rounded-full">
              100% Reconciled · 12 Validated Events
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-0.5">
            All six manufacturing departments are closed by authorized QR scans; planned, completed, QC and packing quantities reconcile.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-1 rounded">Completed & Locked</span>
          <button onClick={() => window.print()} className="btn-primary text-xs flex items-center gap-1.5 px-3 py-1.5">
            <Printer className="w-3.5 h-3.5" /> Print Final Traveler
          </button>
          <button
            onClick={downloadReferenceAuditCsv}
            className="btn-secondary text-xs flex items-center gap-1.5 px-3 py-1.5"
          >
            <Download className="w-3.5 h-3.5" /> Export Audit CSV
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <span className="text-xs text-gray-500 block">Order Quantity</span>
          <span className="text-2xl font-bold text-gray-900">40 units</span>
          <span className="text-[10px] text-gray-400 block mt-0.5">86.40 m²</span>
        </div>
        <div className="card p-4 bg-emerald-50/50 border-emerald-200">
          <span className="text-xs text-emerald-800 font-semibold block">IGU Assembled</span>
          <span className="text-2xl font-bold text-emerald-700">40 units</span>
          <span className="text-[10px] text-emerald-600 block mt-0.5">100% completed</span>
        </div>
        <div className="card p-4 bg-emerald-50/50 border-emerald-200">
          <span className="text-xs text-emerald-800 font-semibold block">QC Approved</span>
          <span className="text-2xl font-bold text-emerald-700">40 units</span>
          <span className="text-[10px] text-emerald-600 block mt-0.5">2 cleared after rework</span>
        </div>
        <div className="card p-4 bg-emerald-100/70 border-emerald-300">
          <span className="text-xs text-emerald-900 font-bold block">Packed & Ready</span>
          <span className="text-2xl font-bold text-emerald-900">40 units</span>
          <span className="text-[10px] text-emerald-700 block mt-0.5">Final job closed</span>
        </div>
      </div>

      <div className="card space-y-3">
        <h3 className="font-bold text-gray-900 text-sm">Final Production Job Card · All Department Scan Events</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-gray-500 uppercase text-[10px]">
                <th className="text-left py-2">Department / Work Center</th>
                <th className="text-left py-2">Planned</th>
                <th className="text-left py-2">Completed</th>
                <th className="text-left py-2">Status</th>
                <th className="text-left py-2">Start · Auto</th>
                <th className="text-left py-2">End · Auto</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {FINAL_DEPARTMENT_SUMMARY.map((row) => (
                <tr key={row.wc} className="hover:bg-gray-50">
                  <td className="py-2.5 font-bold text-gray-900">
                    <div>{row.name}</div>
                    <div className="text-[10px] text-gray-400 font-mono font-normal">{row.wc}</div>
                  </td>
                  <td className="py-2.5 text-gray-600 font-medium">{row.p}</td>
                  <td className="py-2.5 font-bold text-emerald-700">{row.c}</td>
                  <td className="py-2.5">
                    <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                      Completed
                    </span>
                  </td>
                  <td className="py-2.5 font-mono text-gray-700">{row.s}</td>
                  <td className="py-2.5 font-mono text-gray-700">{row.e}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs">
          <div className="font-bold text-emerald-950 flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> Packing CLOSE QR scan
          </div>
          <div className="font-mono text-gray-800 mt-1">27 Oct 2026 · 16:40:52</div>
          <div className="text-gray-500 text-[11px]">Station WC-PACK-01 · Suresh</div>
        </div>
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs">
          <div className="font-bold text-emerald-950 flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> ERP Validation Passed
          </div>
          <div className="text-emerald-800 mt-1">All department operations closed</div>
          <div className="text-gray-500 text-[11px]">40/40 QC-approved and packed</div>
        </div>
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl text-xs">
          <div className="font-bold text-emerald-950 flex items-center gap-1.5">
            <CheckCircle className="w-3.5 h-3.5 text-emerald-600" /> Job Card Status
          </div>
          <div className="text-emerald-800 font-bold mt-1">Completed · Locked</div>
          <div className="text-gray-500 text-[11px]">All timestamps audit-protected</div>
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900 text-sm">Complete Immutable QR-Scan Audit Trail (GST UTC+4)</h3>
          <span className="text-xs text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
            Append-Only · Non-Editable
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-gray-500 uppercase text-[10px]">
                <th className="text-left py-2.5">Event ID</th>
                <th className="text-left py-2.5">Department</th>
                <th className="text-left py-2.5">Server Timestamp (GST)</th>
                <th className="text-left py-2.5">Work Center</th>
                <th className="text-left py-2.5">Operator</th>
                <th className="text-left py-2.5">Action</th>
                <th className="text-left py-2.5">Validation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {REFERENCE_AUDIT_EVENTS.map((evt) => (
                <tr key={evt.id} className="hover:bg-gray-50">
                  <td className="py-2.5 font-mono font-bold text-gray-700">{evt.id}</td>
                  <td className="py-2.5">
                    <div className="font-bold text-gray-900">{evt.dept}</div>
                    <div className="text-[10px] text-gray-400">{evt.sub}</div>
                  </td>
                  <td className="py-2.5 font-mono text-gray-800">{evt.time}</td>
                  <td className="py-2.5 font-mono text-gray-600">{evt.wc}</td>
                  <td className="py-2.5 font-medium text-gray-800">{evt.op}</td>
                  <td className="py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        evt.action === 'START' ? 'bg-blue-100 text-blue-800' : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {evt.action}
                    </span>
                  </td>
                  <td className="py-2.5">
                    <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-medium flex items-center gap-1 w-max">
                      <CheckCircle className="w-3 h-3 text-emerald-600" /> Server recorded
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-between items-center pt-2">
        <button onClick={onResetToStepOne} className="btn-secondary text-xs px-3.5 py-1.5 flex items-center gap-1.5">
          <RotateCcw className="w-3.5 h-3.5" /> Reset View to Step 1
        </button>
        <button onClick={onOpenAuditLog} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
          View Full Audit Log Screen <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
