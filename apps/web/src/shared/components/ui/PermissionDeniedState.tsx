import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from './Button';

export interface PermissionDeniedStateProps {
  title?: string;
  message?: string;
  requiredRole?: string;
  requiredFeatureKey?: string;
  onBack?: () => void;
  className?: string;
}

export function PermissionDeniedState({
  title = 'Access Denied',
  message = 'Your user account or company subscription does not have access to this resource.',
  requiredRole,
  requiredFeatureKey,
  onBack,
  className = '',
}: PermissionDeniedStateProps) {
  const navigate = useNavigate();

  return (
    <div
      className={`rounded-xl border border-amber-200 bg-amber-50/40 p-8 text-center text-amber-950 max-w-xl mx-auto my-8 ${className}`}
      role="status"
      aria-live="polite"
    >
      <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-amber-100 text-amber-700 mb-4 mx-auto shadow-sm">
        <ShieldAlert className="w-7 h-7" aria-hidden="true" />
      </div>
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">{message}</p>

      {(requiredRole || requiredFeatureKey) && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {requiredRole && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-amber-100 text-amber-800 border border-amber-300">
              Required Role: <strong className="ml-1 font-mono">{requiredRole}</strong>
            </span>
          )}
          {requiredFeatureKey && (
            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-800 border border-blue-300">
              Required Feature: <strong className="ml-1 font-mono">{requiredFeatureKey}</strong>
            </span>
          )}
        </div>
      )}

      <div className="mt-6 flex items-center justify-center gap-3">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          leftIcon={<ArrowLeft className="w-4 h-4" />}
          onClick={onBack || (() => navigate(-1))}
        >
          Go Back
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={() => navigate('/dashboard')}
        >
          Return to Dashboard
        </Button>
      </div>
    </div>
  );
}
