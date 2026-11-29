import { ArrowRight, Printer } from 'lucide-react';
import type { ActiveJobCardSummary } from '../../workflowData';
import { QRCodeImage } from '../../../../../../shared/components/QRCodeImage';

const ROUTING_CONVERSION_ROWS = [
  { seq: '01', name: 'Glass Cutting', code: 'WC-CUT-01', qty: '80 lites', type: 'Glass Lite (Component)', status: 'Pending Start' },
  { seq: '02', name: 'Edge Grinding', code: 'WC-EDG-01', qty: '80 lites', type: 'Glass Lite (Component)', status: 'Pending Start' },
  { seq: '03', name: 'Tempering', code: 'WC-TMP-01', qty: '80 lites', type: 'Glass Lite (Component)', status: 'Pending Start' },
  { seq: '04', name: 'IGU Assembly', code: 'WC-IGU-01', qty: '40 units', type: 'Finished Unit (Assembly)', status: 'Pending Start' },
  { seq: '05', name: 'Quality Control', code: 'WC-QC-01', qty: '40 units', type: 'Finished Unit (Inspection)', status: 'Pending Start' },
  { seq: '06', name: 'Packing & Dispatch', code: 'WC-PACK-01', qty: '40 units', type: 'Finished Unit (Packed)', status: 'Pending Start' },
] as const;

export function JobCardStep({
  activeJobCard,
  onNextStep,
}: {
  activeJobCard: ActiveJobCardSummary;
  onNextStep: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Step 2 · Generate Job Card and QR Code</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Job card traveler created with unique opaque QR token. Department-wise planned quantities are assigned.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="bg-sky-100 text-sky-800 text-xs font-semibold px-2.5 py-1 rounded">Released</span>
          <button onClick={() => window.print()} className="btn-primary text-xs flex items-center gap-1.5 px-3 py-1.5">
            <Printer className="w-3.5 h-3.5" /> Print Job Card + QR
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 card space-y-4">
          <h3 className="font-bold text-gray-900 text-sm border-b pb-2">
            Production Job Traveler · {activeJobCard.job_card_no}
          </h3>
          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-gray-500 block">Production Order</span>
              <span className="font-semibold text-gray-900 text-sm font-mono">{activeJobCard.order_no}</span>
            </div>
            <div>
              <span className="text-gray-500 block">Dimensions</span>
              <span className="font-semibold text-gray-900 text-sm font-mono">{activeJobCard.dimensions}</span>
            </div>
            <div>
              <span className="text-gray-500 block">Customer / Project</span>
              <span className="font-semibold text-gray-900 text-sm">
                {activeJobCard.customer} · {activeJobCard.project}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block">Planned Quantity</span>
              <span className="font-semibold text-gray-900 text-sm">
                {activeJobCard.quantity} DGU units ({activeJobCard.lites} component lites)
              </span>
            </div>
            <div>
              <span className="text-gray-500 block">Product</span>
              <span className="font-semibold text-gray-900 text-sm">{activeJobCard.product}</span>
            </div>
            <div>
              <span className="text-gray-500 block">Area</span>
              <span className="font-semibold text-gray-900 text-sm">{activeJobCard.area}</span>
            </div>
            <div className="col-span-2">
              <span className="text-gray-500 block">Glass Specification</span>
              <span className="font-semibold text-gray-900 text-sm">{activeJobCard.spec}</span>
            </div>
          </div>
        </div>

        <div className="card text-center flex flex-col items-center justify-center p-6 space-y-3">
          <div className="text-xs font-bold text-gray-700 tracking-wider uppercase">Traveler QR Code</div>
          <div className="p-3 bg-white border-2 border-gray-900 rounded-xl shadow-inner inline-block">
            <QRCodeImage
              value={activeJobCard.job_card_no}
              size={136}
              alt={`QR Code for ${activeJobCard.job_card_no}`}
            />
          </div>
          <div className="font-bold text-sm text-gray-900">{activeJobCard.job_card_no}</div>
          <div className="text-[11px] text-gray-500 font-medium">ONE QR CODE · ALL 6 DEPARTMENTS</div>
          <div className="p-2.5 bg-blue-50 border border-blue-200 rounded text-[11px] text-blue-900 text-left w-full mt-2">
            <span className="font-semibold">QR Payload:</span> Opaque identifier `{activeJobCard.job_card_no}`. Timestamps are never encoded in QR; captured strictly on the server.
          </div>
        </div>
      </div>

      <div className="card space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-gray-900 text-sm">Department-Wise Routing & Conversion Rules</h3>
          <span className="text-xs text-gray-500">2 Lites per Unit Factor applied</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-gray-500 font-semibold uppercase text-[10px]">
                <th className="text-left py-2">Seq</th>
                <th className="text-left py-2">Department</th>
                <th className="text-left py-2">Station Code</th>
                <th className="text-left py-2">Planned Qty</th>
                <th className="text-left py-2">Unit Type</th>
                <th className="text-left py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {ROUTING_CONVERSION_ROWS.map((s) => (
                <tr key={s.seq} className="hover:bg-gray-50">
                  <td className="py-2.5 font-mono text-gray-400">{s.seq}</td>
                  <td className="py-2.5 font-bold text-gray-900">{s.name}</td>
                  <td className="py-2.5 font-mono text-blue-700">{s.code}</td>
                  <td className="py-2.5 font-bold text-gray-900">{s.qty}</td>
                  <td className="py-2.5 text-gray-600">{s.type}</td>
                  <td className="py-2.5">
                    <span className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded text-[10px]">{s.status}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <button onClick={onNextStep} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
          Proceed to Glass Cutting Station <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
