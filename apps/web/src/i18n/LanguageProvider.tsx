import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { I18nextProvider } from 'react-i18next';
import i18n, { setLanguage } from './loader';
import { languageApi } from '../shared/api/endpoints';
import { useAuth } from '../platform/authentication/auth-context';
import { useFeatures } from '../platform/features/FeatureContext';
import { ProviderErrorBoundary } from '../shared/components/ProviderErrorBoundary';

export type SupportedLanguage = 'en' | 'ar';

interface LanguageContextValue {
  language: SupportedLanguage;
  direction: 'ltr' | 'rtl';
  isLoading: boolean;
  setTenantLanguage: (language: SupportedLanguage) => Promise<void>;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const { token } = useAuth();
  const { isFeatureEnabled, isLoading: featuresLoading } = useFeatures();
  const [language, setCurrentLanguage] = useState<SupportedLanguage>('en');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!token) {
      setIsLoading(false);
      return;
    }
    if (featuresLoading) return;

    void (async () => {
      try {
        if (!isFeatureEnabled('LANGUAGE_ENABLED')) {
          await setLanguage('en');
          if (active) setCurrentLanguage('en');
          return;
        }
        const response = await languageApi.get();
        await setLanguage(response.language);
        if (active) setCurrentLanguage(response.language);
      } catch {
        await setLanguage('en');
        if (active) setCurrentLanguage('en');
      } finally {
        if (active) setIsLoading(false);
      }
    })();

    return () => { active = false; };
  }, [token, featuresLoading, isFeatureEnabled]);

  const setTenantLanguage = useCallback(async (selected: SupportedLanguage) => {
    if (!isFeatureEnabled('LANGUAGE_ENABLED')) {
      await setLanguage('en');
      setCurrentLanguage('en');
      return;
    }
    const response = await languageApi.set(selected);
    await setLanguage(response.language);
    setCurrentLanguage(response.language);
  }, [isFeatureEnabled]);

  const direction = language === 'ar' ? 'rtl' : 'ltr';

  return (
    <I18nextProvider i18n={i18n}>
      <LanguageContext.Provider value={{ language, direction, isLoading, setTenantLanguage }}>
        {children}
      </LanguageContext.Provider>
    </I18nextProvider>
  );
}

const FALLBACK_LANGUAGE_CONTEXT: LanguageContextValue = {
  language: 'en',
  direction: 'ltr',
  isLoading: false,
  setTenantLanguage: async () => {},
};

export function IsolatedLanguageProvider({ children }: { children: React.ReactNode }) {
  return (
    <ProviderErrorBoundary
      providerName="LanguageProvider"
      renderProvider={(inner) => <LanguageProvider>{inner}</LanguageProvider>}
      renderFallback={(fallbackChildren) => (
        <LanguageContext.Provider value={FALLBACK_LANGUAGE_CONTEXT}>
          {fallbackChildren}
        </LanguageContext.Provider>
      )}
    >
      {children}
    </ProviderErrorBoundary>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used within a LanguageProvider');
  return context;
}
