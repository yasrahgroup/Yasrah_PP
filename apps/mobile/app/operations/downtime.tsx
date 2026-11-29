import React, { useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { WorkCenterDowntimeResponse, WorkCenterResponse } from '@yasrah/api-client';
import { workCenterDowntimeCreateSchema, workCenterDowntimeEndSchema } from '@yasrah/validation';
import { mesApi } from '../../src/api/client';
import { StatusPill } from '../../src/shared/components/StatusPill';
import { AppButton, AppCard, AppInput, EmptyState } from '../../src/shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../../src/shared/tokens';

export default function WorkCenterDowntimeScreen() {
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [workCenterId, setWorkCenterId] = useState('');
  const [reason, setReason] = useState('');
  const [notes, setNotes] = useState('');

  const [endTarget, setEndTarget] = useState<WorkCenterDowntimeResponse | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');

  const workCentersQuery = useQuery<WorkCenterResponse[]>({
    queryKey: ['work-centers'],
    queryFn: async () => {
      const res = await mesApi.workCenters.list(true);
      if (!workCenterId && res.data[0]) setWorkCenterId(res.data[0].id);
      return res.data;
    },
  });

  const downtimeQuery = useQuery<WorkCenterDowntimeResponse[]>({
    queryKey: ['work-center-downtime'],
    queryFn: async () => {
      const res = await mesApi.workCenterDowntime.list();
      return res.data;
    },
  });

  const submitStart = async () => {
    const wcId = workCenterId || workCentersQuery.data?.[0]?.id;
    if (!wcId) {
      Alert.alert('Work Center Required', 'Select a work center.');
      return;
    }
    const parsed = workCenterDowntimeCreateSchema.safeParse({
      reason,
      started_at: new Date().toISOString(),
      notes: notes || undefined,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }
    try {
      await mesApi.workCenterDowntime.start(wcId, parsed.data);
      setCreateOpen(false);
      setReason('');
      setNotes('');
      await queryClient.invalidateQueries({ queryKey: ['work-center-downtime'] });
      Alert.alert('Downtime Logged', 'Work center downtime started.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to log downtime');
    }
  };

  const submitEnd = async () => {
    if (!endTarget) return;
    const parsed = workCenterDowntimeEndSchema.safeParse({
      ended_at: new Date().toISOString(),
      resolution_notes: resolutionNotes || undefined,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid input');
      return;
    }
    try {
      await mesApi.workCenterDowntime.end(endTarget.id, parsed.data);
      setEndTarget(null);
      setResolutionNotes('');
      await queryClient.invalidateQueries({ queryKey: ['work-center-downtime'] });
      Alert.alert('Downtime Resolved', 'Work center returned to service.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to end downtime');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.heading}>Machine & Station Downtime</Text>
        <AppButton title="+ Report" variant="danger" size="sm" onPress={() => setCreateOpen(true)} />
      </View>

      <FlatList
        contentContainerStyle={styles.list}
        data={downtimeQuery.data ?? []}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={downtimeQuery.isFetching} onRefresh={() => void downtimeQuery.refetch()} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="checkmark-circle-outline"
            title="No Downtime Events"
            description="All work centers are operating normally."
          />
        }
        renderItem={({ item }) => (
          <AppCard elevated tone={item.ended_at ? 'default' : 'danger'}>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>
                {item.work_center_code} • {item.work_center_name}
              </Text>
              <StatusPill label={item.ended_at ? 'RESOLVED' : 'ACTIVE'} tone={item.ended_at ? 'success' : 'danger'} />
            </View>
            <Text style={styles.reason}>{item.reason}</Text>
            <Text style={styles.meta}>
              Started: {new Date(item.started_at).toLocaleString()}
              {item.duration_minutes != null ? ` • ${item.duration_minutes} min` : ''}
            </Text>
            {item.notes ? <Text style={styles.meta}>Notes: {item.notes}</Text> : null}
            {!item.ended_at ? (
              <AppButton title="End Downtime" size="sm" variant="success" onPress={() => setEndTarget(item)} />
            ) : null}
          </AppCard>
        )}
      />

      <Modal visible={createOpen} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>Report Work Center Downtime</Text>
          <Text style={styles.groupLabel}>Work Center *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {(workCentersQuery.data ?? []).map((wc) => (
              <Pressable
                key={wc.id}
                style={[styles.chip, workCenterId === wc.id && styles.chipActive]}
                onPress={() => setWorkCenterId(wc.id)}
              >
                <Text style={[styles.chipText, workCenterId === wc.id && styles.chipTextActive]}>
                  {wc.code} ({wc.stage})
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <AppInput label="Downtime Reason" required value={reason} onChangeText={setReason} placeholder="e.g. Furnace sensor fault" />
          <AppInput label="Notes" multiline value={notes} onChangeText={setNotes} placeholder="Optional details" />
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setCreateOpen(false)} style={{ flex: 1 }} />
            <AppButton title="Start Downtime" variant="danger" onPress={() => void submitStart()} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>

      <Modal visible={Boolean(endTarget)} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>End Downtime ({endTarget?.work_center_code})</Text>
          <AppInput
            label="Resolution Notes"
            multiline
            value={resolutionNotes}
            onChangeText={setResolutionNotes}
            placeholder="Describe repair or corrective action"
          />
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setEndTarget(null)} style={{ flex: 1 }} />
            <AppButton title="Mark Resolved" variant="success" onPress={() => void submitEnd()} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.md,
    backgroundColor: Colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderDefault,
  },
  heading: { ...Typography.headingMd, color: Colors.textPrimary },
  list: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  title: { ...Typography.headingSm, color: Colors.textPrimary, flex: 1 },
  reason: { ...Typography.bodyMd, fontWeight: '600', color: Colors.textPrimary },
  meta: { ...Typography.caption, color: Colors.textSecondary },
  modalBox: { flex: 1, backgroundColor: Colors.bgPrimary },
  modalContent: { padding: Spacing.xl, gap: Spacing.md },
  modalTitle: { ...Typography.headingLg, color: Colors.textPrimary },
  groupLabel: { ...Typography.label, color: Colors.textPrimary },
  chipRow: { gap: Spacing.sm, paddingVertical: Spacing.xs },
  chip: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: Radii.full, backgroundColor: Colors.neutralBg },
  chipActive: { backgroundColor: Colors.brandPrimary },
  chipText: { ...Typography.label, color: Colors.textSecondary },
  chipTextActive: { color: Colors.textInverse },
  rowGap: { flexDirection: 'row', gap: Spacing.sm },
});
