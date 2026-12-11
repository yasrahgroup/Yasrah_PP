import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import type { UserResponse } from '@yasrah/api-client';

const KEYS = {
  ACCESS_TOKEN: 'yasrah_access_token',
  REFRESH_TOKEN: 'yasrah_refresh_token',
  USER_PROFILE: 'yasrah_user_profile',
  DEVICE_ID: 'yasrah_device_id',
  LANGUAGE: 'yasrah.language',
} as const;

export const secureStorage = {
  async getAccessToken(): Promise<string | null> {
    return SecureStore.getItemAsync(KEYS.ACCESS_TOKEN);
  },

  async getRefreshToken(): Promise<string | null> {
    return SecureStore.getItemAsync(KEYS.REFRESH_TOKEN);
  },

  async setTokens(accessToken: string, refreshToken?: string | null): Promise<void> {
    await SecureStore.setItemAsync(KEYS.ACCESS_TOKEN, accessToken);
    if (refreshToken) {
      await SecureStore.setItemAsync(KEYS.REFRESH_TOKEN, refreshToken);
    }
  },

  async getUser(): Promise<UserResponse | null> {
    const raw = await SecureStore.getItemAsync(KEYS.USER_PROFILE);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserResponse;
    } catch {
      return null;
    }
  },

  async setUser(user: UserResponse): Promise<void> {
    await SecureStore.setItemAsync(KEYS.USER_PROFILE, JSON.stringify(user));
  },

  async getItem(key: string): Promise<string | null> {
    return SecureStore.getItemAsync(key);
  },

  async setItem(key: string, value: string): Promise<void> {
    await SecureStore.setItemAsync(key, value);
  },

  async getOrCreateDeviceId(): Promise<string> {
    const existing = await SecureStore.getItemAsync(KEYS.DEVICE_ID);
    if (existing) return existing;
    const generated = `mob-${Crypto.randomUUID()}`;
    await SecureStore.setItemAsync(KEYS.DEVICE_ID, generated);
    return generated;
  },

  async clearSession(): Promise<void> {
    await Promise.all([
      SecureStore.deleteItemAsync(KEYS.ACCESS_TOKEN),
      SecureStore.deleteItemAsync(KEYS.REFRESH_TOKEN),
      SecureStore.deleteItemAsync(KEYS.USER_PROFILE),
    ]);
  },
};
