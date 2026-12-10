import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack, useRouter, useSegments, type Href } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { mapNotificationToRoute } from '../src/notifications/push-notifications';
import { syncManager } from '../src/offline-sync/engine/sync-manager';
import { useAppStore } from '../src/shared/useAppStore';
import { Colors } from '../src/shared/tokens';
import { MobilePermissionProvider } from '../src/platform/authorization/PermissionContext';
import { resolveMobileLanguage } from '../src/shared/language';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15000,
    },
  },
});

export default function RootLayout() {
  const router = useRouter();
  const segments = useSegments();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const isRestoring = useAppStore((s) => s.isRestoring);
  const restoreSession = useAppStore((s) => s.restoreSession);

  useEffect(() => {
    void restoreSession();
    const stopAutoSync = syncManager.startAutoSync();
    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, unknown> | undefined;
      router.push(mapNotificationToRoute(data) as Href);
    });
    return () => {
      stopAutoSync();
      notifSub.remove();
    };
  }, [restoreSession, router]);

  useEffect(() => {
    if (isRestoring) return;
    const inLogin = segments[0] === 'login';
    if (!isAuthenticated && !inLogin) {
      router.replace('/login');
    } else if (isAuthenticated && inLogin) {
      router.replace('/(tabs)/dashboard');
    }
  }, [isAuthenticated, isRestoring, router, segments]);

  useEffect(() => {
    if (isAuthenticated) {
      void resolveMobileLanguage();
    }
  }, [isAuthenticated]);

  if (isRestoring) {
    return (
      <SafeAreaProvider>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.navyBg }}>
          <ActivityIndicator size="large" color={Colors.navyAccent} />
        </View>
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <MobilePermissionProvider>
          <StatusBar style="light" />
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: Colors.navyBg },
              headerTintColor: Colors.navyTextPrimary,
              headerTitleStyle: { fontWeight: '700' },
              headerBackTitle: 'Back',
              contentStyle: { backgroundColor: Colors.bgPrimary },
            }}
          >
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="orders/[id]" options={{ title: 'Production Order' }} />
            <Stack.Screen name="orders/form" options={{ title: 'Order Form' }} />
            <Stack.Screen name="workflows/[id]" options={{ title: 'Job Card Workflow' }} />
            <Stack.Screen name="scan" options={{ title: 'QR Scanner & Station' }} />
            <Stack.Screen name="qc" options={{ title: 'Quality Control & Rework' }} />
            <Stack.Screen name="packing" options={{ title: 'Packing & Stillages' }} />
            <Stack.Screen name="inventory" options={{ title: 'Raw Materials & Stock' }} />
            <Stack.Screen name="operations/handovers" options={{ title: 'Shift Handovers' }} />
            <Stack.Screen name="operations/downtime" options={{ title: 'Work Center Downtime' }} />
            <Stack.Screen name="reports" options={{ title: 'Reports & Scan Audit' }} />
            <Stack.Screen name="profile" options={{ title: 'Profile & Sync Diagnostics' }} />
            <Stack.Screen name="survey" options={{ title: 'Site Survey & Openings' }} />
          </Stack>
        </MobilePermissionProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
