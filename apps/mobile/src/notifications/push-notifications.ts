import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { mesApi } from '../api/client';
import { secureStorage } from '../security/secure-storage';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

export function mapNotificationToRoute(data?: Record<string, unknown> | null): string {
  const deepLink = typeof data?.deep_link === 'string' ? data.deep_link : '';
  const entityType = typeof data?.entity_type === 'string' ? data.entity_type : '';
  const entityId = typeof data?.entity_id === 'string' ? data.entity_id : '';

  if (deepLink.includes('workflows') || entityType === 'job_card') {
    if (entityId) return `/workflows/${entityId}`;
    const match = deepLink.match(/workflows\/([^/?]+)/);
    if (match?.[1]) return `/workflows/${match[1]}`;
    return '/(tabs)/workflows';
  }
  if (deepLink.includes('rework') || entityType === 'rework_item' || entityType === 'qc_inspection') {
    return '/qc';
  }
  if (deepLink.includes('packing') || entityType === 'packing_batch') {
    return '/packing';
  }
  if (deepLink.includes('inventory') || entityType === 'raw_material') {
    return '/inventory';
  }
  if (deepLink.includes('downtime')) {
    return '/operations/downtime';
  }
  if (deepLink.includes('handover')) {
    return '/operations/handovers';
  }
  if (deepLink.includes('records') || deepLink.includes('orders') || entityType === 'production_order') {
    if (entityId) return `/orders/${entityId}`;
    const match = deepLink.match(/(?:orders|records)\/([^/?]+)/);
    if (match?.[1]) return `/orders/${match[1]}`;
    return '/(tabs)/records';
  }
  return '/(tabs)/notifications';
}

export const pushNotificationsService = {
  async registerDevice(): Promise<string | null> {
    if (Platform.OS === 'web') return null;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('mes-alerts', {
        name: 'Production & Workflow Alerts',
        importance: Notifications.AndroidImportance.HIGH,
      });
    }

    const existing = (await Notifications.getPermissionsAsync()) as unknown as {
      granted?: boolean;
      status?: string;
    };
    let granted = Boolean(existing.granted || existing.status === 'granted');
    if (!granted) {
      const requested = (await Notifications.requestPermissionsAsync()) as unknown as {
        granted?: boolean;
        status?: string;
      };
      granted = Boolean(requested.granted || requested.status === 'granted');
    }

    const deviceId = await secureStorage.getOrCreateDeviceId();
    const platform = Platform.OS === 'ios' ? 'ios' : 'android';

    if (!granted) {
      await mesApi.devices.register({ device_id: deviceId, platform }).catch(() => {});
      return null;
    }

    let pushToken: string | undefined;
    try {
      const projectId = Constants.expoConfig?.extra?.eas?.projectId;
      const expoToken = projectId
        ? await Notifications.getExpoPushTokenAsync({ projectId })
        : await Notifications.getExpoPushTokenAsync();
      pushToken = expoToken.data;
    } catch {
      // Simulators/emulators without Play Services or APNs still register device metadata cleanly
      pushToken = undefined;
    }

    await mesApi.devices.register({
      device_id: deviceId,
      platform,
      push_token: pushToken,
    });
    return pushToken ?? null;
  },

  async unregisterCurrentDevice(): Promise<void> {
    try {
      const deviceId = await secureStorage.getOrCreateDeviceId();
      await mesApi.devices.unregister(deviceId);
    } catch {
      // Ignore network failure during logout cleanup
    }
  },
};
