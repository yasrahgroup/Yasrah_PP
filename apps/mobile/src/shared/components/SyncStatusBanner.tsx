import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppStore } from '../useAppStore';
import { syncManager } from '../../offline-sync/engine/sync-manager';
import { Colors, Radii, Spacing, Typography } from '../tokens';

interface SyncStatusBannerProps {
  onOpenConflicts?: () => void;
}

export function SyncStatusBanner({ onOpenConflicts }: SyncStatusBannerProps) {
  const isOnline = useAppStore((s) => s.isOnline);
  const isSyncing = useAppStore((s) => s.isSyncing);
  const pendingCount = useAppStore((s) => s.pendingCount);
  const conflictCount = useAppStore((s) => s.conflictCount);
  const failedCount = useAppStore((s) => s.failedCount);
  const lastSyncAt = useAppStore((s) => s.lastSyncAt);

  return (
    <View style={[styles.container, !isOnline ? styles.offlineBg : styles.onlineBg]}>
      <View style={styles.left}>
        <Ionicons
          name={isOnline ? 'cloud-done-outline' : 'cloud-offline-outline'}
          size={18}
          color={isOnline ? Colors.infoText : Colors.warningText}
        />
        <View style={styles.info}>
          <Text style={styles.title}>
            {isOnline ? 'Online' : 'Offline Mode'}
            {pendingCount > 0 ? ` • ${pendingCount} queued` : ''}
            {failedCount > 0 ? ` • ${failedCount} failed` : ''}
          </Text>
          <Text style={styles.subtitle}>
            {lastSyncAt
              ? `Synced ${new Date(lastSyncAt).toLocaleTimeString()}`
              : 'Waiting for initial sync'}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {conflictCount > 0 && onOpenConflicts ? (
          <Pressable accessibilityRole="button" style={styles.conflictBtn} onPress={onOpenConflicts}>
            <Text style={styles.conflictText}>{conflictCount} Conflict</Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Sync now"
          style={[styles.syncBtn, (!isOnline || isSyncing) && styles.disabledBtn]}
          disabled={!isOnline || isSyncing}
          onPress={() => void syncManager.syncNow(false)}
        >
          {isSyncing ? (
            <ActivityIndicator size="small" color={Colors.textInverse} />
          ) : (
            <Ionicons name="sync" size={16} color={Colors.textInverse} />
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.md + 2,
    paddingVertical: Spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderDefault,
  },
  onlineBg: {
    backgroundColor: Colors.brandPrimaryLight,
  },
  offlineBg: {
    backgroundColor: Colors.warningBg,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  info: {
    flex: 1,
  },
  title: {
    ...Typography.label,
    color: Colors.textPrimary,
  },
  subtitle: {
    ...Typography.caption,
    color: Colors.textSecondary,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  conflictBtn: {
    backgroundColor: Colors.dangerText,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: Spacing.xs + 1,
    borderRadius: Radii.sm,
  },
  conflictText: {
    color: Colors.textInverse,
    ...Typography.caption,
    fontWeight: '700',
  },
  syncBtn: {
    backgroundColor: Colors.brandPrimary,
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.5,
  },
});
