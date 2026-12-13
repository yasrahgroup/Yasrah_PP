import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { featuresApi, type EffectiveFeatureItem, type EffectiveFeatureSetResponse } from '../../shared/api/endpoints';
import { useAuth } from '../authentication/auth-context';
import { ProviderErrorBoundary } from '../../shared/components/ProviderErrorBoundary';

export type FeatureStatus = 'LOADING' | 'ENABLED' | 'DISABLED' | 'ERROR';

interface FeatureContextValue {
  features: Record<string, boolean>;
  details: EffectiveFeatureItem[];
  configVersion: number;
  isDemo: boolean;
  capabilities: Record<string, unknown>;
  isLoading: boolean;
  isError: boolean;
  status: FeatureStatus;
  isFeatureEnabled: (featureKey?: string) => boolean;
  getFeatureStatus: (featureKey?: string) => FeatureStatus;
  refreshFeatures: () => Promise<void>;
}

const FeatureContext = createContext<FeatureContextValue | null>(null);

export function FeatureProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery<EffectiveFeatureSetResponse>({
    queryKey: ['effective-features', user?.id ?? 'anon'],
    queryFn: () => featuresApi.getEffective(),
    enabled: Boolean(token),
    staleTime: 60_000,
    retry: 1,
  });

  const refreshFeatures = useCallback(async () => {
    await queryClient.invalidateQueries({ queryKey: ['effective-features'] });
  }, [queryClient]);

  useEffect(() => {
    const onVersionChanged = () => {
      void refreshFeatures();
    };
    window.addEventListener('feature-config-version-changed', onVersionChanged);
    return () => window.removeEventListener('feature-config-version-changed', onVersionChanged);
  }, [refreshFeatures]);

  const features = useMemo(() => data?.features ?? {}, [data?.features]);
  
  const getFeatureStatus = useCallback(
    (featureKey?: string): FeatureStatus => {
      if (!featureKey) return 'ENABLED';
      if (isLoading) return 'LOADING';
      if (isError) return 'ERROR';
      
      // Fail-closed: if data exists but key is missing, treat as disabled
      return features[featureKey] === true ? 'ENABLED' : 'DISABLED';
    },
    [features, isLoading, isError]
  );

  const isFeatureEnabled = useCallback(
    (featureKey?: string) => {
      return getFeatureStatus(featureKey) === 'ENABLED';
    },
    [getFeatureStatus]
  );

  return (
    <FeatureContext.Provider
      value={{
        features,
        details: data?.details ?? [],
        configVersion: data?.config_version ?? 1,
        isDemo: data?.is_demo ?? false,
        capabilities: data?.company_capabilities ?? {},
        isLoading,
        isError,
        status: isError ? 'ERROR' : isLoading ? 'LOADING' : 'ENABLED',
        isFeatureEnabled,
        getFeatureStatus,
        refreshFeatures,
      }}
    >
      {children}
    </FeatureContext.Provider>
  );
}

const DEGRADED_FEATURE_CONTEXT: FeatureContextValue = {
  features: {},
  details: [],
  configVersion: 1,
  isDemo: false,
  capabilities: {},
  isLoading: false,
  isError: true,
  status: 'ERROR',
  isFeatureEnabled: (featureKey?: string) => !featureKey,
  getFeatureStatus: (featureKey?: string) => (!featureKey ? 'ENABLED' : 'ERROR'),
  refreshFeatures: async () => {},
};

export function IsolatedFeatureProvider({ children }: { children: React.ReactNode }) {
  return (
    <ProviderErrorBoundary
      providerName="FeatureProvider"
      renderProvider={(inner) => <FeatureProvider>{inner}</FeatureProvider>}
      renderFallback={(fallbackChildren) => (
        <FeatureContext.Provider value={DEGRADED_FEATURE_CONTEXT}>
          {fallbackChildren}
        </FeatureContext.Provider>
      )}
    >
      {children}
    </ProviderErrorBoundary>
  );
}

export function useFeatures() {
  const context = useContext(FeatureContext);
  if (!context) {
    throw new Error('useFeatures must be used within a FeatureProvider');
  }
  return context;
}
