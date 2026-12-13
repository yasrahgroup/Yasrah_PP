import React from 'react';
import { AlertTriangle, RotateCcw, LayoutDashboard } from 'lucide-react';

interface ModuleErrorBoundaryProps {
  children: React.ReactNode;
  moduleName?: string;
  /** Changing this key (e.g. current pathname) automatically clears the boundary so unaffected modules render normally. */
  resetKey?: string;
  onNavigateHome?: () => void;
}

interface ModuleErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Route/module-scoped React error boundary that isolates business module failures
 * without crashing the authenticated AppShell, Sidebar, Topbar, login route, or unaffected modules.
 */
export class ModuleErrorBoundary extends React.Component<
  ModuleErrorBoundaryProps,
  ModuleErrorBoundaryState
> {
  constructor(props: ModuleErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ModuleErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred in this module.',
    };
  }

  componentDidUpdate(prevProps: ModuleErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, message: '' });
    }
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      const label = this.props.moduleName || 'Business Module';
      return (
        <div
          role="alert"
          data-testid="module-error-boundary"
          className="bg-white border border-red-200 rounded-xl p-8 max-w-lg mx-auto mt-10 text-center space-y-4 shadow-sm"
        >
          <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-slate-900">{label} Temporarily Unavailable</h2>
            <p className="text-sm text-slate-600">{this.state.message}</p>
            <p className="text-xs text-slate-500 pt-1">
              Your session remains active and other modules remain unaffected.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={this.handleRetry}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700"
            >
              <RotateCcw className="w-4 h-4" />
              Retry Module
            </button>
            {this.props.onNavigateHome && (
              <button
                type="button"
                onClick={() => {
                  this.handleRetry();
                  this.props.onNavigateHome?.();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
              >
                <LayoutDashboard className="w-4 h-4" />
                Return to Dashboard
              </button>
            )}
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
