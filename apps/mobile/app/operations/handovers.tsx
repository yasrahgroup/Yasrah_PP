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
import type { ShiftHandoverResponse } from '@yasrah/api-client';
import { shiftHandoverCreateSchema } from '@yasrah/validation';
import { mesApi } from '../../src/api/client';
import { AppButton, AppCard, AppInput, EmptyState } from '../../src/shared/components/ui';
import { Colors, Spacing, Typography } from '../../src/shared/tokens';

export default function ShiftHandoversScreen() {
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);
  const [shiftDate, setShiftDate] = useState(new Date().toISOString().slice(0, 10));
  const [shiftName, setShiftName] = useState('Morning -> Evening');
  const [fromShift, setFromShift] = useState('Morning');
  const [toShift, setToShift] = useState('Evening');
  const [outgoingNotes, setOutgoingNotes] = useState('');
  const [incomingNotes, setIncomingNotes] = useState('');
  const [openIssues, setOpenIssues] = useState('');
  const [safetyNotes, setSafetyNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handoversQuery = useQuery<ShiftHandoverResponse[]>({
    queryKey: ['shift-handovers'],
    queryFn: async () => {
      const res = await mesApi.shiftHandovers.list();
      return res.data;
    },
  });

  const handleSubmit = async () => {
    const parsed = shiftHandoverCreateSchema.safeParse({
      shift_date: shiftDate,
      shift_name: shiftName,
      from_shift: fromShift,
      to_shift: toShift,
      outgoing_notes: outgoingNotes,
      incoming_notes: incomingNotes,
      open_issues: openIssues,
      safety_notes: safetyNotes,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Complete all required fields');
      return;
    }

    setSubmitting(true);
    try {
      await mesApi.shiftHandovers.create(parsed.data);
      setModalOpen(false);
      setOutgoingNotes('');
      setIncomingNotes('');
      setOpenIssues('');
      setSafetyNotes('');
      await queryClient.invalidateQueries({ queryKey: ['shift-handovers'] });
      Alert.alert('Handover Recorded', 'Shift handover saved.');
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to save shift handover');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <Text style={styles.heading}>Shift Handover Log</Text>
        <AppButton title="+ New Handover" size="sm" onPress={() => setModalOpen(true)} />
      </View>

      <FlatList
        contentContainerStyle={styles.list}
        data={handoversQuery.data ?? []}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={handoversQuery.isFetching} onRefresh={() => void handoversQuery.refetch()} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="swap-horizontal-outline"
            title="No Shift Handovers"
            description="Record outgoing and incoming shift notes, open issues, and safety observations."
            actionLabel="Create Handover"
            onAction={() => setModalOpen(true)}
          />
        }
        renderItem={({ item }) => (
          <AppCard elevated>
            <View style={styles.rowBetween}>
              <Text style={styles.title}>{item.shift_name}</Text>
              <Text style={styles.dateText}>{item.shift_date}</Text>
            </View>
            <Text style={styles.meta}>
              {item.from_shift} → {item.to_shift}
            </Text>
            <Text style={styles.notes}>Outgoing: {item.outgoing_notes}</Text>
            <Text style={styles.notes}>Issues: {item.open_issues}</Text>
            <Text style={styles.safety}>Safety: {item.safety_notes}</Text>
          </AppCard>
        )}
      />

      <Modal visible={modalOpen} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>New Shift Handover</Text>
          <AppInput label="Shift Date (YYYY-MM-DD)" required value={shiftDate} onChangeText={setShiftDate} />
          <AppInput label="Shift Name" required value={shiftName} onChangeText={setShiftName} />
          <AppInput label="From Shift" required value={fromShift} onChangeText={setFromShift} />
          <AppInput label="To Shift" required value={toShift} onChangeText={setToShift} />
          <AppInput label="Outgoing Notes" required multiline value={outgoingNotes} onChangeText={setOutgoingNotes} />
          <AppInput label="Incoming Notes" required multiline value={incomingNotes} onChangeText={setIncomingNotes} />
          <AppInput label="Open Issues" required multiline value={openIssues} onChangeText={setOpenIssues} />
          <AppInput label="Safety Notes" required multiline value={safetyNotes} onChangeText={setSafetyNotes} />
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setModalOpen(false)} style={{ flex: 1 }} />
            <AppButton title="Save Handover" variant="primary" loading={submitting} onPress={() => void handleSubmit()} style={{ flex: 1 }} />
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Typography.headingSm, color: Colors.textPrimary },
  dateText: { ...Typography.caption, color: Colors.textMuted },
  meta: { ...Typography.label, color: Colors.brandPrimary },
  notes: { ...Typography.bodySm, color: Colors.textSecondary },
  safety: { ...Typography.bodySm, color: Colors.warningText, fontWeight: '600' },
  modalBox: { flex: 1, backgroundColor: Colors.bgPrimary },
  modalContent: { padding: Spacing.xl, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  modalTitle: { ...Typography.headingLg, color: Colors.textPrimary },
  rowGap: { flexDirection: 'row', gap: Spacing.sm },
});
