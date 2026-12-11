import { ErrorBoundary } from './shared/components/ErrorBoundary';
import { Routes } from './app/router/router';
import { ToastManager, useToast } from './shared/components/ui/Toast';
import { createContext, useContext } from 'react';

const ToastContext = createContext<ReturnType<typeof useToast> | null>(null);

export function useAppToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useAppToast must be used within ToastProvider');
  }
  return context;
}

function ToastProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <ToastManager toasts={toast.toasts} onClose={toast.removeToast} />
    </ToastContext.Provider>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-[var(--z-toast)] focus:px-4 focus:py-2 focus:bg-[var(--color-brand-primary)] focus:text-white focus:rounded-md"
      >
        Skip to main content
      </a>
      <ErrorBoundary>
        <div id="main-content">
          <Routes />
        </div>
      </ErrorBoundary>
    </ToastProvider>
  );
}