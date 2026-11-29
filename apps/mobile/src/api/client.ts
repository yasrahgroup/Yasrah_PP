import Constants from 'expo-constants';
import { createApiClient, createMesApi } from '@yasrah/api-client';
import { secureStorage } from '../security/secure-storage';

let unauthorizedHandler: (() => Promise<void> | void) | null = null;

export function registerUnauthorizedHandler(handler: () => Promise<void> | void): void {
  unauthorizedHandler = handler;
}

export function resolveApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim().replace(/\/+$/, '');
  }
  const extraUrl = Constants.expoConfig?.extra?.apiUrl;
  if (typeof extraUrl === 'string' && extraUrl.trim().length > 0) {
    return extraUrl.trim().replace(/\/+$/, '');
  }
  return 'http://10.0.2.2:8000';
}

export const httpClient = createApiClient({
  baseURL: resolveApiBaseUrl(),
  timeoutMs: 25000,
  getAccessToken: () => secureStorage.getAccessToken(),
  getRefreshToken: () => secureStorage.getRefreshToken(),
  onTokensRefreshed: async (tokens) => {
    await secureStorage.setTokens(tokens.access_token, tokens.refresh_token);
    if (tokens.user) {
      await secureStorage.setUser(tokens.user);
    }
  },
  onUnauthorized: async () => {
    await secureStorage.clearSession();
    if (unauthorizedHandler) {
      await unauthorizedHandler();
    }
  },
});

export const mesApi = createMesApi(httpClient);
