import { create } from 'zustand';
import type { UserResponse } from '@yasrah/api-client';
import { getDatabase, resetDatabaseForLogout } from '../database/client';
import { metadataRepository } from '../database/repositories/metadata-repository';
import { queueManager } from '../offline-sync/queue/queue-manager';
import { mesApi, registerUnauthorizedHandler } from '../api/client';
import { secureStorage } from '../security/secure-storage';
import { pushNotificationsService } from '../notifications/push-notifications';
import { syncManager } from '../offline-sync/engine/sync-manager';

interface AppState {
  user: UserResponse | null;
  isAuthenticated: boolean;
  isRestoring: boolean;
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  unreadNotifications: number;
  lastSyncAt: string | null;
  lastSyncError: string | null;
  restoreSession: () => Promise<void>;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshSyncStats: () => Promise<void>;
  setUnreadNotifications: (count: number) => void;
  setSyncStatus: (patch: Partial<Pick<AppState, 'isSyncing' | 'isOnline' | 'pendingCount' | 'conflictCount' | 'failedCount' | 'lastSyncAt' | 'lastSyncError'>>) => void;
}

export const useAppStore = create<AppState>((set, get) => {
  registerUnauthorizedHandler(async () => {
    set({ user: null, isAuthenticated: false });
  });

  syncManager.subscribe((snap) => {
    set({
      isSyncing: snap.isSyncing,
      isOnline: snap.isOnline,
      pendingCount: snap.pendingCount,
      conflictCount: snap.conflictCount,
      failedCount: snap.failedCount,
      lastSyncAt: snap.lastSyncAt,
      lastSyncError: snap.lastError,
    });
  });

  return {
    user: null,
    isAuthenticated: false,
    isRestoring: true,
    isOnline: true,
    isSyncing: false,
    pendingCount: 0,
    conflictCount: 0,
    failedCount: 0,
    unreadNotifications: 0,
    lastSyncAt: null,
    lastSyncError: null,

    async restoreSession() {
      set({ isRestoring: true });
      try {
        await getDatabase().catch(() => null);
        const [token, cachedUser] = await Promise.all([
          secureStorage.getAccessToken(),
          secureStorage.getUser(),
        ]);

        if (!token) {
          set({ user: null, isAuthenticated: false, isRestoring: false });
          return;
        }

        if (cachedUser) {
          set({ user: cachedUser, isAuthenticated: true });
        }

        try {
          const meRes = await mesApi.auth.me();
          await secureStorage.setUser(meRes.data);
          set({ user: meRes.data, isAuthenticated: true });
          void pushNotificationsService.registerDevice().catch(() => { });
          void syncManager.syncNow(false).catch(() => { });
        } catch {
          // Remain authenticated offline if a valid cached user profile exists
          if (!cachedUser) {
            await secureStorage.clearSession();
            set({ user: null, isAuthenticated: false });
          }
        }

        await get().refreshSyncStats().catch(() => { });
      } finally {
        set({ isRestoring: false });
      }
    },

    async login(username: string, password: string) {
      const deviceId = await secureStorage.getOrCreateDeviceId();
      const res = await mesApi.auth.login({ username, password, device_id: deviceId });
      const { access_token, refresh_token, user } = res.data;
      await secureStorage.setTokens(access_token, refresh_token);
      await secureStorage.setUser(user);
      set({ user, isAuthenticated: true });
      // Initialize local SQLite cache, push notifications, and offline sync asynchronously
      // so a failure in any non-auth subsystem never interrupts login.
      void getDatabase()
        .then(() => syncManager.syncNow(true))
        .catch(() => { });
      void pushNotificationsService.registerDevice().catch(() => { });
    },

    async logout() {
      try {
        const refreshToken = await secureStorage.getRefreshToken();
        await pushNotificationsService.unregisterCurrentDevice().catch(() => { });
        await mesApi.auth.logout(refreshToken).catch(() => { });
      } finally {
        await secureStorage.clearSession();
        await resetDatabaseForLogout().catch(() => { });
        set({
          user: null,
          isAuthenticated: false,
          pendingCount: 0,
          conflictCount: 0,
          failedCount: 0,
          unreadNotifications: 0,
          lastSyncAt: null,
        });
      }
    },

    async refreshSyncStats() {
      const [counts, lastSyncAt] = await Promise.all([
        queueManager.getCounts().catch(() => ({ pending: 0, conflicts: 0, failed: 0 })),
        metadataRepository.getLastSyncAt().catch(() => null),
      ]);
      set({
        pendingCount: counts.pending,
        conflictCount: counts.conflicts,
        failedCount: counts.failed,
        lastSyncAt,
      });
    },

    setUnreadNotifications(count: number) {
      set({ unreadNotifications: count });
    },

    setSyncStatus(patch) {
      set(patch);
    },
  };
});
