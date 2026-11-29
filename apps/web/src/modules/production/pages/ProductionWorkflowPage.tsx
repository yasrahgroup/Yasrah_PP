import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { customersApi, jobCardsApi, ordersApi, productsApi, scansApi } from '../../../shared/api/endpoints';
import { Button } from '../../../shared/components/ui/Button';
import { Play, Square } from 'lucide-react';
import { getApiErrorMessage } from '../../../shared/utilities/errors';
import { useAppToast } from '../../../App';
import { WORKFLOW_STEPS, OPERATION_STAGE_CONFIGS, type ActiveJobCardSummary } from '../components/workflow/workflowData';
import { WorkflowHeader } from '../components/workflow/components/WorkflowHeader';
import { WorkflowProgressBar } from '../components/workflow/components/WorkflowProgressBar';
import { WorkflowMatrixView } from '../components/workflow/components/WorkflowMatrixView';
import { OrderStep, type OrderStepFormState } from '../components/workflow/components/steps/OrderStep';
import { JobCardStep } from '../components/workflow/components/steps/JobCardStep';
import { OperationStageStep } from '../components/workflow/components/steps/OperationStageStep';
import { AssemblyStep } from '../components/workflow/components/steps/AssemblyStep';
import { QualityControlStep } from '../components/workflow/components/steps/QualityControlStep';
import { PackingStep } from '../components/workflow/components/steps/PackingStep';
import { ReworkStep } from '../components/workflow/components/steps/ReworkStep';
import { CompletionAuditStep } from '../components/workflow/components/steps/CompletionAuditStep';

interface ProductionWorkflowPageProps {
  initialStep?: number;
}

export function ProductionWorkflowPage({ initialStep = 1 }: ProductionWorkflowPageProps) {
  const navigate = useNavigate();
  const toast = useAppToast();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const stepParam = Number(searchParams.get('step'));
  const resolvedInitialStep = stepParam >= 1 && stepParam <= 10 ? stepParam : initialStep;

  const [currentStep, setCurrentStep] = useState<number>(resolvedInitialStep);
  const [viewMode, setViewMode] = useState<'step' | 'matrix'>('step');
  const [selectedJobCardId, setSelectedJobCardId] = useState<string>('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderSuccessMsg, setOrderSuccessMsg] = useState<string | null>(null);

  const [orderForm, setOrderForm] = useState<OrderStepFormState>({
    customerName: '',
    projectName: '',
    productType: 'Double Glazed Unit (DGU)',
    glassSpec: '6 mm Clear Toughened + 12 mm Argon + 6 mm Low-E Toughened',
    widthMm: 1200,
    heightMm: 1800,
    quantity: 40,
    deliveryDate: new Date(Date.now() + 7 * 86_400_000).toISOString().split('T')[0],
    drawingRef: '',
    instructions: '',
  });

  useEffect(() => {
    const nextStep = stepParam >= 1 && stepParam <= 10 ? stepParam : initialStep;
    setCurrentStep(nextStep);
  }, [initialStep, stepParam]);

  const { data: jobCards, refetch: refetchJobCards } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => jobCardsApi.list(),
  });

  const { data: customers } = useQuery({
    queryKey: ['customers'],
    queryFn: () => customersApi.list(),
  });

  const { data: products } = useQuery({
    queryKey: ['products'],
    queryFn: () => productsApi.list(),
  });

  // Auto-select first real job card when loaded
  useEffect(() => {
    if (!selectedJobCardId && jobCards && jobCards.length > 0) {
      setSelectedJobCardId(jobCards[0].id);
    }
  }, [jobCards, selectedJobCardId]);

  const selectedJobCard = useMemo(
    () => jobCards?.find((jc) => jc.id === selectedJobCardId || jc.job_card_no === selectedJobCardId),
    [jobCards, selectedJobCardId]
  );

  const areaPerUnit = (orderForm.widthMm * orderForm.heightMm) / 1_000_000;
  const totalArea = areaPerUnit * orderForm.quantity;

  const activeJobCard: ActiveJobCardSummary = useMemo(() => {
    if (selectedJobCard) {
      return {
        job_card_no: selectedJobCard.job_card_no,
        order_no: selectedJobCard.production_order_id,
        customer: orderForm.customerName || '—',
        project: orderForm.projectName || '—',
        product: orderForm.productType,
        dimensions: `${orderForm.widthMm} × ${orderForm.heightMm} mm`,
        quantity: orderForm.quantity,
        lites: orderForm.quantity * 2,
        area: `${totalArea.toFixed(2)} m²`,
        delivery_date: orderForm.deliveryDate,
        drawing_ref: orderForm.drawingRef || '—',
        spec: orderForm.glassSpec,
        instructions: orderForm.instructions || '—',
      };
    }
    return {
      job_card_no: 'Pending Job Card',
      order_no: 'New Order',
      customer: orderForm.customerName || 'Select Customer',
      project: orderForm.projectName || '—',
      product: orderForm.productType,
      dimensions: `${orderForm.widthMm} × ${orderForm.heightMm} mm`,
      quantity: orderForm.quantity,
      lites: orderForm.quantity * 2,
      area: `${totalArea.toFixed(2)} m²`,
      delivery_date: orderForm.deliveryDate,
      drawing_ref: orderForm.drawingRef || '—',
      spec: orderForm.glassSpec,
      instructions: orderForm.instructions || '—',
    };
  }, [selectedJobCard, orderForm, totalArea]);

  const currentStepData = WORKFLOW_STEPS[currentStep - 1] ?? WORKFLOW_STEPS[0];

  const handleOrderFieldChange = <K extends keyof OrderStepFormState>(
    field: K,
    value: OrderStepFormState[K]
  ) => {
    setOrderForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreateOrder = async () => {
    const matchedCustomer =
      customers?.find((c) => c.name.toLowerCase() === orderForm.customerName.trim().toLowerCase()) ??
      customers?.[0];
    const matchedProduct =
      products?.find((p) => p.name.toLowerCase() === orderForm.productType.trim().toLowerCase()) ??
      products?.[0];

    if (!matchedCustomer || !matchedProduct) {
      toast.error('Missing Master Data', 'Please ensure at least one customer and product exist in the system.');
      return;
    }

    setIsSubmittingOrder(true);
    setOrderSuccessMsg(null);
    try {
      const res = await ordersApi.create({
        customer_id: matchedCustomer.id,
        product_id: matchedProduct.id,
        glass_spec: orderForm.glassSpec,
        width_mm: Number(orderForm.widthMm),
        height_mm: Number(orderForm.heightMm),
        quantity: Number(orderForm.quantity),
        delivery_date: orderForm.deliveryDate,
        drawing_ref: orderForm.drawingRef || undefined,
        instructions: orderForm.instructions || undefined,
        lites_per_unit: matchedProduct.lites_per_unit ?? 2,
      });

      let generatedJobCardId: string | undefined;
      if (res?.id) {
        const jc = await ordersApi.generateJobCard(res.id);
        generatedJobCardId = jc?.id;
      }

      if (generatedJobCardId) {
        setSelectedJobCardId(generatedJobCardId);
      }

      const msg = `Production Order ${res.order_no} created and Job Card generated successfully!`;
      setOrderSuccessMsg(msg);
      toast.success('Order Created', msg);
      void queryClient.invalidateQueries({ queryKey: ['orders'] });
      void queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      await refetchJobCards();
      setCurrentStep(2);
    } catch (err: unknown) {
      toast.error('Order Creation Failed', getApiErrorMessage(err, 'Failed to create production order'));
    } finally {
      setIsSubmittingOrder(false);
    }
  };

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return (
          <OrderStep
            form={orderForm}
            totalArea={totalArea}
            isSubmitting={isSubmittingOrder}
            successMsg={orderSuccessMsg}
            onChange={handleOrderFieldChange}
            onSubmitOrder={() => void handleCreateOrder()}
            onOpenOrdersPage={() => navigate('/orders')}
          />
        );
      case 2:
        return <JobCardStep activeJobCard={activeJobCard} onNextStep={() => setCurrentStep(3)} />;
      case 3:
        return (
          <OperationStageStep
            config={OPERATION_STAGE_CONFIGS[3]}
            onOpenScanner={() => navigate('/scan?station=WC-CUT-01')}
            onNextStep={() => setCurrentStep(4)}
          />
        );
      case 4:
        return (
          <OperationStageStep
            config={OPERATION_STAGE_CONFIGS[4]}
            onOpenScanner={() => navigate('/scan?station=WC-EDG-01')}
            onNextStep={() => setCurrentStep(5)}
          />
        );
      case 5:
        return (
          <OperationStageStep
            config={OPERATION_STAGE_CONFIGS[5]}
            onOpenScanner={() => navigate('/scan?station=WC-TMP-01')}
            onNextStep={() => setCurrentStep(6)}
          />
        );
      case 6:
        return <AssemblyStep onNextStep={() => setCurrentStep(7)} />;
      case 7:
        return <QualityControlStep onOpenQcScreen={() => navigate('/qc')} onNextStep={() => setCurrentStep(8)} />;
      case 8:
        return <PackingStep onOpenPackingScreen={() => navigate('/packing')} onNextStep={() => setCurrentStep(9)} />;
      case 9:
        return <ReworkStep onNextStep={() => setCurrentStep(10)} />;
      case 10:
      default:
        return (
          <CompletionAuditStep
            onResetToStepOne={() => setCurrentStep(1)}
            onOpenAuditLog={() => navigate('/audit')}
          />
        );
    }
  };

  const stageStationMap: Record<number, string> = {
    3: 'WC-CUT-01',
    4: 'WC-EDG-01',
    5: 'WC-TMP-01',
    6: 'WC-IGU-01',
    7: 'WC-QC-01',
    8: 'WC-PACK-01',
    9: 'WC-QC-01',
  };

  const stageScanMutation = useMutation({
    mutationFn: (action: 'START' | 'CLOSE') => {
      const stationCode = stageStationMap[currentStep];
      if (!selectedJobCard?.qr_token || !stationCode) {
        throw new Error('Select a job card with an active station');
      }
      return scansApi.submit({
        qr_token: selectedJobCard.qr_token,
        station_code: stationCode,
        action,
        completed_qty: action === 'CLOSE' ? Math.max(1, orderForm.quantity) : undefined,
      });
    },
    onSuccess: (res, action) => {
      const stationCode = stageStationMap[currentStep] || '';
      toast.success(
        action === 'START' ? 'Stage Started' : 'Stage Closed',
        `${res.job_card_no} · ${stationCode}`
      );
      void queryClient.invalidateQueries({ queryKey: ['job-cards'] });
      void queryClient.invalidateQueries({ queryKey: ['job-card', selectedJobCard?.id] });
    },
    onError: (err: unknown) => {
      toast.error('Stage Action Failed', getApiErrorMessage(err, 'Could not record stage scan'));
    },
  });

  return (
    <div className="space-y-6">
      <WorkflowHeader
        currentStep={currentStep}
        currentStepData={currentStepData}
        jobCards={jobCards}
        selectedJobCardId={selectedJobCardId}
        onSelectJobCard={setSelectedJobCardId}
        viewMode={viewMode}
        onToggleViewMode={() => setViewMode(viewMode === 'matrix' ? 'step' : 'matrix')}
        onPrevStep={() => setCurrentStep(Math.max(1, currentStep - 1))}
        onNextStep={() => setCurrentStep(Math.min(10, currentStep + 1))}
        onNavigateStation={(route) => navigate(route)}
      />

      <WorkflowProgressBar
        steps={WORKFLOW_STEPS}
        currentStep={currentStep}
        viewMode={viewMode}
        onSelectStep={(stepNumber) => {
          setCurrentStep(stepNumber);
          setViewMode('step');
        }}
      />

      {viewMode === 'step' && stageStationMap[currentStep] && (
        <div className="card p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-body-sm text-[var(--color-text-secondary)]">
            Station <strong className="font-mono text-[var(--color-text-primary)]">{stageStationMap[currentStep]}</strong>
            {selectedJobCard ? ` · ${selectedJobCard.job_card_no}` : ''}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              leftIcon={<Play className="w-3.5 h-3.5" />}
              loading={stageScanMutation.isPending}
              disabled={!selectedJobCard}
              onClick={() => stageScanMutation.mutate('START')}
            >
              Start Stage
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              leftIcon={<Square className="w-3.5 h-3.5" />}
              loading={stageScanMutation.isPending}
              disabled={!selectedJobCard}
              onClick={() => stageScanMutation.mutate('CLOSE')}
            >
              Close Stage
            </Button>
          </div>
        </div>
      )}

      {viewMode === 'matrix' ? (
        <WorkflowMatrixView
          steps={WORKFLOW_STEPS}
          currentStep={currentStep}
          selectedJobCardId={selectedJobCardId}
          onSelectStep={(stepNumber) => {
            setCurrentStep(stepNumber);
            setViewMode('step');
          }}
        />
      ) : (
        <div className="space-y-6">{renderStepContent()}</div>
      )}

      <div className="pt-4 border-t border-[var(--color-border-subtle)] text-center text-caption text-[var(--color-text-muted)]">
        YasrahGlass Manufacturing · MES
      </div>
    </div>
  );
}
