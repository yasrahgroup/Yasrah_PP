import React from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useAppStore } from '../../shared/useAppStore';
import { syncManager } from '../../offline-sync/engine/sync-manager';
import { AppButton, AppCard } from '../../shared/components/ui';
import { StatusPill } from '../../shared/components/StatusPill';
import { Colors, Spacing, Typography } from '../../shared/tokens';

interface ProfileScreenProps {
  onOpenConflicts: () => void;
}

export function ProfileScreen({ onOpenConflicts }: ProfileScreenProps) {
  const user = useAppStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const isSyncing = useAppStore((s) => s.isSyncing);
  const pendingCount = useAppStore((s) => s.pendingCount);
  const conflictCount = useAppStore((s) => s.conflictCount);
  const failedCount = useAppStore((s) => s.failedCount);
  const lastSyncAt = useAppStore((s) => s.lastSyncAt);
  const logout = useAppStore((s) => s.logout);

  const handleLogout = () => {
    const warning =
      pendingCount > 0 || conflictCount > 0
        ? `You have ${pendingCount} queued and ${conflictCount} conflicted offline operations that have not synced yet. Logging out clears local offline storage.`
        : 'Sign out of YasrahPP on this device?';

    Alert.alert('Confirm Sign Out', warning, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: () => void logout(),
      },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AppCard elevated>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{user?.full_name ?? user?.username}</Text>
            <Text style={styles.meta}>@{user?.username}</Text>
          </View>
          <StatusPill label={user?.role ?? 'OPERATOR'} tone="info" />
        </View>
        <View style={styles.divider} />
        <View style={styles.rowBetween}>
          <Text style={styles.metaLabel}>Account Status</Text>
          <StatusPill label={user?.active ? 'Active' : 'Disabled'} tone={user?.active ? 'success' : 'danger'} />
        </View>
      </AppCard>

      <AppCard elevated>
        <Text style={styles.sectionTitle}>Synchronization Diagnostics</Text>
        <DiagRow label="Connectivity" value={isOnline ? 'Online' : 'Offline Mode'} />
        <DiagRow label="Pending Queue" value={String(pendingCount)} />
        <DiagRow label="Conflicts" value={String(conflictCount)} />
        <DiagRow label="Failed Operations" value={String(failedCount)} />
        <DiagRow
          label="Last Sync"
          value={lastSyncAt ? new Date(lastSyncAt).toLocaleString() : 'Never'}
        />

        <View style={styles.btnRow}>
          <AppButton
            title="Full Sync Now"
            variant="primary"
            loading={isSyncing}
            disabled={!isOnline}
            onPress={() => void syncManager.syncNow(true)}
            style={{ flex: 1 }}
          />
          {conflictCount > 0 ? (
            <AppButton
              title={`Conflicts (${conflictCount})`}
              variant="danger"
              onPress={onOpenConflicts}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      </AppCard>

      <AppButton title="Sign Out" variant="danger" size="lg" onPress={handleLogout} />
    </ScrollView>
  );
}

function DiagRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.rowBetween}>
      <Text style={styles.metaLabel}>{label}</Text>
      <Text style={styles.metaValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  name: { ...Typography.headingLg, color: Colors.textPrimary },
  meta: { ...Typography.bodySm, color: Colors.textSecondary },
  divider: { height: 1, backgroundColor: Colors.borderSubtle, marginVertical: Spacing.xs },
  sectionTitle: { ...Typography.headingMd, color: Colors.textPrimary, marginBottom: Spacing.xs },
  metaLabel: { ...Typography.bodySm, color: Colors.textSecondary },
  metaValue: { ...Typography.label, color: Colors.textPrimary },
  btnRow: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
});
