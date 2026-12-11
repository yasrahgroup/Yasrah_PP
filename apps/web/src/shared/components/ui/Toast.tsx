import { useState, useEffect, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, CheckCircle, AlertTriangle, Info, AlertCircle } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'warning' | 'info';

interface ToastProps {
  id: string;
  type: ToastType;
  title: string;
  message?: string;
  onClose: (id: string) => void;
  duration?: number;
  action?: { label: string; onClick: () => void };
}

const typeIcons: Record<ToastType, React.ComponentType<{ className?: string }>> = {
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

const typeStyles: Record<ToastType, string> = {
  success: 'border-[var(--color-status-success-border)] bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]',
  error: 'border-[var(--color-status-danger-border)] bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)]',
  warning: 'border-[var(--color-status-warning-border)] bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]',
  info: 'border-[var(--color-status-info-border)] bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)]',
};

// Type-specific accessible labels for screen readers
const typeLabels: Record<ToastType, string> = {
  success: 'Success',
  error: 'Error',
  warning: 'Warning',
  info: 'Information',
};

export function Toast({ id, type, title, message, onClose, duration = 5000, action }: ToastProps) {
  const [isVisible, setIsVisible] = useState(true);
  const Icon = typeIcons[type];

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(() => onClose(id), 300);
    }, duration);

    return () => clearTimeout(timer);
  }, [id, duration, onClose]);

  if (!isVisible) return null;

  return (
    <div
      className={`pointer-events-auto w-full max-w-md animate-in ${typeStyles[type]} border rounded-lg shadow-xl p-4 flex items-start gap-3`}
      role="alert"
      aria-live="assertive"
      aria-atomic="true"
      aria-label={`${typeLabels[type]}: ${title}`}
    >
      <Icon className="w-icon-sm h-icon-sm flex-shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="font-medium text-sm">{title}</p>
        {message && <p className="mt-0.5 text-sm opacity-90">{message}</p>}
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">
        {action && (
          <button
            onClick={action.onClick}
            className="text-sm font-medium underline hover:opacity-80 focus-ring px-1 min-w-[var(--touch-target-min)] min-h-[var(--touch-target-min)] flex items-center justify-center"
            aria-label={action.label}
          >
            {action.label}
          </button>
        )}
        <button
          onClick={() => {
            setIsVisible(false);
            setTimeout(() => onClose(id), 300);
          }}
          className="p-1 opacity-60 hover:opacity-100 rounded transition-opacity focus-ring min-w-[var(--touch-target-min)] min-h-[var(--touch-target-min)] flex items-center justify-center"
          aria-label="Dismiss notification"
        >
          <X className="w-icon-xs h-icon-xs" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}

interface ToastManagerProps {
  toasts: Array<{
    id: string;
    type: ToastType;
    title: string;
    message?: string;
    duration?: number;
    action?: { label: string; onClick: () => void };
  }>;
  onClose: (id: string) => void;
}

export function ToastManager({ toasts, onClose }: ToastManagerProps) {
  if (toasts.length === 0) return null;

  return createPortal(
    <div
      className="fixed bottom-4 right-4 z-[var(--z-toast)] flex flex-col gap-2 pointer-events-none max-w-md w-[calc(100vw-2rem)]"
      role="region"
      aria-label="Notifications"
      aria-live="polite"
      aria-atomic="true"
    >
      {toasts.map((toast) => (
        <Toast key={toast.id} {...toast} onClose={onClose} />
      ))}
    </div>,
    document.body
  );
}

// Hook for using toasts
export function useToast() {
  const [toasts, setToasts] = useState<ToastManagerProps['toasts']>([]);

  const addToast = useCallback((toast: Omit<ToastManagerProps['toasts'][0], 'id'>) => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts((prev) => [...prev, { ...toast, id }]);
    return id;
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const success = useCallback((titleOrOptions: string | { title: string; message?: string }, message?: string, options?: { duration?: number; action?: ToastManagerProps['toasts'][0]['action'] }) => {
    if (typeof titleOrOptions === 'object') {
      addToast({ type: 'success', title: titleOrOptions.title, message: titleOrOptions.message, ...options });
    } else {
      addToast({ type: 'success', title: titleOrOptions, message, ...options });
    }
  }, [addToast]);

  const error = useCallback((titleOrOptions: string | { title: string; message?: string }, message?: string, options?: { duration?: number; action?: ToastManagerProps['toasts'][0]['action'] }) => {
    if (typeof titleOrOptions === 'object') {
      addToast({ type: 'error', title: titleOrOptions.title, message: titleOrOptions.message, ...options });
    } else {
      addToast({ type: 'error', title: titleOrOptions, message, ...options });
    }
  }, [addToast]);

  const warning = useCallback((title: string, message?: string, options?: { duration?: number; action?: ToastManagerProps['toasts'][0]['action'] }) => {
    addToast({ type: 'warning', title, message, ...options });
  }, [addToast]);

  const info = useCallback((title: string, message?: string, options?: { duration?: number; action?: ToastManagerProps['toasts'][0]['action'] }) => {
    addToast({ type: 'info', title, message, ...options });
  }, [addToast]);

  return useMemo(
    () => ({
      toasts,
      addToast,
      removeToast,
      success,
      error,
      warning,
      info,
    }),
    [toasts, addToast, removeToast, success, error, warning, info]
  );
}