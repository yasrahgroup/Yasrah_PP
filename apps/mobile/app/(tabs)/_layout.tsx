import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { ConflictResolutionModal } from '../../src/shared/components/ConflictResolutionModal';
import { EnterpriseDrawer } from '../../src/shared/components/EnterpriseDrawer';
import { SyncStatusBanner } from '../../src/shared/components/SyncStatusBanner';
import { canAccessRecords } from '../../src/platform/authorization/role-access';
import { useAppStore } from '../../src/shared/useAppStore';
import { Colors } from '../../src/shared/tokens';

export default function TabsLayout() {
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const unreadNotifications = useAppStore((s) => s.unreadNotifications);
  const showRecords = canAccessRecords(user?.role);
  const [conflictsOpen, setConflictsOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.bgPrimary }}>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: Colors.brandPrimary,
          tabBarInactiveTintColor: Colors.textMuted,
          tabBarStyle: {
            backgroundColor: Colors.bgSurface,
            borderTopColor: Colors.borderDefault,
            height: 60,
            paddingBottom: 6,
            paddingTop: 4,
          },
          headerStyle: { backgroundColor: Colors.navyBg },
          headerTintColor: Colors.navyTextPrimary,
          headerTitleStyle: { fontWeight: '700', color: Colors.navyTextPrimary },
          headerLeft: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open navigation menu"
              onPress={() => setDrawerOpen(true)}
              style={{ marginLeft: 14, padding: 6 }}
              hitSlop={8}
            >
              <Ionicons name="menu-outline" size={24} color={Colors.navyTextPrimary} />
            </Pressable>
          ),
        }}
      >
        <Tabs.Screen
          name="dashboard"
          options={{
            title: 'Dashboard',
            tabBarIcon: ({ color, size }) => <Ionicons name="speedometer-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="records"
          options={{
            title: 'Orders',
            href: showRecords ? '/(tabs)/records' : null,
            tabBarIcon: ({ color, size }) => <Ionicons name="document-text-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="workflows"
          options={{
            title: 'Workflows',
            tabBarIcon: ({ color, size }) => <Ionicons name="git-branch-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="notifications"
          options={{
            title: 'Alerts',
            tabBarBadge: unreadNotifications > 0 ? unreadNotifications : undefined,
            tabBarIcon: ({ color, size }) => <Ionicons name="notifications-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="more"
          options={{
            title: 'Modules',
            tabBarIcon: ({ color, size }) => <Ionicons name="grid-outline" size={size} color={color} />,
          }}
        />
        <Tabs.Screen
          name="profile"
          options={{
            href: null,
            title: 'Profile',
          }}
        />
      </Tabs>

      <SyncStatusBanner onOpenConflicts={() => setConflictsOpen(true)} />

      <EnterpriseDrawer visible={drawerOpen} onClose={() => setDrawerOpen(false)} />

      <ConflictResolutionModal
        visible={conflictsOpen}
        onClose={() => setConflictsOpen(false)}
        onResolved={() => {
          void queryClient.invalidateQueries();
        }}
      />
    </View>
  );
}
