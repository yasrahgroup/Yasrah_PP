import { useState } from 'react';
import { z } from 'zod';
import { Modal } from '../../../shared/components/ui/Modal';
import { Button } from '../../../shared/components/ui/Button';
import type { PurchaseOrderCreateInput, Supplier } from '../types/procurement.types';

const poSchema = z.object({
  supplier_id: z.string().uuid('Select a valid supplier'),
  branch_code: z.string().trim().min(1).max(40),
  currency_code: z.string().trim().min(3).max(10),
  material_code: z.string().trim().min(1, 'Material code is required').max(60),
  description: z.string().trim().min(1, 'Description is required').max(240),
  unit_of_measure: z.string().trim().min(1).max(20),
  ordered_qty: z.coerce.number().gt(0, 'Ordered quantity must be greater than zero'),
  unit_price: z.coerce.number().min(0, 'Unit price cannot be negative'),
  notes: z.string().trim().max(2000).optional(),
});

interface PurchaseOrderFormModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  suppliers: Supplier[];
  onClose: () => void;
  onSubmit: (payload: PurchaseOrderCreateInput) => Promise<void>;
}

export function PurchaseOrderFormModal({
  isOpen,
  isSubmitting,
  suppliers,
  onClose,
  onSubmit,
}: PurchaseOrderFormModalProps) {
  const [supplierId, setSupplierId] = useState('');
  const [branchCode, setBranchCode] = useState('MAIN');
  const [currencyCode, setCurrencyCode] = useState('USD');
  const [materialCode, setMaterialCode] = useState('FLOAT-6MM');
  const [description, setDescription] = useState('6mm Clear Float Glass Sheet');
  const [unitOfMeasure, setUnitOfMeasure] = useState('SQM');
  const [orderedQty, setOrderedQty] = useState('100');
  const [unitPrice, setUnitPrice] = useState('18.50');
  const [notes, setNotes] = useState('');
  const [validationError, setValidationError] = useState<string | null>(null);

  const selectedSupplierId = supplierId || suppliers[0]?.id || '';
  const estimatedTotal = (Number(orderedQty) || 0) * (Number(unitPrice) || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = poSchema.safeParse({
      supplier_id: selectedSupplierId,
      branch_code: branchCode,
      currency_code: currencyCode,
      material_code: materialCode,
      description,
      unit_of_measure: unitOfMeasure,
      ordered_qty: orderedQty,
      unit_price: unitPrice,
      notes,
    });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Invalid purchase order details');
      return;
    }
    setValidationError(null);
    await onSubmit({
      supplier_id: parsed.data.supplier_id,
      branch_code: parsed.data.branch_code,
      currency_code: parsed.data.currency_code,
      notes: parsed.data.notes || undefined,
      items: [
        {
          material_code: parsed.data.material_code,
          description: parsed.data.description,
          unit_of_measure: parsed.data.unit_of_measure,
          ordered_qty: parsed.data.ordered_qty,
          unit_price: parsed.data.unit_price,
        },
      ],
    });
    setNotes('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Create Purchase Order"
      description="Create a draft purchase order for raw glass or consumables."
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {validationError && (
          <div
            role="alert"
            className="rounded-lg border border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] px-3 py-2 text-xs text-[var(--color-status-danger-text)]"
          >
            {validationError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="po-supplier" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Supplier *
            </label>
            <select
              id="po-supplier"
              value={selectedSupplierId}
              onChange={(e) => setSupplierId(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              {suppliers.length === 0 ? (
                <option value="">No active suppliers</option>
              ) : (
                suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} — {s.name}
                  </option>
                ))
              )}
            </select>
          </div>
          <div>
            <label htmlFor="po-branch" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Branch Code
            </label>
            <input
              id="po-branch"
              value={branchCode}
              onChange={(e) => setBranchCode(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="po-material" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Material Code *
            </label>
            <input
              id="po-material"
              value={materialCode}
              onChange={(e) => setMaterialCode(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="po-desc" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Description *
            </label>
            <input
              id="po-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="po-uom" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              UOM
            </label>
            <input
              id="po-uom"
              value={unitOfMeasure}
              onChange={(e) => setUnitOfMeasure(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="po-qty" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Ordered Qty *
            </label>
            <input
              id="po-qty"
              type="number"
              step="0.001"
              value={orderedQty}
              onChange={(e) => setOrderedQty(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="po-price" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Unit Price *
            </label>
            <input
              id="po-price"
              type="number"
              step="0.01"
              value={unitPrice}
              onChange={(e) => setUnitPrice(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="po-currency" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Currency
            </label>
            <input
              id="po-currency"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-[var(--color-bg-primary)] px-3 py-2 text-sm">
          <span className="text-[var(--color-text-secondary)]">Estimated Order Total</span>
          <span className="font-semibold text-[var(--color-text-primary)]">
            {currencyCode.toUpperCase()} {estimatedTotal.toFixed(2)}
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={isSubmitting} disabled={suppliers.length === 0}>
            Create Draft PO
          </Button>
        </div>
      </form>
    </Modal>
  );
}
