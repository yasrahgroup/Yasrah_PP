import React, { createContext, useCallback, useContext, useEffect, useMemo } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { featuresApi, type EffectiveFeatureItem, type EffectiveFeatureSetResponse } from '../../shared/api/endpoints';
import { useAuth } from '../authentication/auth-context';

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

export function useFeatures() {
  const context = useContext(FeatureContext);
  if (!context) {
    throw new Error('useFeatures must be used within a FeatureProvider');
  }
  return context;
}
