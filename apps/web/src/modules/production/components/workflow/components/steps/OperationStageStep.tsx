import { useState } from 'react';
import { ArrowRight, CheckCircle, ExternalLink, QrCode } from 'lucide-react';
import type { OperationStageConfig } from '../../workflowData';

export function OperationStageStep({
  config,
  onOpenScanner,
  onNextStep,
}: {
  config: OperationStageConfig;
  onOpenScanner?: () => void;
  onNextStep: () => void;
}) {
  const [scanMode, setScanMode] = useState<'START' | 'CLOSE'>('CLOSE');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{config.title}</h1>
          <p className="text-xs text-gray-500 mt-0.5">{config.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="bg-emerald-100 text-emerald-800 text-xs font-semibold px-2.5 py-1 rounded">Completed</span>
          {config.stepNumber === 3 && (
            <div className="bg-gray-100 p-0.5 rounded-lg flex text-xs">
              {(['START', 'CLOSE'] as const).map((mode) => (
                <button
                  key={mode}
                  onClick={() => setScanMode(mode)}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-all ${
                    scanMode === mode
                      ? `bg-white shadow ${mode === 'START' ? 'text-blue-900' : 'text-emerald-900'}`
                      : 'text-gray-500'
                  }`}
                >
                  {mode} View
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {config.stepNumber === 3 && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-3.5 bg-white rounded-xl border border-gray-200 text-xs shadow-sm">
          <div>
            <span className="text-gray-400 block text-[10px] uppercase">Job Card</span>
            <span className="font-bold text-gray-900 font-mono">JC-2026-1048</span>
          </div>
          <div>
            <span className="text-gray-400 block text-[10px] uppercase">Order</span>
            <span className="font-bold text-gray-900 font-mono">MO-2026-0876</span>
          </div>
          <div>
            <span className="text-gray-400 block text-[10px] uppercase">Station</span>
            <span className="font-bold text-gray-900">{config.stationCode}</span>
          </div>
          <div>
            <span className="text-gray-400 block text-[10px] uppercase">Planned Output</span>
            <span className="font-bold text-gray-900">{config.plannedQty}</span>
          </div>
          <div>
            <span className="text-gray-400 block text-[10px] uppercase">Operator</span>
            <span className="font-bold text-gray-900">{config.operatorDisplay}</span>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="card space-y-4">
          <h3 className="font-bold text-gray-900 text-sm">
            {config.stepNumber === 3
              ? scanMode === 'START'
                ? 'Station Scanner · Scan QR to START'
                : 'Station Scanner · Scan QR to CLOSE'
              : config.eventTitle}
          </h3>

          {config.stepNumber === 3 ? (
            <div className="border-2 border-dashed border-blue-400 rounded-xl bg-blue-50/50 p-5 flex flex-col items-center justify-center text-center">
              <div className="w-28 h-28 bg-white border border-gray-300 rounded-lg p-2 shadow-sm flex items-center justify-center mb-2">
                <QrCode className="w-20 h-20 text-gray-800" />
              </div>
              <span className="bg-emerald-100 text-emerald-800 text-xs font-bold px-3 py-1 rounded-full flex items-center gap-1.5">
                <CheckCircle className="w-3.5 h-3.5" />
                {scanMode === 'START' ? 'START QR scan accepted' : 'Closure QR scan accepted'}
              </span>
            </div>
          ) : (
            <>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
                <div className="font-bold">✓ START and CLOSE scans verified</div>
                Both event types use the same Job Card QR. Station {config.stationCode} identifies the department automatically.
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[10px] uppercase">Operator</span>
                  <span className="font-bold text-gray-900">{config.operatorDisplay}</span>
                </div>
                <div className="p-3 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[10px] uppercase">
                    {config.stepNumber === 5 ? 'Furnace ID' : 'Work Center'}
                  </span>
                  <span className="font-bold text-gray-900">{config.stationDisplay}</span>
                </div>
                <div className="p-3 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[10px] uppercase">START · SERVER TIME</span>
                  <span className="font-mono font-bold text-gray-900">{config.startTimestamp}</span>
                  <span className="text-[10px] text-gray-400 block">🔒 Not editable</span>
                </div>
                <div className="p-3 bg-gray-50 rounded border">
                  <span className="text-gray-500 block text-[10px] uppercase">END · SERVER TIME</span>
                  <span className="font-mono font-bold text-gray-900">{config.endTimestamp}</span>
                  <span className="text-[10px] text-gray-400 block">🔒 Not editable</span>
                </div>
              </div>
            </>
          )}

          {config.stepNumber === 3 && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900 flex items-start gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div>
                <div className="font-bold">
                  {scanMode === 'START' ? 'Cutting In Progress' : 'Cutting Completed & Locked'}
                </div>
                {config.completionSummary}
              </div>
            </div>
          )}
        </div>

        <div className="card space-y-4">
          <h3 className="font-bold text-gray-900 text-sm">
            {config.stepNumber === 5
              ? 'Furnace Production & Heat Batch Record'
              : config.stepNumber === 4
              ? 'Department Production Record'
              : config.eventTitle}
          </h3>

          <div className={`grid ${config.batchNo ? 'grid-cols-3' : 'grid-cols-2'} gap-3 text-xs`}>
            <div>
              <span className="text-gray-500 block">Planned Quantity</span>
              <span className="text-base font-bold text-gray-900">{config.plannedQty}</span>
            </div>
            <div>
              <span className="text-gray-500 block">Completed Quantity</span>
              <span className="text-base font-bold text-emerald-700">{config.completedQty}</span>
            </div>
            {config.batchNo && (
              <div>
                <span className="text-gray-500 block">Batch Number</span>
                <span className="text-base font-mono font-bold text-blue-900">{config.batchNo}</span>
              </div>
            )}
          </div>

          {config.stepNumber === 3 && (
            <div className="space-y-2 text-xs">
              <div className="p-2.5 bg-gray-50 rounded border flex justify-between">
                <span className="text-gray-500 uppercase text-[10px]">START TIMESTAMP (GST)</span>
                <span className="font-mono font-bold text-gray-900">{config.startTimestamp}</span>
              </div>
              <div className="p-2.5 bg-gray-50 rounded border flex justify-between">
                <span className="text-gray-500 uppercase text-[10px]">CLOSE TIMESTAMP (GST)</span>
                <span className="font-mono font-bold text-gray-900">{config.endTimestamp}</span>
              </div>
            </div>
          )}

          <div>
            <span className="text-gray-500 text-xs block mb-1">Department Comments</span>
            <div className="p-2.5 bg-gray-50 rounded border text-xs text-gray-800">{config.comments}</div>
          </div>

          {config.stepNumber !== 3 && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded text-xs text-emerald-900">
              <span className="font-bold">Completed:</span> {config.completionSummary}
            </div>
          )}
        </div>
      </div>

      <div className={`flex ${onOpenScanner ? 'justify-between' : 'justify-end'} items-center pt-2`}>
        {onOpenScanner && (
          <button
            onClick={onOpenScanner}
            className="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5 text-blue-700"
          >
            <ExternalLink className="w-3.5 h-3.5" /> Open Interactive Shop-Floor Scanner
          </button>
        )}
        <button onClick={onNextStep} className="btn-primary text-xs px-4 py-2 flex items-center gap-1.5">
          {config.nextLabel} <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
