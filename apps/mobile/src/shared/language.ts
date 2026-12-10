import { I18nManager } from 'react-native';
import * as Localization from 'expo-localization';
import { httpClient } from '../api/client';
import { secureStorage } from '../security/secure-storage';

export type SupportedLanguage = 'en' | 'ar';

export const mobileTranslations: Record<SupportedLanguage, Record<string, string>> = {
  en: {
    'welcome.title': 'Welcome to Glass ERP',
    'button.save': 'Save',
    'button.cancel': 'Cancel',
  },
  ar: {
    'welcome.title': 'مرحباً بكم في نظام إدارة الزجاج',
    'button.save': 'حفظ',
    'button.cancel': 'إلغاء',
  },
};

export function getDeviceLanguage(): SupportedLanguage {
  const loc = Localization as unknown as {
    getLocales?: () => Array<{ languageCode?: string | null }>;
    locales?: Array<{ languageCode?: string | null }>;
    locale?: string;
  };
  const code =
    loc.getLocales?.()[0]?.languageCode ??
    loc.locales?.[0]?.languageCode ??
    loc.locale?.split('-')[0];
  return code?.toLowerCase() === 'ar' ? 'ar' : 'en';
}

export function applyMobileLanguage(language: SupportedLanguage): void {
  const rtl = language === 'ar';
  I18nManager.allowRTL(rtl);
  I18nManager.forceRTL(rtl);
}

export async function resolveMobileLanguage(): Promise<SupportedLanguage> {
  const cached = await secureStorage.getItem('yasrah.language');
  const deviceLanguage = getDeviceLanguage();
  let effective: SupportedLanguage = cached === 'ar' || cached === 'en' ? cached : deviceLanguage;
  try {
    const response = await httpClient.get<{ language: SupportedLanguage }>('/api/v1/tenants/language');
    effective = response.data.language;
  } catch {
    effective = cached === 'ar' || cached === 'en' ? cached : deviceLanguage;
  }
  await secureStorage.setItem('yasrah.language', effective);
  applyMobileLanguage(effective);
  return effective;
}

export async function setMobileLanguage(language: SupportedLanguage): Promise<SupportedLanguage> {
  const response = await httpClient.put<{ language: SupportedLanguage }>('/api/v1/tenants/language', { language });
  await secureStorage.setItem('yasrah.language', response.data.language);
  applyMobileLanguage(response.data.language);
  return response.data.language;
}
