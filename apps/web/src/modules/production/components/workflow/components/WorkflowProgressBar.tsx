import type { WorkflowStepMeta } from '../workflowData';

interface WorkflowProgressBarProps {
  steps: WorkflowStepMeta[];
  currentStep: number;
  viewMode: 'step' | 'matrix';
  onSelectStep: (stepNumber: number) => void;
}

export function WorkflowProgressBar({
  steps,
  currentStep,
  viewMode,
  onSelectStep,
}: WorkflowProgressBarProps) {
  return (
    <div className="bg-white p-2.5 rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
      <div className="flex items-center gap-1.5 min-w-[950px]">
        {steps.map((step) => {
          const isActive = currentStep === step.number && viewMode === 'step';
          const isPassed = currentStep > step.number;
          return (
            <button
              key={step.number}
              onClick={() => onSelectStep(step.number)}
              className={`flex-1 py-1.5 px-2 rounded-lg text-left transition-all text-xs border ${
                isActive
                  ? 'bg-sidebar-bg-active text-sidebar-text-primary border-sidebar-bg-active shadow-sm'
                  : isPassed
                  ? 'bg-blue-50/70 text-blue-900 border-blue-200 hover:bg-blue-100/60'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className={`font-bold ${isActive ? 'text-blue-300' : isPassed ? 'text-blue-700' : 'text-gray-500'}`}>
                  S{String(step.number).padStart(2, '0')}
                </span>
                <span
                  className={`w-2 h-2 rounded-full ${
                    isActive ? 'bg-amber-400 ring-2 ring-amber-300/40' : isPassed ? 'bg-emerald-500' : 'bg-gray-300'
                  }`}
                />
              </div>
              <div className="truncate font-semibold mt-0.5">{step.title}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
