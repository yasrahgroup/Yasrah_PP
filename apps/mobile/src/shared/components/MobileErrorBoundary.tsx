import React, { type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Colors } from '../tokens';

interface MobileErrorBoundaryProps {
  moduleName?: string;
  onReset?: () => void;
  fallback?: ReactNode;
  children: ReactNode;
}

interface MobileErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/**
 * Isolates runtime render errors in mobile modules/providers so crashes
 * never lock users out of login or unrelated modules.
 */
export class MobileErrorBoundary extends React.Component<
  MobileErrorBoundaryProps,
  MobileErrorBoundaryState
> {
  constructor(props: MobileErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): MobileErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error): void {
    console.error(`[MobileIsolation] ${this.props.moduleName ?? 'Module'} error:`, error);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, message: '' });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      return (
        <View style={styles.container} testID="mobile-error-boundary">
          <View style={styles.card}>
            <Text style={styles.title}>
              {this.props.moduleName ? `${this.props.moduleName} Unavailable` : 'Something went wrong'}
            </Text>
            <Text style={styles.message}>{this.state.message}</Text>
            <Pressable style={styles.button} onPress={this.handleRetry}>
              <Text style={styles.buttonText}>Try Again</Text>
            </Pressable>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.bgPrimary,
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: Colors.navyBg,
  },
  message: {
    fontSize: 14,
    color: '#475569',
  },
  button: {
    marginTop: 8,
    backgroundColor: Colors.navyBg,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
});
