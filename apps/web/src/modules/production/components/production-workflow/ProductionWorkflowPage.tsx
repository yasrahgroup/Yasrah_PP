import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Grid } from 'lucide-react';
import { jobCardsApi } from '../../../../shared/api/endpoints';
import { Button, Card, Badge, Stepper, useToast } from '../../../../shared/components/ui';
import { Step1CreateOrder } from './steps/Step1CreateOrder';
import { Step2JobCard } from './steps/Step2JobCard';
import { ManufacturingStep } from './steps/ManufacturingStep';

const WORKFLOW_STEPS = [
  { id: '1', label: 'Create Production Order', description: 'Order parameters, automated area calculation and routing template', href: '/workflow?step=1' },
  { id: '2', label: 'Generate Job Card & QR', description: 'Unique opaque QR token and department-wise planned quantities', href: '/workflow?step=2' },
  { id: '3', label: 'Glass Cutting', description: 'START scan, 80 lites production, 0 breakage, server timestamps & CLOSE', href: '/workflow?step=3' },
  { id: '4', label: 'Edge Grinding', description: 'Uses same QR code; arrising & chip inspection; server timestamps recorded', href: '/workflow?step=4' },
  { id: '5', label: 'Tempering', description: 'Glaston furnace tracking, batch T-2310 verification, heat-treatment closure', href: '/workflow?step=5' },
  { id: '6', label: 'IGU Assembly', description: 'Dual-lite assembly: 24 completed, 16 outstanding awaiting curing', href: '/workflow?step=6' },
  { id: '7', label: 'Quality Control', description: '24 inspected: 22 approved, 2 held for sealant rework', href: '/workflow?step=7' },
  { id: '8', label: 'Packing & Dispatch', description: 'QR scan, 20 packed on rack D-14; strict enforcement of QC release balance', href: '/workflow?step=8' },
  { id: '9', label: 'Rework Resolution', description: 'Corrective actions on RW-1048-01 & 02; re-inspection; all 40 released', href: '/workflow?step=9' },
  { id: '10', label: 'Final Completion & Audit', description: 'All 6 departments reconciled (40/40 units); complete 12 immutable GST events', href: '/workflow?step=10' },
] as const;

type StepId = typeof WORKFLOW_STEPS[number]['id'];

const stepStatus: Record<StepId, 'pending' | 'active' | 'completed' | 'error'> = {
  '1': 'completed',
  '2': 'completed',
  '3': 'completed',
  '4': 'completed',
  '5': 'completed',
  '6': 'active',
  '7': 'pending',
  '8': 'pending',
  '9': 'pending',
  '10': 'pending',
};

const stepWorkCenters: Record<StepId, string> = {
  '1': 'Production Planning',
  '2': 'Production Control',
  '3': 'WC-CUT-01 · CNC Cutting Table',
  '4': 'WC-EDG-01 · Bavelloni Edger',
  '5': 'WC-TMP-01 · Tempering Furnace',
  '6': 'WC-IGU-01 · Lisec Automated Line',
  '7': 'WC-QC-01 · QC Inspection Station',
  '8': 'WC-PACK-01 · Packing & Dispatch Station',
  '9': 'WC-QC-01 · Re-inspection Bay',
  '10': 'ERP Central Server',
};

const stepDetails: Record<StepId, {
  operator: string;
  stationCode: string;
  plannedQty: string;
  completedQty: string;
  breakageQty?: string;
  batchNo?: string;
  startTime: string;
  endTime: string;
  comments: string;
  showCuttingMode?: boolean;
}> = {
  '1': {
    operator: '—',
    stationCode: '—',
    plannedQty: '—',
    completedQty: '—',
    startTime: '—',
    endTime: '—',
    comments: '—',
  },
  '2': {
    operator: '—',
    stationCode: '—',
    plannedQty: '—',
    completedQty: '—',
    startTime: '—',
    endTime: '—',
    comments: '—',
  },
  '3': {
    operator: 'Rashid · OP-001',
    stationCode: 'WC-CUT-01',
    plannedQty: '80 lites',
    completedQty: '80 lites',
    breakageQty: '0 lites',
    startTime: '22 Oct 2026 · 08:00:12',
    endTime: '22 Oct 2026 · 12:30:45',
    comments: 'Cutting completed as per approved sizes. No breakage reported.',
    showCuttingMode: true,
  },
  '4': {
    operator: 'Joseph · OP-002',
    stationCode: 'WC-EDG-01',
    plannedQty: '80 lites',
    completedQty: '80 lites',
    startTime: '22 Oct 2026 · 13:00:05',
    endTime: '22 Oct 2026 · 17:15:28',
    comments: 'All glass edges arrised and checked for chips.',
  },
  '5': {
    operator: 'Arun · OP-003',
    stationCode: 'WC-TMP-01',
    plannedQty: '80 lites',
    completedQty: '80 lites',
    batchNo: 'T-2310',
    startTime: '23 Oct 2026 · 08:00:09',
    endTime: '23 Oct 2026 · 12:45:17',
    comments: 'Tempering completed. Batch T-2310 verified. All 80 lites accepted.',
  },
  '6': {
    operator: 'Imran · OP-004',
    stationCode: 'WC-IGU-01',
    plannedQty: '40 units',
    completedQty: '24 units',
    startTime: '24 Oct 2026 · 08:00:33',
    endTime: '— Pending CLOSE scan',
    comments: '24 IGUs assembled; remaining 16 awaiting assembly and curing.',
  },
  '7': {
    operator: 'Mohammed · OP-005',
    stationCode: 'WC-QC-01',
    plannedQty: '24 units presented',
    completedQty: '22 passed, 2 held',
    startTime: '24 Oct 2026 · 14:00:21',
    endTime: '— Pending final QC CLOSE scan',
    comments: '22 IGUs passed. Two units held due to sealant issues; send for corrective rework.',
  },
  '8': {
    operator: 'Suresh · OP-006',
    stationCode: 'WC-PACK-01',
    plannedQty: '40 units',
    completedQty: '20 units',
    startTime: '24 Oct 2026 · 16:00:18',
    endTime: '— Pending CLOSE scan',
    comments: '20 approved IGUs packed on rack D-14; balance pending QC clearance.',
  },
  '9': {
    operator: 'Mohammed · OP-005',
    stationCode: 'WC-QC-01',
    plannedQty: '2 units rework',
    completedQty: '2 units released',
    startTime: '27 Oct 2026 · 10:00:00',
    endTime: '27 Oct 2026 · 11:06:10',
    comments: 'Both held units re-inspected and released. All 40 units now QC approved.',
  },
  '10': {
    operator: 'System',
    stationCode: 'ERP Central',
    plannedQty: '40 units',
    completedQty: '40 units',
    startTime: '22 Oct 2026 · 08:00:12',
    endTime: '27 Oct 2026 · 16:40:52',
    comments: 'All six departments closed. Job card locked and audit trail complete.',
  },
};

export interface ProductionWorkflowPageProps {
  initialStep?: number | string;
}

export function ProductionWorkflowPage({ initialStep: propInitialStep }: ProductionWorkflowPageProps = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { success: showToast } = useToast();

  const stepParam = searchParams.get('step');
  const initialStep = stepParam && WORKFLOW_STEPS.find(s => s.id === stepParam)
    ? (stepParam as StepId)
    : propInitialStep && WORKFLOW_STEPS.find(s => s.id === String(propInitialStep))
      ? (String(propInitialStep) as StepId)
      : '1';
  const [currentStep, setCurrentStep] = useState<StepId>(initialStep);
  const [viewMode, setViewMode] = useState<'step' | 'matrix'>('step');
  const [selectedJobCardId, setSelectedJobCardId] = useState<string>('JC-2026-1048');
  const [cuttingMode, setCuttingMode] = useState<'START' | 'CLOSE'>('CLOSE');

  // Order creation form data for summary display
  const orderFormData = {
    customerName: 'Al Noor Contracting LLC',
    projectName: 'Dubai Commercial Tower',
    productType: 'Double Glazed Unit (DGU)',
    glassSpec: '6 mm Clear Toughened + 12 mm Argon + 6 mm Low-E Toughened',
    widthMm: 1200,
    heightMm: 1800,
    quantity: 40,
    deliveryDate: '2026-12-25',
    drawingRef: 'DR-AT-118 · PO-4587',
    instructions: 'Low-E coating on surface #3; black warm-edge spacer',
  };

  // Sync with URL
  useEffect(() => {
    if (stepParam && WORKFLOW_STEPS.find(s => s.id === stepParam)) {
      setCurrentStep(stepParam as StepId);
    }
  }, [stepParam]);

  const handleStepChange = useCallback((stepId: StepId) => {
    setCurrentStep(stepId);
    setSearchParams({ step: stepId }, { replace: true });
    setViewMode('step');
  }, [setSearchParams]);

  const handleNextStep = useCallback(() => {
    const currentIndex = WORKFLOW_STEPS.findIndex(s => s.id === currentStep);
    if (currentIndex < WORKFLOW_STEPS.length - 1) {
      handleStepChange(WORKFLOW_STEPS[currentIndex + 1].id);
    }
  }, [currentStep, handleStepChange]);

  const handlePrevStep = useCallback(() => {
    const currentIndex = WORKFLOW_STEPS.findIndex(s => s.id === currentStep);
    if (currentIndex > 0) {
      handleStepChange(WORKFLOW_STEPS[currentIndex - 1].id);
    }
  }, [currentStep, handleStepChange]);

  const handleOrderCreated = useCallback((orderNo: string) => {
    showToast({
      title: 'Order Created',
      message: `Production Order ${orderNo} created and Job Card generated successfully!`,
    });
    queryClient.invalidateQueries({ queryKey: ['orders'] });
    queryClient.invalidateQueries({ queryKey: ['job-cards'] });
  }, [queryClient, showToast]);

  const { data: jobCards } = useQuery({
    queryKey: ['job-cards'],
    queryFn: () => jobCardsApi.list(),
  });

  const currentStepIndex = WORKFLOW_STEPS.findIndex(s => s.id === currentStep);
  const completedSteps = WORKFLOW_STEPS.slice(0, currentStepIndex).map(s => s.id) as StepId[];
  const stepData = stepDetails[currentStep];

  const renderStepContent = () => {
    switch (currentStep) {
      case '1':
        return (
          <Step1CreateOrder
            onNext={handleNextStep}
            onOrderCreated={handleOrderCreated}
          />
        );
      case '2':
        return (
          <Step2JobCard
            onNext={handleNextStep}
            jobCardNo={selectedJobCardId}
            orderNo="MO-2026-0876"
            customer={orderFormData.customerName}
            project={orderFormData.projectName}
            product={orderFormData.productType}
            dimensions={`${orderFormData.widthMm} × ${orderFormData.heightMm} mm`}
            quantity={orderFormData.quantity}
            lites={orderFormData.quantity * 2}
            area={`${((orderFormData.widthMm * orderFormData.heightMm) / 1_000_000 * orderFormData.quantity).toFixed(2)} m²`}
            deliveryDate={orderFormData.deliveryDate}
            drawingRef={orderFormData.drawingRef}
            spec={orderFormData.glassSpec}
          />
        );
      default:
        return (
          <ManufacturingStep
            stepNumber={Number(currentStep)}
            title={WORKFLOW_STEPS[currentStepIndex].label}
            subtitle={WORKFLOW_STEPS[currentStepIndex].description}
            status={stepStatus[currentStep]}
            workCenter={stepWorkCenters[currentStep]}
            operator={stepData.operator}
            stationCode={stepData.stationCode}
            plannedQty={stepData.plannedQty}
            completedQty={stepData.completedQty}
            breakageQty={stepData.breakageQty}
            batchNo={stepData.batchNo}
            startTime={stepData.startTime}
            endTime={stepData.endTime}
            comments={stepData.comments}
            showCuttingMode={stepData.showCuttingMode}
            cuttingMode={cuttingMode}
            onCuttingModeChange={setCuttingMode}
            onNext={handleNextStep}
            onOpenStation={() => navigate(`/scan?station=${stepData.stationCode}`)}
            nextStepLabel={currentStep === '10' ? 'View Audit Trail' : `Next: Step ${Number(currentStep) + 1}`}
          />
        );
    }
  };

  const stepperSteps = WORKFLOW_STEPS.map(step => ({
    id: step.id,
    label: step.label,
    description: step.description,
    onClick: () => handleStepChange(step.id),
    disabled: false,
  }));

  return (
    <div className="space-y-6">
      {/* Top Header & Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[var(--color-border-subtle)]">
        <div>
          <nav className="text-xs text-[var(--color-text-muted)] flex items-center gap-1.5 font-medium mb-1.5" aria-label="Breadcrumb">
            <span>Manufacturing</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Production Workflow</span>
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="text-[var(--color-text-primary)] font-semibold">{WORKFLOW_STEPS[currentStepIndex].label}</span>
          </nav>
          <div className="flex items-center gap-2.5 mt-1.5 flex-wrap">
            <span className="text-[11px] font-bold tracking-wider text-[var(--color-brand-primary)] uppercase bg-[var(--color-brand-primary-light)] px-2.5 py-0.5 rounded">
              STEP {String(currentStep).padStart(2, '0')} OF 10 · MANUFACTURING WORKFLOW
            </span>
            <span className="text-xs text-[var(--color-text-muted)]">
              Work Center: <strong className="text-[var(--color-text-primary)]">{stepWorkCenters[currentStep]}</strong>
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Job Card Selector */}
          {jobCards && jobCards.length > 0 && (
            <select
              value={selectedJobCardId}
              onChange={(e) => setSelectedJobCardId(e.target.value)}
              className="text-xs border border-[var(--color-border-default)] rounded-md px-2.5 py-1.5 bg-[var(--color-bg-surface)] font-medium text-[var(--color-text-primary)] focus:ring-[var(--color-brand-primary)]"
              aria-label="Select Active Job Card Traveler"
            >
              {jobCards.map((jc: { id: string; job_card_no: string; status: string }) => (
                <option key={jc.id} value={jc.job_card_no}>
                  {jc.job_card_no} · {jc.status}
                </option>
              ))}
            </select>
          )}

          {/* View Mode Toggle */}
          <Button
            variant="outline"
            leftIcon={<Grid className="w-4 h-4" />}
            onClick={() => setViewMode(viewMode === 'matrix' ? 'step' : 'matrix')}
            size="sm"
          >
            {viewMode === 'matrix' ? 'Step View' : '10-Step Matrix'}
          </Button>

          {/* Navigation Buttons */}
          <Button
            variant="secondary"
            leftIcon={<ChevronLeft className="w-4 h-4" />}
            onClick={handlePrevStep}
            disabled={currentStep === '1'}
            size="sm"
          >
            Previous
          </Button>
          <Button
            variant="primary"
            rightIcon={<ChevronRight className="w-4 h-4" />}
            onClick={handleNextStep}
            disabled={currentStep === '10'}
            size="sm"
          >
            Next
          </Button>
        </div>
      </div>

      {/* 10-Step Progress Quick Selector Bar */}
      <Card className="p-2" variant="outlined">
        <Stepper
          steps={stepperSteps}
          currentStep={currentStep}
          completedSteps={completedSteps}
          variant="default"
          orientation="horizontal"
          onStepClick={(stepId: string) => handleStepChange(stepId as StepId)}
          showDescriptions={false}
        />
      </Card>

      {/* 10-STEP MATRIX VIEW */}
      {viewMode === 'matrix' && (
        <div className="space-y-4">
          <Card variant="filled" className="p-5">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <h2 className="text-heading-lg">10-Step Glass Manufacturing Lifecycle Matrix</h2>
                <p className="text-xs text-[var(--color-brand-primary-text)] mt-1 max-w-2xl">
                  Sequential workflow tracking from initial order creation and job traveler QR printing through cutting,
                  edge grinding, furnace tempering, IGU assembly, QC hold & rework resolution, packing release controls,
                  and final job closure.
                </p>
              </div>
              <Badge variant="info" label={`Active Traveler: ${selectedJobCardId}`} />
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
            {WORKFLOW_STEPS.map((step) => (
              <Card
                key={step.id}
                variant="default"
                hoverable
                onClick={() => handleStepChange(step.id)}
                className={`transition-all ${currentStep === step.id
                    ? 'border-[var(--color-brand-primary)] ring-2 ring-[var(--color-brand-primary)]/20 bg-[var(--color-brand-primary-light)]'
                    : 'hover:border-[var(--color-brand-primary)]'
                  }`}
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-bold uppercase tracking-wider ${currentStep === step.id ? 'text-[var(--color-brand-primary)]' : 'text-[var(--color-text-muted)]'
                      }`}>
                      STEP {step.id.padStart(2, '0')}
                    </span>
                    <Badge
                      variant={stepStatus[step.id] === 'completed' ? 'success' :
                        stepStatus[step.id] === 'active' ? 'info' :
                          stepStatus[step.id] === 'error' ? 'danger' : 'neutral'}
                      size="sm"
                    >
                      {stepStatus[step.id] === 'completed' ? 'Done' :
                        stepStatus[step.id] === 'active' ? 'Active' : 'Pending'}
                    </Badge>
                  </div>
                  <h3 className="font-bold text-[var(--color-text-primary)] text-sm mb-1 leading-snug">{step.label}</h3>
                  <p className="text-xs text-[var(--color-text-muted)] leading-relaxed line-clamp-2">{step.description}</p>
                </div>
                <div className="mt-3 pt-2.5 border-t border-[var(--color-border-subtle)] flex items-center justify-between text-xs text-[var(--color-brand-primary)] font-semibold">
                  <span>Open Stage</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* STEP VIEW */}
      {viewMode === 'step' && (
        <div className="space-y-6 animate-in">
          {renderStepContent()}
        </div>
      )}

      {/* Global Environment Footer */}
      <div className="pt-4 border-t border-[var(--color-border-subtle)] text-center text-xs text-[var(--color-text-muted)]">
        YasrahGLASS MANUFACTURING · Enterprise MES · Connected to Neon PostgreSQL Cloud Database · Timestamps shown in Gulf Standard Time (UTC+4)
      </div>
    </div>
  );
}