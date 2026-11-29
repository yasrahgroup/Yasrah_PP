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
import { Ionicons } from '@expo/vector-icons';
import { cacheRepository } from '../src/database/repositories/cache-repository';
import { queueManager } from '../src/offline-sync/queue/queue-manager';
import { mesApi } from '../src/api/client';
import { useAppStore } from '../src/shared/useAppStore';
import { StatusPill } from '../src/shared/components/StatusPill';
import { AppButton, AppCard, AppInput, EmptyState, FilterChips } from '../src/shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../src/shared/tokens';

export interface DispatchNoteItem {
  id: string;
  dispatchNo: string;
  customerName?: string;
  vehicleNo?: string;
  driverName?: string;
  deliveryAddress?: string;
  totalQty: number;
  totalAreaM2: number;
  status: string;
  dispatchedAt?: string;
  deliveredAt?: string;
}

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All Shipments' },
  { value: 'DISPATCHED', label: 'In Transit' },
  { value: 'DELIVERED', label: 'Delivered' },
  { value: 'DRAFT', label: 'Draft' },
];

export default function DispatchScreen() {
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const [filter, setFilter] = useState('ALL');
  const [selectedNote, setSelectedNote] = useState<DispatchNoteItem | null>(null);
  const [modalVisible, setModalVisible] = useState(false);

  // POD form fields
  const [receivedBy, setReceivedBy] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [podNotes, setPodNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const dispatchQuery = useQuery<DispatchNoteItem[]>({
    queryKey: ['mobile-dispatch-notes', filter],
    queryFn: async () => {
      const statusParam = filter === 'ALL' ? undefined : filter;
      if (isOnline) {
        try {
          const res = await mesApi.dispatchNotes.list(statusParam);
          const mapped: DispatchNoteItem[] = (res.data || []).map((n: any) => ({
            id: n.id,
            dispatchNo: n.dispatchNo || n.dispatch_no || 'DN-001',
            customerName: n.customerName || n.customer_name || 'Customer Site',
            vehicleNo: n.vehicleNo || n.vehicle_no,
            driverName: n.driverName || n.driver_name,
            deliveryAddress: n.deliveryAddress || n.delivery_address,
            totalQty: n.totalQty ?? n.total_qty ?? 0,
            totalAreaM2: n.totalAreaM2 ?? n.total_area_m2 ?? 0,
            status: n.status || 'DRAFT',
            dispatchedAt: n.dispatchedAt || n.dispatched_at,
            deliveredAt: n.deliveredAt || n.delivered_at,
          }));
          await cacheRepository.bulkUpsert(
            mapped.map((m) => ({
              entityType: 'dispatch_note',
              entityId: m.id,
              record: m as unknown as Record<string, unknown>,
              version: 1,
            }))
          );
          return mapped;
        } catch {
          // fallback to offline cache
        }
      }
      const cached = await cacheRepository.listByType<DispatchNoteItem>('dispatch_note');
      return filter === 'ALL' ? cached : cached.filter((c) => c.status === filter);
    },
  });

  const handleOpenPodModal = (note: DispatchNoteItem) => {
    setSelectedNote(note);
    setReceivedBy('');
    setDriverPhone('');
    setPodNotes('Received in sound condition on stillage rack.');
    setModalVisible(true);
  };

  const handleConfirmDelivery = async () => {
    if (!selectedNote) return;
    if (!receivedBy.trim()) {
      Alert.alert('Validation Error', 'Receiver name is required for Proof of Delivery.');
      return;
    }

    const payload = {
      status: 'DELIVERED',
      receivedBy: receivedBy.trim(),
      driverPhone: driverPhone.trim() || undefined,
      podNotes: podNotes.trim() || undefined,
    };

    setSubmitting(true);
    try {
      if (isOnline) {
        await mesApi.dispatchNotes.updateStatus(selectedNote.id, payload);
        Alert.alert('Delivery Confirmed', 'Proof of delivery recorded successfully.');
      } else {
        await queueManager.enqueueOperation({
          operationType: 'DISPATCH_POD',
          entityType: 'dispatch_note',
          entityId: selectedNote.id,
          payload,
        });
        await refreshSyncStats();
        Alert.alert('Saved Offline', 'POD queued. Will synchronize when online.');
      }

      setModalVisible(false);
      await queryClient.invalidateQueries({ queryKey: ['mobile-dispatch-notes'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to update delivery status');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Dispatch & Delivery (POD)</Text>
        <Text style={styles.subtitle}>
          Track glass shipments on A-frames and record Proof of Delivery.
        </Text>
      </View>

      <View style={styles.filterBar}>
        <FilterChips
          options={STATUS_FILTERS}
          selected={filter}
          onSelect={setFilter}
        />
      </View>

      <FlatList
        data={dispatchQuery.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={dispatchQuery.isFetching}
            onRefresh={() => dispatchQuery.refetch()}
            tintColor={Colors.brandPrimary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            icon="bus-outline"
            title="No Dispatch Shipments"
            description="No dispatch notes match the selected filter."
          />
        }
        renderItem={({ item }) => (
          <AppCard style={styles.card}>
            <View style={styles.cardHeader}>
              <View>
                <Text style={styles.dispatchNo}>{item.dispatchNo}</Text>
                <Text style={styles.customerName}>{item.customerName}</Text>
                {item.deliveryAddress && (
                  <Text style={styles.address}>Destination: {item.deliveryAddress}</Text>
                )}
              </View>
              <StatusPill label={item.status} />
            </View>

            <View style={styles.statsRow}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Lites / Units</Text>
                <Text style={styles.statValue}>{item.totalQty} pcs</Text>
              </View>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>Glass Area</Text>
                <Text style={styles.statValue}>{item.totalAreaM2} m²</Text>
              </View>
              {item.vehicleNo && (
                <View style={styles.statBox}>
                  <Text style={styles.statLabel}>Vehicle</Text>
                  <Text style={styles.statValue}>{item.vehicleNo}</Text>
                </View>
              )}
            </View>

            {item.status !== 'DELIVERED' && (
              <View style={styles.cardFooter}>
                <AppButton
                  title="Confirm POD Delivery"
                  size="sm"
                  variant="primary"
                  icon={<Ionicons name="checkmark-done-circle-outline" size={16} color={Colors.textInverse} />}
                  onPress={() => handleOpenPodModal(item)}
                />
              </View>
            )}
          </AppCard>
        )}
      />

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Proof of Delivery (POD)</Text>
                <Text style={styles.modalSubtitle}>
                  Shipment: {selectedNote?.dispatchNo} ({selectedNote?.totalQty} pcs, {selectedNote?.totalAreaM2} m²)
                </Text>
              </View>

              <View style={styles.form}>
                <AppInput
                  label="Site Receiver Full Name *"
                  placeholder="e.g. Eng. Tariq Al-Mansoor"
                  value={receivedBy}
                  onChangeText={setReceivedBy}
                />
                <AppInput
                  label="Contact Phone"
                  keyboardType="phone-pad"
                  placeholder="e.g. +974 5512 3456"
                  value={driverPhone}
                  onChangeText={setDriverPhone}
                />
                <AppInput
                  label="POD Acceptance Remarks"
                  placeholder="Inspection notes, condition of glass lites..."
                  value={podNotes}
                  onChangeText={setPodNotes}
                />
              </View>

              <View style={styles.modalActions}>
                <AppButton
                  title="Cancel"
                  variant="outline"
                  onPress={() => setModalVisible(false)}
                />
                <AppButton
                  title={submitting ? 'Confirming...' : isOnline ? 'Confirm Delivery' : 'Queue POD Offline'}
                  variant="primary"
                  loading={submitting}
                  onPress={handleConfirmDelivery}
                />
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  header: { padding: Spacing.lg, gap: Spacing.xs, borderBottomWidth: 1, borderBottomColor: Colors.borderSubtle },
  title: { ...Typography.headingLg, color: Colors.textPrimary },
  subtitle: { ...Typography.bodySm, color: Colors.textSecondary },
  filterBar: { paddingHorizontal: Spacing.lg, paddingTop: Spacing.md },
  listContent: { padding: Spacing.lg, gap: Spacing.md },
  card: { padding: Spacing.md, gap: Spacing.md },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  dispatchNo: { ...Typography.caption, color: Colors.brandPrimary, fontWeight: '700' },
  customerName: { ...Typography.headingSm, color: Colors.textPrimary, marginTop: 4 },
  address: { ...Typography.bodySm, color: Colors.textMuted, marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: Spacing.md, backgroundColor: Colors.bgSurface, padding: Spacing.sm, borderRadius: Radii.md },
  statBox: { flex: 1 },
  statLabel: { ...Typography.caption, color: Colors.textMuted },
  statValue: { ...Typography.bodySm, fontWeight: '600', color: Colors.textPrimary, marginTop: 2 },
  cardFooter: { flexDirection: 'row', justifyContent: 'flex-end', paddingTop: Spacing.xs },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: Colors.bgSurface,
    borderTopLeftRadius: Radii.xl,
    borderTopRightRadius: Radii.xl,
    maxHeight: '85%',
    padding: Spacing.lg,
  },
  modalHeader: { gap: 4, marginBottom: Spacing.md },
  modalTitle: { ...Typography.headingMd, color: Colors.textPrimary },
  modalSubtitle: { ...Typography.bodySm, color: Colors.textSecondary },
  form: { gap: Spacing.md },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: Spacing.sm, marginTop: Spacing.lg },
});
