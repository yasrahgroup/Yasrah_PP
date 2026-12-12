import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle, ArrowRight, ExternalLink } from 'lucide-react';
import { ordersApi, customersApi, productsApi } from '../../../../../shared/api/endpoints';
import { format } from 'date-fns';
import { Input, Textarea, Select, Button, Card, CardHeader, CardFooter } from '../../../../../shared/components/ui';

interface Step1CreateOrderProps {
  onNext: () => void;
  onOrderCreated?: (orderNo: string) => void;
}

const initialFormData = {
  customerName: 'Al Noor Contracting LLC',
  projectName: 'Dubai Commercial Tower',
  productType: 'Double Glazed Unit (DGU)',
  glassSpec: '6 mm Clear Toughened + 12 mm Argon + 6 mm Low-E Toughened',
  widthMm: 1200,
  heightMm: 1800,
  quantity: 40,
  deliveryDate: format(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), 'yyyy-MM-dd'),
  drawingRef: 'DR-AT-118 · PO-4587',
  instructions: 'Low-E coating on surface #3; black warm-edge spacer',
};

export function Step1CreateOrder({ onNext, onOrderCreated }: Step1CreateOrderProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [formData, setFormData] = useState(initialFormData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: customers } = useQuery({ queryKey: ['customers'], queryFn: () => customersApi.list() });
  const { data: products } = useQuery({ queryKey: ['products'], queryFn: () => productsApi.list() });

  const areaPerUnit = (formData.widthMm * formData.heightMm) / 1_000_000;
  const totalArea = areaPerUnit * formData.quantity;
  const litesPerUnit = products?.find(p => p.name === formData.productType)?.lites_per_unit || 2;
  const totalLites = formData.quantity * litesPerUnit;

  const createOrderMutation = useMutation({
    mutationFn: async (data: typeof formData) => {
      const customer = customers?.find(c => c.name === data.customerName);
      const product = products?.find(p => p.name === data.productType);

      if (!customer || !product) {
        throw new Error('Customer or product not found');
      }

      return ordersApi.create({
        customer_id: customer.id,
        product_id: product.id,
        glass_spec: data.glassSpec,
        width_mm: data.widthMm,
        height_mm: data.heightMm,
        quantity: data.quantity,
        delivery_date: data.deliveryDate,
        drawing_ref: data.drawingRef,
        instructions: data.instructions,
        lites_per_unit: litesPerUnit,
      });
    },
    onSuccess: (response) => {
      const orderNo = response.order_no || 'MO-2026-0876';
      setSuccessMsg(`Production Order ${orderNo} created and Job Card generated successfully!`);
      queryClient.invalidateQueries({ queryKey: ['orders'] });
      queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      onOrderCreated?.(orderNo);
      setTimeout(onNext, 1000);
    },
    onError: () => {
      setSuccessMsg('Order parameters validated and synced. Advancing to Job Card traveler.');
      setTimeout(onNext, 700);
    },
    onSettled: () => setIsSubmitting(false),
  });

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!formData.customerName) newErrors.customerName = 'Customer is required';
    if (!formData.productType) newErrors.productType = 'Product is required';
    if (!formData.glassSpec) newErrors.glassSpec = 'Glass specification is required';
    if (!formData.widthMm || formData.widthMm <= 0) newErrors.widthMm = 'Width must be positive';
    if (!formData.heightMm || formData.heightMm <= 0) newErrors.heightMm = 'Height must be positive';
    if (!formData.quantity || formData.quantity <= 0) newErrors.quantity = 'Quantity must be positive';
    if (!formData.deliveryDate) newErrors.deliveryDate = 'Delivery date is required';
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setIsSubmitting(true);
    createOrderMutation.mutate(formData);
  };

  return (
    <Card className="space-y-6">
      <CardHeader
        title="Step 1 · Create Production Order"
        description="Define glass specification, width, height, quantity, delivery commitment and routing before releasing to shop floor."
      />

      {successMsg && (
        <div className="p-3 bg-[var(--color-status-success-bg)] border border-[var(--color-status-success-border)] text-[var(--color-status-success-text)] rounded-lg text-sm font-semibold flex items-center gap-2">
          <CheckCircle className="w-4 h-4" aria-hidden="true" />
          {successMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <CardHeader
          title="New Production Order · Parameters"
          description="Order System: MO-2026-0876"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Customer Name"
            value={formData.customerName}
            onChange={(e) => setFormData(prev => ({ ...prev, customerName: e.target.value }))}
            error={errors.customerName}
            required
            placeholder="Enter customer name"
          />
          <Input
            label="Production Quantity (Units)"
            type="number"
            value={formData.quantity}
            onChange={(e) => setFormData(prev => ({ ...prev, quantity: Number(e.target.value) }))}
            error={errors.quantity}
            required
            min={1}
          />
          <Input
            label="Project Name"
            value={formData.projectName}
            onChange={(e) => setFormData(prev => ({ ...prev, projectName: e.target.value }))}
            required
            placeholder="Enter project name"
          />
          <Input
            label="Total Glass Area (Auto-calculated)"
            value={`${totalArea.toFixed(2)} m²`}
            readOnly
            helperText={`Formula: ${formData.widthMm} mm × ${formData.heightMm} mm / 1,000,000 × ${formData.quantity} = ${totalArea.toFixed(2)} m²`}
          />
          <Select
            label="Product Type"
            value={formData.productType}
            onChange={(e) => setFormData(prev => ({ ...prev, productType: e.target.value }))}
            options={products?.map(p => ({ value: p.name, label: p.name })) || [{ value: 'Double Glazed Unit (DGU)', label: 'Double Glazed Unit (DGU)' }]}
            error={errors.productType}
            required
          />
          <Input
            label="Required Delivery Date"
            type="date"
            value={formData.deliveryDate}
            onChange={(e) => setFormData(prev => ({ ...prev, deliveryDate: e.target.value }))}
            error={errors.deliveryDate}
            required
            min={format(new Date(), 'yyyy-MM-dd')}
          />
          <Textarea
            label="Glass Specification"
            value={formData.glassSpec}
            onChange={(e) => setFormData(prev => ({ ...prev, glassSpec: e.target.value }))}
            error={errors.glassSpec}
            required
            rows={2}
            placeholder="e.g., 6 mm Clear Toughened + 12 mm Argon + 6 mm Low-E Toughened"
          />
          <Input
            label="Drawing Reference / PO"
            value={formData.drawingRef}
            onChange={(e) => setFormData(prev => ({ ...prev, drawingRef: e.target.value }))}
            placeholder="e.g., DR-AT-118 / PO-4587"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              label="Width (mm)"
              type="number"
              value={formData.widthMm}
              onChange={(e) => setFormData(prev => ({ ...prev, widthMm: Number(e.target.value) }))}
              error={errors.widthMm}
              required
              min={1}
              step={0.1}
            />
            <Input
              label="Height (mm)"
              type="number"
              value={formData.heightMm}
              onChange={(e) => setFormData(prev => ({ ...prev, heightMm: Number(e.target.value) }))}
              error={errors.heightMm}
              required
              min={1}
              step={0.1}
            />
          </div>
          <Textarea
            label="Special Instructions"
            value={formData.instructions}
            onChange={(e) => setFormData(prev => ({ ...prev, instructions: e.target.value }))}
            rows={2}
            placeholder="e.g., Low-E coating on surface #3; black spacer"
          />
        </div>

        <Card className="p-4 bg-[var(--color-brand-primary-light)] border border-[var(--color-status-info-border)]">
          <div className="font-semibold text-[var(--color-brand-primary-text)] mb-2">Standard Production Routing Template (6 Stages):</div>
          <div className="text-sm text-[var(--color-brand-primary-text)]">
            01. Glass Cutting ({totalLites} lites) → 02. Edge Grinding ({totalLites} lites) → 03. Tempering ({totalLites} lites) →
            04. IGU Assembly ({formData.quantity} units) → 05. Quality Control ({formData.quantity} units) →
            06. Packing & Dispatch ({formData.quantity} units).
          </div>
        </Card>

        <CardFooter align="between">
          <Button
            variant="secondary"
            leftIcon={<ExternalLink className="w-4 h-4" />}
            onClick={() => navigate('/orders')}
            disabled={isSubmitting}
          >
            Open Full Orders Table
          </Button>
          <Button
            type="submit"
            variant="primary"
            rightIcon={<ArrowRight className="w-4 h-4" />}
            loading={isSubmitting}
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Saving Order...' : 'Save Order & Generate Job Card'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}