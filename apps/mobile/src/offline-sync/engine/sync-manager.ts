import * as Network from 'expo-network';
import { AppState, type NativeEventSubscription } from 'react-native';
import { metadataRepository } from '../../database/repositories/metadata-repository';
import { queueManager } from '../queue/queue-manager';
import { secureStorage } from '../../security/secure-storage';
import { pullService } from './pull-service';
import { pushService } from './push-service';

export type SyncListener = (snapshot: {
  isSyncing: boolean;
  isOnline: boolean;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastSyncAt: string | null;
  lastError: string | null;
}) => void;

let runningPromise: Promise<void> | null = null;
const listeners = new Set<SyncListener>();

export const syncManager = {
  subscribe(listener: SyncListener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  async emitStatus(isSyncing: boolean, lastError: string | null = null): Promise<void> {
    const [net, counts, lastSyncAt] = await Promise.all([
      Network.getNetworkStateAsync().catch(() => ({ isConnected: true, isInternetReachable: true })),
      queueManager.getCounts().catch(() => ({ pending: 0, conflicts: 0, failed: 0 })),
      metadataRepository.getLastSyncAt().catch(() => null),
    ]);
    const isOnline = Boolean(net.isConnected && net.isInternetReachable !== false);
    for (const listener of listeners) {
      listener({
        isSyncing,
        isOnline,
        pendingCount: counts.pending,
        conflictCount: counts.conflicts,
        failedCount: counts.failed,
        lastSyncAt,
        lastError,
      });
    }
  },

  async syncNow(forceSnapshot = false): Promise<void> {
    if (runningPromise) {
      return runningPromise;
    }

    runningPromise = (async () => {
      const token = await secureStorage.getAccessToken();
      if (!token) {
        await this.emitStatus(false, null);
        return;
      }

      const net = await Network.getNetworkStateAsync().catch(() => ({ isConnected: false, isInternetReachable: false }));
      const isOnline = Boolean(net.isConnected && net.isInternetReachable !== false);
      if (!isOnline) {
        await this.emitStatus(false, null);
        return;
      }

      await this.emitStatus(true, null);
      try {
        const deviceId = await secureStorage.getOrCreateDeviceId();
        await pushService.pushPending(deviceId);
        if (forceSnapshot) {
          await pullService.hydrateSnapshot();
        }
        await pullService.pullIncremental();
        const now = new Date().toISOString();
        await metadataRepository.setLastSyncAt(now);
        await this.emitStatus(false, null);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sync failed';
        await metadataRepository.setLastSyncError(msg).catch(() => {});
        await this.emitStatus(false, msg);
      }
    })().finally(() => {
      runningPromise = null;
    });

    return runningPromise;
  },

  startAutoSync(): () => void {
    const netSub = Network.addNetworkStateListener((state) => {
      const online = Boolean(state.isConnected && state.isInternetReachable !== false);
      if (online) {
        void this.syncNow(false);
      } else {
        void this.emitStatus(false, null);
      }
    });

    const appSub: NativeEventSubscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void this.syncNow(false);
      }
    });

    return () => {
      netSub.remove();
      appSub.remove();
    };
  },
};
