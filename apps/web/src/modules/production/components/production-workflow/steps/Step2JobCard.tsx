import { useNavigate } from 'react-router-dom';
import { Printer, ExternalLink, ArrowRight } from 'lucide-react';
import { Button, Card, CardHeader, CardFooter, Badge } from '../../../../../shared/components/ui';
import { QRCodeImage } from '../../../../../shared/components/QRCodeImage';

interface Step2JobCardProps {
  onNext: () => void;
  jobCardNo: string;
  orderNo: string;
  customer: string;
  project: string;
  product: string;
  dimensions: string;
  quantity: number;
  lites: number;
  area: string;
  deliveryDate: string;
  drawingRef: string;
  spec: string;
}

export function Step2JobCard({
  onNext,
  jobCardNo,
  orderNo,
  customer,
  project,
  product,
  dimensions,
  quantity,
  lites,
  area,
  deliveryDate,
  drawingRef,
  spec,
}: Step2JobCardProps) {
  const navigate = useNavigate();

  const routingSteps = [
    { seq: '01', name: 'Glass Cutting', code: 'WC-CUT-01', qty: `${lites} lites`, type: 'Glass Lite (Component)', status: 'Pending Start' },
    { seq: '02', name: 'Edge Grinding', code: 'WC-EDG-01', qty: `${lites} lites`, type: 'Glass Lite (Component)', status: 'Pending Start' },
    { seq: '03', name: 'Tempering', code: 'WC-TMP-01', qty: `${lites} lites`, type: 'Glass Lite (Component)', status: 'Pending Start' },
    { seq: '04', name: 'IGU Assembly', code: 'WC-IGU-01', qty: `${quantity} units`, type: 'Finished Unit (Assembly)', status: 'Pending Start' },
    { seq: '05', name: 'Quality Control', code: 'WC-QC-01', qty: `${quantity} units`, type: 'Finished Unit (Inspection)', status: 'Pending Start' },
    { seq: '06', name: 'Packing & Dispatch', code: 'WC-PACK-01', qty: `${quantity} units`, type: 'Finished Unit (Packed)', status: 'Pending Start' },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Step 2 · Generate Job Card and QR Code"
          description="Job card traveler created with unique opaque QR token. Department-wise planned quantities are assigned."
        />
        <div className="flex items-center justify-between">
          <Badge variant="info">Released</Badge>
          <Button
            variant="secondary"
            leftIcon={<Printer className="w-4 h-4" />}
            onClick={() => window.print()}
          >
            Print Job Card + QR
          </Button>
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader title="Production Job Traveler" description={jobCardNo} />
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-[var(--color-text-muted)]">Production Order</p>
                <p className="font-semibold text-[var(--color-text-primary)] font-mono">{orderNo}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Dimensions</p>
                <p className="font-semibold text-[var(--color-text-primary)] font-mono">{dimensions}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Customer / Project</p>
                <p className="font-semibold text-[var(--color-text-primary)]">{customer} · {project}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Planned Quantity</p>
                <p className="font-semibold text-[var(--color-text-primary)]">{quantity} DGU units ({lites} component lites)</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Product</p>
                <p className="font-semibold text-[var(--color-text-primary)]">{product}</p>
              </div>
              <div>
                <p className="text-[var(--color-text-muted)]">Area</p>
                <p className="font-semibold text-[var(--color-text-primary)]">{area}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[var(--color-text-muted)]">Glass Specification</p>
                <p className="font-semibold text-[var(--color-text-primary)]">{spec}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[var(--color-text-muted)]">Drawing Reference</p>
                <p className="font-semibold text-[var(--color-text-primary)]">{drawingRef}</p>
              </div>
              <div className="col-span-2">
                <p className="text-[var(--color-text-muted)]">Delivery Date</p>
                <p className="font-semibold text-[var(--color-text-primary)]">{deliveryDate}</p>
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="text-center p-6">
            <p className="text-xs font-bold text-[var(--color-text-muted)] uppercase tracking-wider mb-3">Traveler QR Code</p>
            <div className="p-3 bg-white border-2 border-[var(--color-neutral-900)] rounded-xl shadow-inner inline-block">
              <QRCodeImage value={jobCardNo} size={136} alt={`QR Code for ${jobCardNo}`} />
            </div>
            <p className="font-bold text-sm text-[var(--color-text-primary)] mt-3">{jobCardNo}</p>
            <p className="text-[11px] text-[var(--color-text-muted)] font-medium">ONE QR CODE · ALL 6 DEPARTMENTS</p>
            <div className="p-2.5 bg-[var(--color-brand-primary-light)] border border-[var(--color-status-info-border)] rounded text-[11px] text-[var(--color-brand-primary-text)] text-left w-full mt-2">
              <span className="font-semibold">QR Payload:</span> Opaque identifier `{jobCardNo}`. Timestamps are never encoded in QR; captured strictly on the server.
            </div>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader
          title="Department-Wise Routing & Conversion Rules"
          description="2 Lites per Unit Factor applied"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b text-[var(--color-text-muted)] font-semibold uppercase text-[10px]">
                <th className="text-left py-2">Seq</th>
                <th className="text-left py-2">Department</th>
                <th className="text-left py-2">Station Code</th>
                <th className="text-left py-2">Planned Qty</th>
                <th className="text-left py-2">Unit Type</th>
                <th className="text-left py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-subtle)]">
              {routingSteps.map((s) => (
                <tr key={s.seq} className="hover:bg-[var(--color-bg-primary)]">
                  <td className="py-2.5 font-mono text-[var(--color-text-muted)]">{s.seq}</td>
                  <td className="py-2.5 font-bold text-[var(--color-text-primary)]">{s.name}</td>
                  <td className="py-2.5 font-mono text-[var(--color-brand-primary)]">{s.code}</td>
                  <td className="py-2.5 font-bold text-[var(--color-text-primary)]">{s.qty}</td>
                  <td className="py-2.5 text-[var(--color-text-secondary)]">{s.type}</td>
                  <td className="py-2.5">
                    <Badge variant="neutral" size="sm" style="subtle">{s.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <CardFooter align="end">
        <Button
          variant="secondary"
          leftIcon={<ExternalLink className="w-4 h-4" />}
          onClick={() => navigate('/job-cards')}
        >
          Open Job Cards Table
        </Button>
        <Button
          variant="primary"
          rightIcon={<ArrowRight className="w-4 h-4" />}
          onClick={onNext}
        >
          Proceed to Glass Cutting Station
        </Button>
      </CardFooter>
    </div>
  );
}