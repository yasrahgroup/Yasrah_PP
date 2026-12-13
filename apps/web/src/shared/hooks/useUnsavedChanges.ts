import { useEffect, useRef, useCallback, useState } from 'react';

interface UseUnsavedChangesOptions {
  /** Whether there are unsaved changes in the form */
  hasUnsavedChanges: boolean;
  /** Custom message to show in the confirmation dialog */
  message?: string;
  /** Callback when user confirms leaving (can save) */
  onConfirmLeave?: () => void | Promise<void>;
  /** Callback when user cancels leaving */
  onCancelLeave?: () => void;
}

/**
 * Hook to detect unsaved changes and prompt user before navigating away.
 * Handles browser refresh/close (beforeunload) and in-app navigation (popstate)
 * using non-blocking React confirmation state instead of window.confirm.
 */
export function useUnsavedChanges({
  hasUnsavedChanges,
  message = 'You have unsaved changes. Are you sure you want to leave?',
  onConfirmLeave,
  onCancelLeave,
}: UseUnsavedChangesOptions) {
  const isUnloadingRef = useRef(false);
  const pendingActionRef = useRef<(() => void) | null>(null);
  const [isPromptOpen, setIsPromptOpen] = useState(false);

  // Handle beforeunload event (browser refresh/close/tab close)
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = message;
      isUnloadingRef.current = true;
      return message;
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      isUnloadingRef.current = false;
    };
  }, [hasUnsavedChanges, message]);

  // Handle navigation within the app (browser back/forward via popstate)
  useEffect(() => {
    if (!hasUnsavedChanges) return;

    const handlePopState = () => {
      if (isUnloadingRef.current) return;
      // Hold navigation on the current URL until the user confirms in the React modal
      window.history.pushState(null, '', window.location.href);
      pendingActionRef.current = () => {
        window.history.back();
      };
      setIsPromptOpen(true);
    };

    window.addEventListener('popstate', handlePopState);
    window.history.pushState(null, '', window.location.href);

    return () => {
      window.removeEventListener('popstate', handlePopState);
    };
  }, [hasUnsavedChanges]);

  // Request leave programmatically; returns true immediately if clean, or opens confirmation modal if dirty
  const confirmLeave = useCallback(
    (onProceed?: () => void): boolean => {
      if (!hasUnsavedChanges) {
        onProceed?.();
        return true;
      }
      pendingActionRef.current = onProceed ?? null;
      setIsPromptOpen(true);
      return false;
    },
    [hasUnsavedChanges]
  );

  const proceedLeave = useCallback(() => {
    setIsPromptOpen(false);
    const pending = pendingActionRef.current;
    pendingActionRef.current = null;
    void onConfirmLeave?.();
    pending?.();
  }, [onConfirmLeave]);

  const cancelLeave = useCallback(() => {
    setIsPromptOpen(false);
    pendingActionRef.current = null;
    onCancelLeave?.();
  }, [onCancelLeave]);

  return {
    confirmLeave,
    isPromptOpen,
    promptMessage: message,
    proceedLeave,
    cancelLeave,
  };
}

/**
 * Hook to persist form data to localStorage and restore on mount
 */
export function useFormPersistence<T extends Record<string, unknown>>(
  formKey: string,
  initialValues: T,
  getValues: () => T,
  setValues: (values: Partial<T>) => void,
  options: {
    /** Whether to auto-save on changes */
    autoSave?: boolean;
    /** Debounce time in ms */
    debounceMs?: number;
    /** Fields to exclude from persistence */
    excludeFields?: (keyof T)[];
    /** Enable dirty tracking */
    trackDirty?: boolean;
  } = {}
) {
  const { autoSave = true, debounceMs = 1000, excludeFields = [], trackDirty = true } = options;
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const isRestoringRef = useRef(false);
  void initialValues;
  void trackDirty;

  // Save to localStorage
  const saveToStorage = useCallback((values: T) => {
    try {
      const filteredValues = { ...values };
      excludeFields.forEach(field => delete filteredValues[field]);
      localStorage.setItem(`form_${formKey}`, JSON.stringify(filteredValues));
    } catch (error) {
      console.warn('Failed to save form data:', error);
    }
  }, [formKey, excludeFields]);

  // Load from localStorage
  const loadFromStorage = useCallback((): Partial<T> | null => {
    try {
      const stored = localStorage.getItem(`form_${formKey}`);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (error) {
      console.warn('Failed to load form data:', error);
    }
    return null;
  }, [formKey]);

  // Clear storage
  const clearStorage = useCallback(() => {
    localStorage.removeItem(`form_${formKey}`);
  }, [formKey]);

  // Check if form has unsaved changes (dirty tracking)
  const isDirty = useCallback((): boolean => {
    const stored = loadFromStorage();
    if (!stored) return false;

    const current = getValues();
    return Object.keys(stored).some(key => {
      const storedValue = stored[key as keyof T];
      const currentValue = current[key as keyof T];
      return storedValue !== currentValue;
    });
  }, [getValues, loadFromStorage]);

  // Restore values on mount
  useEffect(() => {
    const stored = loadFromStorage();
    if (stored && Object.keys(stored).length > 0) {
      isRestoringRef.current = true;
      setValues(stored);
      isRestoringRef.current = false;
    }
  }, [loadFromStorage, setValues]);

  // Auto-save on changes
  useEffect(() => {
    if (!autoSave || isRestoringRef.current || !trackDirty) return;

    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    debounceTimerRef.current = setTimeout(() => {
      const values = getValues();
      saveToStorage(values);
    }, debounceMs);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [autoSave, debounceMs, getValues, saveToStorage, trackDirty]);

  return {
    saveToStorage,
    loadFromStorage,
    clearStorage,
    isDirty,
  };
}