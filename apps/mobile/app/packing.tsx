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
import type { WorkflowSummaryItem } from '@yasrah/api-client';
import { packingBatchCreateSchema } from '@yasrah/validation';
import { cacheRepository } from '../src/database/repositories/cache-repository';
import { queueManager } from '../src/offline-sync/queue/queue-manager';
import { mesApi } from '../src/api/client';
import { useAppStore } from '../src/shared/useAppStore';
import { StatusPill } from '../src/shared/components/StatusPill';
import { AppButton, AppCard, AppInput, EmptyState } from '../src/shared/components/ui';
import { Colors, Spacing, Typography } from '../src/shared/tokens';

export default function PackingScreen() {
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const [selected, setSelected] = useState<WorkflowSummaryItem | null>(null);
  const [rackNo, setRackNo] = useState('RACK-A01');
  const [packedQty, setPackedQty] = useState('');
  const [comments, setComments] = useState('');

  const workflowsQuery = useQuery<WorkflowSummaryItem[]>({
    queryKey: ['workflows'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.workflows.list();
          return res.data;
        } catch {
          // Offline fallback
        }
      }
      return cacheRepository.listByType<WorkflowSummaryItem>('workflow');
    },
  });

  const submitPacking = async () => {
    if (!selected) return;
    const parsed = packingBatchCreateSchema.safeParse({
      job_card_id: selected.job_card_id,
      station_code: 'PCK-01',
      rack_no: rackNo,
      packed_qty: Number(packedQty),
      comments: comments || undefined,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid packing batch');
      return;
    }
    try {
      if (isOnline) {
        await mesApi.packing.createBatch(parsed.data);
      } else {
        await queueManager.enqueueOperation({
          operationType: 'PACKING_BATCH',
          entityType: 'packing_batch',
          entityId: selected.job_card_id,
          payload: parsed.data as unknown as Record<string, unknown>,
        });
        await refreshSyncStats();
      }
      setSelected(null);
      setPackedQty('');
      setComments('');
      await queryClient.invalidateQueries({ queryKey: ['workflows'] });
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      Alert.alert('Batch Packed', 'Packing batch recorded successfully.');
    } catch (err) {
      Alert.alert('Packing Error', err instanceof Error ? err.message : 'Unable to create packing batch');
    }
  };

  const packableList = (workflowsQuery.data ?? []).filter((w) => w.status !== 'LOCKED');

  return (
    <View style={styles.container}>
      <FlatList
        contentContainerStyle={styles.list}
        data={packableList}
        keyExtractor={(item) => item.job_card_id}
        refreshControl={
          <RefreshControl refreshing={workflowsQuery.isFetching} onRefresh={() => void workflowsQuery.refetch()} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="cube-outline"
            title="No Packable Job Cards"
            description="Job cards with QC-approved glass will appear here for stillage packing."
          />
        }
        renderItem={({ item }) => (
          <AppCard elevated>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{item.job_card_no}</Text>
              <StatusPill label={item.current_stage} />
            </View>
            <Text style={styles.meta}>
              {item.order_no ?? 'Order'} • {item.customer_name ?? 'Customer'}
            </Text>
            <Text style={styles.balance}>Packable Balance: {item.packable_balance} units</Text>
            <AppButton
              title="Pack Batch"
              size="sm"
              variant="primary"
              disabled={item.packable_balance <= 0}
              onPress={() => {
                setSelected(item);
                setPackedQty(String(item.packable_balance));
              }}
            />
          </AppCard>
        )}
      />

      <Modal visible={Boolean(selected)} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>
            Pack {selected?.job_card_no} (Avail: {selected?.packable_balance ?? 0})
          </Text>
          <AppInput label="Rack / Stillage No" required value={rackNo} onChangeText={setRackNo} />
          <AppInput label="Packed Qty" required keyboardType="number-pad" value={packedQty} onChangeText={setPackedQty} />
          <AppInput label="Comments" multiline value={comments} onChangeText={setComments} placeholder="Optional notes" />
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setSelected(null)} style={{ flex: 1 }} />
            <AppButton title="Confirm Packing" variant="primary" onPress={() => void submitPacking()} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  list: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Typography.headingMd, color: Colors.textPrimary },
  meta: { ...Typography.bodySm, color: Colors.textSecondary },
  balance: { ...Typography.label, color: Colors.successText },
  modalBox: { flex: 1, backgroundColor: Colors.bgPrimary },
  modalContent: { padding: Spacing.xl, gap: Spacing.md },
  modalTitle: { ...Typography.headingLg, color: Colors.textPrimary },
  rowGap: { flexDirection: 'row', gap: Spacing.sm },
});
