import { ArrowRight, CheckCircle, ExternalLink } from 'lucide-react';

export interface OrderStepFormState {
  customerName: string;
  projectName: string;
  productType: string;
  glassSpec: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  deliveryDate: string;
  drawingRef: string;
  instructions: string;
}

interface OrderStepProps {
  form: OrderStepFormState;
  totalArea: number;
  isSubmitting: boolean;
  successMsg: string | null;
  onChange: <K extends keyof OrderStepFormState>(field: K, value: OrderStepFormState[K]) => void;
  onSubmitOrder: () => void;
  onOpenOrdersPage: () => void;
}

export function OrderStep({
  form,
  totalArea,
  isSubmitting,
  successMsg,
  onChange,
  onSubmitOrder,
  onOpenOrdersPage,
}: OrderStepProps) {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Step 1 · Create Production Order</h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Define glass specification, width, height, quantity, delivery commitment and routing before releasing to shop floor.
          </p>
        </div>
        <span className="bg-amber-100 text-amber-800 text-xs font-semibold px-3 py-1 rounded-md">Draft</span>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-lg text-xs font-semibold flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600" />
          {successMsg}
        </div>
      )}

      <div className="card space-y-5">
        <div className="flex items-center justify-between border-b pb-2">
          <h3 className="font-bold text-gray-900 text-sm">New Production Order · Parameters</h3>
          <span className="text-xs font-mono text-gray-500">Order System: MO-2026-0876</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="label">Customer Name *</label>
            <input className="input" value={form.customerName} onChange={(e) => onChange('customerName', e.target.value)} />
          </div>
          <div>
            <label className="label">Production Quantity (Units) *</label>
            <input
              type="number"
              min="1"
              className="input font-bold"
              value={form.quantity}
              onChange={(e) => onChange('quantity', Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label">Project Name *</label>
            <input className="input" value={form.projectName} onChange={(e) => onChange('projectName', e.target.value)} />
          </div>
          <div>
            <label className="label">Total Glass Area (Auto-calculated)</label>
            <input
              className="input bg-blue-50/70 font-bold text-blue-900 text-sm border-blue-200"
              value={`${totalArea.toFixed(2)} m²`}
              readOnly
            />
            <span className="text-[10px] text-blue-600 mt-0.5 block">
              Formula: {form.widthMm} mm × {form.heightMm} mm / 1,000,000 × {form.quantity} = {totalArea.toFixed(2)} m²
            </span>
          </div>
          <div>
            <label className="label">Product Type *</label>
            <input className="input" value={form.productType} onChange={(e) => onChange('productType', e.target.value)} />
          </div>
          <div>
            <label className="label">Required Delivery Date *</label>
            <input
              type="date"
              className="input"
              value={form.deliveryDate}
              onChange={(e) => onChange('deliveryDate', e.target.value)}
            />
          </div>
          <div>
            <label className="label">Glass Specification *</label>
            <input className="input" value={form.glassSpec} onChange={(e) => onChange('glassSpec', e.target.value)} />
          </div>
          <div>
            <label className="label">Drawing Reference / PO</label>
            <input className="input" value={form.drawingRef} onChange={(e) => onChange('drawingRef', e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="label">Width (mm) *</label>
              <input
                type="number"
                min="1"
                className="input font-mono"
                value={form.widthMm}
                onChange={(e) => onChange('widthMm', Number(e.target.value))}
              />
            </div>
            <div>
              <label className="label">Height (mm) *</label>
              <input
                type="number"
                min="1"
                className="input font-mono"
                value={form.heightMm}
                onChange={(e) => onChange('heightMm', Number(e.target.value))}
              />
            </div>
          </div>
          <div>
            <label className="label">Special Instructions</label>
            <input className="input" value={form.instructions} onChange={(e) => onChange('instructions', e.target.value)} />
          </div>
        </div>

        <div className="p-3.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-950">
          <div className="font-semibold mb-1">Standard Production Routing Template (6 Stages):</div>
          <div>
            01. Glass Cutting ({form.quantity * 2} lites) → 02. Edge Grinding ({form.quantity * 2} lites) → 03. Tempering ({form.quantity * 2} lites) → 04. IGU Assembly ({form.quantity} units) → 05. Quality Control ({form.quantity} units) → 06. Packing & Dispatch ({form.quantity} units).
          </div>
        </div>

        <div className="flex justify-between items-center pt-3 border-t">
          <button
            onClick={onOpenOrdersPage}
            className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 text-blue-700"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Full Orders Table
          </button>
          <button
            onClick={onSubmitOrder}
            disabled={isSubmitting}
            className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5 disabled:opacity-50"
          >
            {isSubmitting ? 'Saving Order...' : 'Save Order & Generate Job Card'}
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
