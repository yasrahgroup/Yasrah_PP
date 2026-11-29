import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message?: string;
  details?: string;
  onRetry?: () => void;
  className?: string;
  isRetrying?: boolean;
}

export function ErrorState({
  title = 'Something went wrong',
  message = 'An unexpected error occurred while loading this section.',
  details,
  onRetry,
  className = '',
  isRetrying = false,
}: ErrorStateProps) {
  return (
    <div
      className={`rounded-xl border border-rose-200 bg-rose-50/50 p-6 text-center text-rose-900 ${className}`}
      role="alert"
    >
      <div className="inline-flex items-center justify-center w-12 h-12 rounded-xl bg-rose-100 text-rose-600 mb-3 mx-auto">
        <AlertTriangle className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-base font-semibold text-rose-900">{title}</h3>
      <p className="mt-1 text-sm text-rose-700 max-w-md mx-auto">{message}</p>
      {details && (
        <div className="mt-3 p-2 bg-white/80 border border-rose-200 rounded text-xs font-mono text-rose-800 text-left max-w-lg mx-auto overflow-x-auto">
          {details}
        </div>
      )}
      {onRetry && (
        <div className="mt-4">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onRetry}
            disabled={isRetrying}
            className="border-rose-300 text-rose-800 hover:bg-rose-100"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isRetrying ? 'animate-spin' : ''}`} />
            {isRetrying ? 'Retrying...' : 'Try Again'}
          </Button>
        </div>
      )}
    </div>
  );
}
