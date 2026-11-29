import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ReworkItemResponse } from '@yasrah/api-client';
import { reworkResolutionSchema } from '@yasrah/validation';
import { queueManager } from '../src/offline-sync/queue/queue-manager';
import { mesApi } from '../src/api/client';
import { useAppStore } from '../src/shared/useAppStore';
import { StatusPill } from '../src/shared/components/StatusPill';
import { AppButton, AppCard, AppInput, EmptyState, FilterChips } from '../src/shared/components/ui';
import { Colors, Spacing, Typography } from '../src/shared/tokens';

const DISPOSITION_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'REWORK_REQUIRED', label: 'Rework Required' },
  { value: 'RELEASED', label: 'Released' },
  { value: 'SCRAPPED', label: 'Scrapped' },
];

export default function QcReworkScreen() {
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const [filter, setFilter] = useState('REWORK_REQUIRED');
  const [target, setTarget] = useState<ReworkItemResponse | null>(null);
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [decision, setDecision] = useState<'RELEASED' | 'REJECTED'>('RELEASED');

  const reworkQuery = useQuery<ReworkItemResponse[]>({
    queryKey: ['qc-rework', filter],
    queryFn: async () => {
      const param = filter === 'ALL' ? undefined : filter;
      const res = await mesApi.qc.listAllRework(param);
      return res.data;
    },
  });

  const handleResolve = async () => {
    if (!target) return;
    const parsed = reworkResolutionSchema.safeParse({
      corrective_action: correctiveAction,
      decision,
      expected_version: target.version,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid resolution');
      return;
    }

    try {
      if (isOnline) {
        await mesApi.qc.resolveRework(target.id, parsed.data);
      } else {
        await queueManager.enqueueOperation({
          operationType: 'REWORK_RESOLVE',
          entityType: 'rework_item',
          entityId: target.id,
          expectedVersion: target.version,
          payload: parsed.data as unknown as Record<string, unknown>,
        });
        await refreshSyncStats();
      }
      setTarget(null);
      setCorrectiveAction('');
      await queryClient.invalidateQueries({ queryKey: ['qc-rework'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to resolve rework item');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        <FilterChips options={DISPOSITION_FILTERS} selected={filter} onSelect={setFilter} />
      </View>

      <FlatList
        contentContainerStyle={styles.list}
        data={reworkQuery.data ?? []}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={reworkQuery.isFetching} onRefresh={() => void reworkQuery.refetch()} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="shield-checkmark-outline"
            title="No Rework Items"
            description="No QC hold or rework items match the selected filter."
          />
        }
        renderItem={({ item }) => (
          <AppCard elevated>
            <View style={styles.rowBetween}>
              <Text style={styles.refNo}>{item.reference_no}</Text>
              <StatusPill label={item.disposition} />
            </View>
            <Text style={styles.meta}>Quantity: {item.quantity}</Text>
            <Text style={styles.reason}>{item.reason}</Text>
            {item.corrective_action ? (
              <Text style={styles.actionText}>Action: {item.corrective_action}</Text>
            ) : null}
            {item.disposition === 'REWORK_REQUIRED' ? (
              <AppButton
                title="Resolve Rework"
                size="sm"
                variant="primary"
                onPress={() => {
                  setTarget(item);
                  setCorrectiveAction(item.corrective_action ?? '');
                }}
              />
            ) : null}
          </AppCard>
        )}
      />

      <Modal visible={Boolean(target)} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>Resolve Rework ({target?.reference_no})</Text>
          <AppInput
            label="Corrective Action"
            required
            multiline
            value={correctiveAction}
            onChangeText={setCorrectiveAction}
            placeholder="Describe corrective action taken"
          />
          <View style={styles.rowGap}>
            <AppButton
              title="Approve / Release"
              variant={decision === 'RELEASED' ? 'success' : 'outline'}
              onPress={() => setDecision('RELEASED')}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Reject / Scrap"
              variant={decision === 'REJECTED' ? 'danger' : 'outline'}
              onPress={() => setDecision('REJECTED')}
              style={{ flex: 1 }}
            />
          </View>
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setTarget(null)} style={{ flex: 1 }} />
            <AppButton title="Submit Decision" variant="primary" onPress={() => void handleResolve()} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  filterBar: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderDefault,
  },
  list: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refNo: { ...Typography.headingMd, color: Colors.textPrimary },
  meta: { ...Typography.label, color: Colors.brandPrimary },
  reason: { ...Typography.bodySm, color: Colors.textSecondary },
  actionText: { ...Typography.bodySm, color: Colors.successText, fontWeight: '600' },
  modalBox: { flex: 1, backgroundColor: Colors.bgPrimary },
  modalContent: { padding: Spacing.xl, gap: Spacing.md },
  modalTitle: { ...Typography.headingLg, color: Colors.textPrimary },
  rowGap: { flexDirection: 'row', gap: Spacing.sm },
});
