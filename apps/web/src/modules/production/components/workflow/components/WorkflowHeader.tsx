import { ArrowLeft, ArrowRight, ChevronRight, ExternalLink, Grid } from 'lucide-react';
import type { JobCardResponse } from '@yasrah/api-client';
import type { WorkflowStepMeta } from '../workflowData';

interface WorkflowHeaderProps {
  currentStep: number;
  currentStepData: WorkflowStepMeta;
  jobCards?: JobCardResponse[];
  selectedJobCardId: string;
  onSelectJobCard: (jobCardNo: string) => void;
  viewMode: 'step' | 'matrix';
  onToggleViewMode: () => void;
  onPrevStep: () => void;
  onNextStep: () => void;
  onNavigateStation: (route: string) => void;
}

export function WorkflowHeader({
  currentStep,
  currentStepData,
  jobCards,
  selectedJobCardId,
  onSelectJobCard,
  viewMode,
  onToggleViewMode,
  onPrevStep,
  onNextStep,
  onNavigateStation,
}: WorkflowHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-gray-200">
      <div>
        <div className="text-xs text-gray-500 flex items-center gap-1.5 font-medium">
          <span>Manufacturing</span>
          <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
          <span>Production Workflow</span>
          <ChevronRight className="w-3.5 h-3.5 text-gray-400" />
          <span className="text-gray-900 font-semibold">{currentStepData.title}</span>
        </div>
        <div className="flex items-center gap-2.5 mt-1.5">
          <span className="text-[11px] font-bold tracking-wider text-blue-700 uppercase bg-blue-100 px-2.5 py-0.5 rounded">
            STEP {String(currentStep).padStart(2, '0')} OF 10 · MANUFACTURING WORKFLOW
          </span>
          <span className="text-xs text-gray-500">
            Work Center: <strong className="text-gray-800">{currentStepData.workCenter}</strong>
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {Array.isArray(jobCards) && jobCards.length > 0 && (
          <select
            value={selectedJobCardId}
            onChange={(e) => onSelectJobCard(e.target.value)}
            className="text-xs border border-gray-300 rounded-md px-2.5 py-1.5 bg-white font-medium text-gray-700 focus:outline-none focus:ring-1 focus:ring-blue-500"
            title="Select Active Job Card Traveler"
          >
            {jobCards.map((jc) => (
              <option key={jc.id} value={jc.job_card_no}>
                {jc.job_card_no} · {jc.status}
              </option>
            ))}
          </select>
        )}

        <button
          onClick={() => onNavigateStation(currentStepData.targetRoute)}
          className="btn-secondary text-xs flex items-center gap-1.5 px-3 py-1.5 text-blue-700 border-blue-200 hover:bg-blue-50"
          title="Open Dedicated Operational Station"
        >
          <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
          Live Station
        </button>

        <button onClick={onToggleViewMode} className="btn-secondary text-xs flex items-center gap-1.5 px-3 py-1.5">
          <Grid className="w-3.5 h-3.5 text-gray-600" />
          {viewMode === 'matrix' ? 'Step View' : '10-Step Matrix'}
        </button>

        <button
          onClick={onPrevStep}
          disabled={currentStep === 1}
          className="btn-secondary text-xs flex items-center gap-1 px-2.5 py-1.5 disabled:opacity-40"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Previous
        </button>

        <button
          onClick={onNextStep}
          disabled={currentStep === 10}
          className="btn-primary text-xs flex items-center gap-1 px-3 py-1.5 disabled:opacity-40"
        >
          Next <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
