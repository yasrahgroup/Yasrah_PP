import React, { useMemo, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import type { NotificationResponse } from '@yasrah/api-client';
import { cacheRepository } from '../../../database/repositories/cache-repository';
import { mesApi } from '../../../api/client';
import { mapNotificationToRoute } from '../../../notifications/push-notifications';
import { useAppStore } from '../../../shared/useAppStore';
import { StatusPill } from '../../../shared/components/StatusPill';
import { EmptyState, FilterChips } from '../../../shared/components/ui';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../../shared/tokens';

const FILTERS = [
  { value: 'ALL', label: 'All Alerts' },
  { value: 'UNREAD', label: 'Unread' },
];

export function NotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const setUnreadNotifications = useAppStore((s) => s.setUnreadNotifications);
  const [filter, setFilter] = useState('ALL');

  const { data = [], isFetching, refetch } = useQuery<NotificationResponse[]>({
    queryKey: ['notifications'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.notifications.list(1, 50);
          setUnreadNotifications(res.data.unread_count);
          await cacheRepository.bulkUpsert(
            res.data.items.map((n) => ({
              entityType: 'notification',
              entityId: n.id,
              record: n as unknown as Record<string, unknown>,
              version: 1,
              updatedAt: n.created_at,
            }))
          );
          return res.data.items;
        } catch {
          // Fall back to SQLite cache
        }
      }
      return cacheRepository.listByType<NotificationResponse>('notification');
    },
  });

  const filtered = useMemo(
    () => (filter === 'UNREAD' ? data.filter((n) => !n.is_read) : data),
    [data, filter]
  );

  const markReadMutation = useMutation({
    mutationFn: async (item: NotificationResponse) => {
      if (!item.is_read && isOnline) {
        await mesApi.notifications.markRead(item.id);
      }
      await cacheRepository.upsert({
        entityType: 'notification',
        entityId: item.id,
        record: { ...item, is_read: true } as unknown as Record<string, unknown>,
        version: 1,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const handleOpenNotification = (item: NotificationResponse) => {
    void markReadMutation.mutate(item);
    const route = mapNotificationToRoute({
      deep_link: item.deep_link,
      entity_type: item.entity_type,
      entity_id: item.entity_id,
    });
    router.push(route as Href);
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        <FilterChips options={FILTERS} selected={filter} onSelect={setFilter} />
      </View>
      <FlatList
        contentContainerStyle={styles.content}
        data={filtered}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => void refetch()} />}
        ListEmptyComponent={
          <EmptyState
            icon="notifications-off-outline"
            title={filter === 'UNREAD' ? 'All Caught Up' : 'No Notifications Yet'}
            description="Production alerts, QC holds, and job card updates will appear here."
          />
        }
        renderItem={({ item }) => (
          <TouchableOpacity
            accessibilityRole="button"
            style={[styles.card, !item.is_read && styles.unreadCard]}
            onPress={() => handleOpenNotification(item)}
          >
            <View style={styles.rowBetween}>
              <StatusPill label={item.category} tone={item.is_read ? 'neutral' : 'info'} />
              <Text style={styles.timeText}>{new Date(item.created_at).toLocaleString()}</Text>
            </View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.body}>{item.body}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  filterBar: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    backgroundColor: Colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderDefault,
  },
  content: { padding: Spacing.lg, gap: Spacing.sm + 2, paddingBottom: Spacing.xxxl },
  card: {
    backgroundColor: Colors.bgSurface,
    borderRadius: Radii.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    gap: Spacing.xs + 2,
    ...Shadows.card,
  },
  unreadCard: {
    borderColor: Colors.brandPrimary,
    backgroundColor: Colors.brandPrimaryLight,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  timeText: { ...Typography.caption, color: Colors.textMuted },
  title: { ...Typography.headingSm, color: Colors.textPrimary },
  body: { ...Typography.bodySm, color: Colors.textSecondary },
});
