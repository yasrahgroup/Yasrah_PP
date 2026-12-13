import React, { type ReactNode } from 'react';

interface ProviderErrorBoundaryProps {
  providerName: string;
  renderProvider: (children: ReactNode) => ReactNode;
  renderFallback: (children: ReactNode) => ReactNode;
  children: ReactNode;
}

interface ProviderErrorBoundaryState {
  hasError: boolean;
}

/**
 * Isolates non-authentication React context providers (Feature, Language, Permission)
 * so a runtime failure in any of them degrades safely (fail-closed for authorization/features)
 * without re-rendering the crashed provider or preventing /login from rendering.
 */
export class ProviderErrorBoundary extends React.Component<
  ProviderErrorBoundaryProps,
  ProviderErrorBoundaryState
> {
  constructor(props: ProviderErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ProviderErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error(`[ProviderIsolation] ${this.props.providerName} degraded:`, error);
  }

  render() {
    if (this.state.hasError) {
      return this.props.renderFallback(this.props.children);
    }
    return this.props.renderProvider(this.props.children);
  }
}
