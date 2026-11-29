import React, { createContext, useCallback, useContext, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { featuresApi, type EffectiveFeatureItem, type EffectiveFeatureSetResponse } from '../../shared/api/endpoints';
import { useAuth } from '../authentication/auth-context';

interface FeatureContextValue {
  features: Record<string, boolean>;
  details: EffectiveFeatureItem[];
  configVersion: number;
  isDemo: boolean;
  capabilities: Record<string, unknown>;
  isLoading: boolean;
  isFeatureEnabled: (featureKey?: string) => boolean;
  refreshFeatures: () => Promise<void>;
}

const FeatureContext = createContext<FeatureContextValue>({
  features: {},
  details: [],
  configVersion: 1,
  isDemo: false,
  capabilities: {},
  isLoading: false,
  isFeatureEnabled: () => true,
  refreshFeatures: async () => undefined,
});

export function FeatureProvider({ children }: { children: React.ReactNode }) {
  const { token, user } = useAuth();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<EffectiveFeatureSetResponse>({
    queryKey: ['effective-features', user?.id ?? 'anon'],
    queryFn: () => featuresApi.getEffective(),
    enabled: Boolean(token),
    staleTime: 60_000,
    retry: false,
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

  const features = data?.features ?? {};
  const isFeatureEnabled = useCallback(
    (featureKey?: string) => {
      if (!featureKey) return true;
      if (Object.keys(features).length === 0) return true;
      return features[featureKey] !== false;
    },
    [features]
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
        isFeatureEnabled,
        refreshFeatures,
      }}
    >
      {children}
    </FeatureContext.Provider>
  );
}

export function useFeatures() {
  return useContext(FeatureContext);
}
