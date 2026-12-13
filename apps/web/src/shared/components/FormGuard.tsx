import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { Modal } from './ui/Modal';
import { Button } from './ui/Button';

interface FormGuardProps {
  /** Whether the form has unsaved changes */
  hasUnsavedChanges: boolean;
  /** Custom warning message */
  message?: string;
  /** Children to render */
  children: React.ReactNode;
  /** Optional callback when user confirms leaving */
  onConfirmLeave?: () => void;
  /** Optional callback when user cancels leaving */
  onCancelLeave?: () => void;
}

/**
 * Component that wraps a form and prevents navigation away when there are unsaved changes.
 * Uses a non-blocking React modal dialog compatible with iframe environments.
 */
export function FormGuard({
  hasUnsavedChanges,
  message = 'You have unsaved changes. Are you sure you want to leave?',
  children,
  onConfirmLeave,
  onCancelLeave,
}: FormGuardProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const lastLocationRef = useRef(location);

  const { confirmLeave, isPromptOpen, promptMessage, proceedLeave, cancelLeave } = useUnsavedChanges({
    hasUnsavedChanges,
    message,
    onConfirmLeave: () => {
      lastLocationRef.current = location;
      onConfirmLeave?.();
    },
    onCancelLeave: () => {
      if (lastLocationRef.current.pathname !== location.pathname) {
        navigate(lastLocationRef.current, { replace: true });
      }
      onCancelLeave?.();
    },
  });

  // Track location changes
  useEffect(() => {
    if (hasUnsavedChanges && lastLocationRef.current.pathname !== location.pathname) {
      const canLeave = confirmLeave();
      if (canLeave) {
        lastLocationRef.current = location;
      }
    } else if (!hasUnsavedChanges) {
      lastLocationRef.current = location;
    }
  }, [location, hasUnsavedChanges, confirmLeave]);

  return (
    <>
      {children}
      <Modal isOpen={isPromptOpen} onClose={cancelLeave} title="Unsaved Changes" size="sm">
        <div className="space-y-4">
          <p className="text-sm text-[var(--color-text-secondary)]">{promptMessage}</p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={cancelLeave}>
              Stay on Page
            </Button>
            <Button variant="danger" onClick={proceedLeave}>
              Leave Without Saving
            </Button>
          </div>
        </div>
      </Modal>
    </>
  );
}

/**
 * Higher-order component to wrap any form with unsaved changes protection
 */
export function withFormGuard<P extends object>(
  WrappedComponent: React.ComponentType<P>,
  getHasUnsavedChanges: (props: P) => boolean,
  message?: string
) {
  return function FormGuardWrapper(props: P) {
    const hasUnsavedChanges = getHasUnsavedChanges(props);

    return (
      <FormGuard hasUnsavedChanges={hasUnsavedChanges} message={message}>
        <WrappedComponent {...props} />
      </FormGuard>
    );
  };
}