import { ReactNode } from 'react';
import { CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

export type StepperOrientation = 'horizontal' | 'vertical';
export type StepperVariant = 'default' | 'compact' | 'numbered';

export interface StepperStep {
  id: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
}

export interface StepperProps {
  steps: StepperStep[];
  currentStep: string;
  completedSteps?: string[];
  errorSteps?: string[];
  orientation?: StepperOrientation;
  variant?: StepperVariant;
  onStepClick?: (stepId: string) => void;
  className?: string;
  showDescriptions?: boolean;
  clickable?: boolean;
}

const stepStatusStyles = {
  pending: 'bg-[var(--color-neutral-200)] text-[var(--color-neutral-500)] border-[var(--color-neutral-300)]',
  active: 'bg-[var(--color-brand-primary)] text-white border-[var(--color-brand-primary)] shadow-[var(--shadow-brand-sm)]',
  completed: 'bg-[var(--color-status-success-text)] text-white border-[var(--color-status-success-text)]',
  error: 'bg-[var(--color-status-danger-text)] text-white border-[var(--color-status-danger-text)]',
};

const lineStyles = {
  pending: 'bg-[var(--color-neutral-200)]',
  active: 'bg-[var(--color-brand-primary)]',
  completed: 'bg-[var(--color-status-success-text)]',
  error: 'bg-[var(--color-status-danger-text)]',
};

function getStepStatus(stepId: string, currentStep: string, completedSteps: string[] = [], errorSteps: string[] = []) {
  if (errorSteps.includes(stepId)) return 'error';
  if (stepId === currentStep) return 'active';
  if (completedSteps.includes(stepId)) return 'completed';
  return 'pending';
}

export function Stepper({
  steps,
  currentStep,
  completedSteps = [],
  errorSteps = [],
  orientation = 'horizontal',
  variant = 'default',
  onStepClick,
  className = '',
  showDescriptions = true,
  clickable = true,
}: StepperProps) {
  const isVertical = orientation === 'vertical';
  const isCompact = variant === 'compact';

  return (
    <nav aria-label="Progress steps" className={`flex ${isVertical ? 'flex-col' : 'flex-row overflow-x-auto pb-1'} ${className}`}>
      <ol className={`flex ${isVertical ? 'flex-col' : 'flex-row min-w-[720px]'} w-full ${isVertical ? 'gap-6' : ''}`}>
        {steps.map((step, index) => {
          const status = getStepStatus(step.id, currentStep, completedSteps, errorSteps);
          const isLast = index === steps.length - 1;
          const isActive = step.id === currentStep;
          const isClickable = clickable && !step.disabled && onStepClick;

          return (
            <li key={step.id} className={`flex ${isVertical ? 'flex-col items-start' : 'flex-1 flex-col items-center'} relative`}>
              {/* Connecting line */}
              {!isLast && !isVertical && (
                <div
                  className="absolute top-[16px] left-1/2 w-full h-0.5 z-0"
                  aria-hidden="true"
                >
                  <div
                    className={`w-full h-full ${lineStyles[status === 'completed' ? 'completed' : 'pending']}`}
                    style={{
                      transformOrigin: 'left center',
                      transform: status === 'completed' ? 'scaleX(1)' : 'scaleX(0)',
                    }}
                  />
                </div>
              )}

              {!isLast && isVertical && (
                <div
                  className="absolute left-[16px] top-10 bottom-0 w-0.5 z-0"
                  aria-hidden="true"
                >
                  <div
                    className={`h-full ${lineStyles[status === 'completed' ? 'completed' : 'pending']}`}
                    style={{
                      transformOrigin: 'top center',
                      transform: status === 'completed' ? 'scaleY(1)' : 'scaleY(0)',
                    }}
                  />
                </div>
              )}

              {/* Step content */}
              <div
                className={`relative z-10 w-full ${isVertical ? 'flex items-start gap-4' : 'flex flex-col items-center'}`}
              >
                <div
                  className={`
                    flex items-center justify-center rounded-full border-2 transition-all duration-300
                    ${isCompact ? 'w-stepper-icon-sm h-stepper-icon-sm text-xs' : 'w-stepper-icon h-stepper-icon text-sm'}
                    ${stepStatusStyles[status]}
                  `}
                  role="status"
                  aria-label={`Step ${index + 1}: ${step.label}, ${status}`}
                  tabIndex={0}
                >
                  {status === 'completed' ? (
                    <CheckCircle className="w-stepper-icon-sm h-stepper-icon-sm" aria-hidden="true" />
                  ) : status === 'error' ? (
                    <AlertCircle className="w-stepper-icon-sm h-stepper-icon-sm" aria-hidden="true" />
                  ) : status === 'active' && !step.icon ? (
                    <Loader2 className="w-stepper-icon-sm h-stepper-icon-sm animate-spin" aria-hidden="true" />
                  ) : step.icon ? (
                    <span className="flex-shrink-0" aria-hidden="true">{step.icon}</span>
                  ) : (
                    <span className="font-bold" aria-hidden="true">{index + 1}</span>
                  )}
                </div>

                {!isVertical && (
                  <div className="mt-2 text-center w-full px-1">
                    <p className={`text-[11px] leading-tight font-medium line-clamp-2 ${isActive ? 'text-[var(--color-text-primary)] font-semibold' : 'text-[var(--color-text-muted)]'}`}>
                      {step.label}
                    </p>
                    {showDescriptions && step.description && (
                      <p className={`text-[10px] truncate mt-0.5 ${isActive ? 'text-[var(--color-text-secondary)]' : 'text-[var(--color-text-muted)]'}`}>
                        {step.description}
                      </p>
                    )}
                  </div>
                )}

                {showDescriptions && isVertical && (
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className={`text-sm font-medium truncate ${isActive ? 'text-[var(--color-text-primary)]' : 'text-[var(--color-text-muted)]'}`}>
                        {step.label}
                      </p>
                      <span
                        className={`
                          flex-shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold
                          ${status === 'completed' ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]' :
                            status === 'active' ? 'bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)]' :
                            status === 'error' ? 'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)]' :
                            'bg-[var(--color-neutral-100)] text-[var(--color-neutral-500)]'
                          }
                        `}
                        aria-label={`Status: ${status}`}
                      >
                        {status === 'completed' ? 'Done' : status === 'active' ? 'Active' : status === 'error' ? 'Error' : 'Pending'}
                      </span>
                    </div>
                    {step.description && (
                      <p className={`mt-1 text-sm ${isActive ? 'text-[var(--color-text-secondary)]' : 'text-[var(--color-text-muted)]'}`}>
                        {step.description}
                      </p>
                    )}
                  </div>
                )}

                {isClickable && (
                  <button
                    type="button"
                    onClick={() => onStepClick?.(step.id)}
                    className={`absolute inset-0 -m-1 rounded-full focus-ring ${isVertical ? '' : 'w-stepper-icon h-stepper-icon'} focus:z-10`}
                    aria-label={`Go to step ${index + 1}: ${step.label}`}
                    aria-current={isActive ? 'step' : undefined}
                    disabled={step.disabled}
                  >
                    <span className="sr-only">Go to {step.label}</span>
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// Compact stepper for tight spaces
export function CompactStepper({
  steps,
  currentStep,
  completedSteps = [],
  errorSteps = [],
  onStepClick,
  className = '',
}: Omit<StepperProps, 'variant' | 'orientation' | 'showDescriptions'>) {
  return (
    <Stepper
      steps={steps}
      currentStep={currentStep}
      completedSteps={completedSteps}
      errorSteps={errorSteps}
      onStepClick={onStepClick}
      variant="compact"
      orientation="horizontal"
      showDescriptions={false}
      className={className}
    />
  );
}

// Vertical stepper for workflow pages
export function VerticalStepper({
  steps,
  currentStep,
  completedSteps = [],
  errorSteps = [],
  onStepClick,
  className = '',
}: Omit<StepperProps, 'variant' | 'orientation'>) {
  return (
    <Stepper
      steps={steps}
      currentStep={currentStep}
      completedSteps={completedSteps}
      errorSteps={errorSteps}
      onStepClick={onStepClick}
      variant="default"
      orientation="vertical"
      showDescriptions={true}
      className={className}
    />
  );
}