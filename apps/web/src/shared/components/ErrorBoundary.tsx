import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Top-level React error boundary so unexpected render errors show a recovery screen
 * instead of a blank page.
 */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected rendering error occurred.',
    };
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
  };

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
    window.location.assign('/');
  };

  private handleGoToLogin = () => {
    this.setState({ hasError: false, message: '' });
    window.location.assign('/login');
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-bg-primary p-6">
          <div className="card max-w-md w-full text-center space-y-4">
            <AlertTriangle className="w-10 h-10 text-red-500 mx-auto" />
            <h1 className="text-lg font-bold text-gray-900">Something went wrong</h1>
            <p className="text-sm text-gray-600">{this.state.message}</p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" onClick={this.handleRetry} className="btn-primary">
                <RotateCcw className="w-4 h-4" />
                Try Again
              </button>
              <button type="button" onClick={this.handleReset} className="btn-secondary">
                Return to Dashboard
              </button>
              <button type="button" onClick={this.handleGoToLogin} className="btn-secondary">
                Sign In
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
