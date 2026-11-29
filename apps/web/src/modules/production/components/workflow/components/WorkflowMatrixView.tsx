import { ArrowRight } from 'lucide-react';
import type { WorkflowStepMeta } from '../workflowData';

interface WorkflowMatrixViewProps {
  steps: WorkflowStepMeta[];
  currentStep: number;
  selectedJobCardId: string;
  onSelectStep: (stepNumber: number) => void;
}

export function WorkflowMatrixView({
  steps,
  currentStep,
  selectedJobCardId,
  onSelectStep,
}: WorkflowMatrixViewProps) {
  return (
    <div className="space-y-4">
      <div className="bg-gradient-to-r from-[#0d2347] to-[#1a4a84] text-white p-5 rounded-2xl shadow">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-xl font-bold">10-Step Glass Manufacturing Lifecycle Matrix</h2>
            <p className="text-xs text-blue-200 mt-1 max-w-2xl">
              Sequential workflow tracking from initial order creation and job traveler QR printing through cutting,
              edge grinding, furnace tempering, IGU assembly, QC hold & rework resolution, packing release controls,
              and final job closure.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span className="bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-xs px-3 py-1 rounded-full font-medium">
              Active Traveler: {selectedJobCardId}
            </span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
        {steps.map((step) => (
          <div
            key={step.number}
            onClick={() => onSelectStep(step.number)}
            className={`card hover:shadow-md cursor-pointer transition-all border p-3.5 flex flex-col justify-between ${
              currentStep === step.number
                ? 'border-blue-600 ring-2 ring-blue-500/20 bg-blue-50/20'
                : 'border-gray-200 hover:border-blue-400'
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-100 px-2 py-0.5 rounded">
                  STEP {String(step.number).padStart(2, '0')}
                </span>
                <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${step.color}`}>
                  {step.status}
                </span>
              </div>
              <h3 className="font-bold text-gray-900 text-sm mb-1 leading-snug">{step.title}</h3>
              <p className="text-xs text-gray-500 leading-relaxed line-clamp-2">{step.subtitle}</p>
            </div>
            <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between text-xs text-blue-600 font-semibold">
              <span>Open Stage</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
