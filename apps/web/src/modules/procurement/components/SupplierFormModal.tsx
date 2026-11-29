import { useState } from 'react';
import { z } from 'zod';
import { Modal } from '../../../shared/components/ui/Modal';
import { Button } from '../../../shared/components/ui/Button';
import type { SupplierCreateInput } from '../types/procurement.types';

const supplierSchema = z.object({
  code: z.string().trim().min(1, 'Supplier code is required').max(40),
  name: z.string().trim().min(1, 'Supplier name is required').max(180),
  contact_email: z.string().trim().email('Enter a valid email').or(z.literal('')).optional(),
  phone: z.string().trim().max(40).optional(),
  payment_terms: z.string().trim().max(60).optional(),
});

interface SupplierFormModalProps {
  isOpen: boolean;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (payload: SupplierCreateInput) => Promise<void>;
}

export function SupplierFormModal({ isOpen, isSubmitting, onClose, onSubmit }: SupplierFormModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [paymentTerms, setPaymentTerms] = useState('NET_30');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = supplierSchema.safeParse({
      code,
      name,
      contact_email: contactEmail,
      phone,
      payment_terms: paymentTerms,
    });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? 'Invalid supplier details');
      return;
    }
    setValidationError(null);
    await onSubmit({
      code: parsed.data.code,
      name: parsed.data.name,
      contact_email: parsed.data.contact_email || undefined,
      phone: parsed.data.phone || undefined,
      payment_terms: parsed.data.payment_terms || undefined,
    });
    setCode('');
    setName('');
    setContactEmail('');
    setPhone('');
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="New Supplier"
      description="Register an approved raw glass or consumables supplier for this tenant."
      size="md"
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="supplier-code" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Supplier Code *
            </label>
            <input
              id="supplier-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="SUP-GLS-01"
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="supplier-terms" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Payment Terms
            </label>
            <input
              id="supplier-terms"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              placeholder="NET_30"
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
        </div>

        <div>
          <label htmlFor="supplier-name" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
            Supplier Name *
          </label>
          <input
            id="supplier-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Emirates Float Glass LLC"
            className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="supplier-email" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Contact Email
            </label>
            <input
              id="supplier-email"
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="orders@supplier.com"
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
          <div>
            <label htmlFor="supplier-phone" className="block text-xs font-medium text-[var(--color-text-secondary)] mb-1">
              Phone
            </label>
            <input
              id="supplier-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+971 4 000 0000"
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={isSubmitting}>
            Create Supplier
          </Button>
        </div>
      </form>
    </Modal>
  );
}
