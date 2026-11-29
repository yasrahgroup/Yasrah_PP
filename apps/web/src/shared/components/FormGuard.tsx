import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';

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
 * Works with React Router's navigation (both programmatic and browser back/forward).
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

  const { confirmLeave } = useUnsavedChanges({
    hasUnsavedChanges,
    message,
    onConfirmLeave: () => {
      // Allow navigation to proceed
      lastLocationRef.current = location;
      onConfirmLeave?.();
    },
    onCancelLeave: () => {
      // Navigate back to the previous location
      navigate(lastLocationRef.current, { replace: true });
      onCancelLeave?.();
    },
  });

  // Track location changes
  useEffect(() => {
    if (hasUnsavedChanges && lastLocationRef.current !== location) {
      const canLeave = confirmLeave();
      if (!canLeave) {
        // Navigation was cancelled, stay on current page
        // The onCancelLeave callback already handled navigating back
      } else {
        lastLocationRef.current = location;
      }
    } else if (!hasUnsavedChanges) {
      lastLocationRef.current = location;
    }
  }, [location, hasUnsavedChanges, confirmLeave]);

  return <>{children}</>;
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