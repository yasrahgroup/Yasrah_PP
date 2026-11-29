import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { conflictResolver, type ParsedConflictItem } from '../../offline-sync/conflict-resolution/conflict-resolver';
import { useAppStore } from '../useAppStore';

interface ConflictResolutionModalProps {
  visible: boolean;
  onClose: () => void;
  onResolved: () => void;
}

export function ConflictResolutionModal({ visible, onClose, onResolved }: ConflictResolutionModalProps) {
  const [items, setItems] = useState<ParsedConflictItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const load = async () => {
    setLoading(true);
    try {
      const list = await conflictResolver.listConflicts();
      setItems(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (visible) {
      void load();
    }
  }, [visible]);

  const handleResolve = async (operationId: string, resolution: 'KEEP_SERVER' | 'FORCE_CLIENT', payload?: Record<string, unknown>) => {
    setBusyId(operationId);
    try {
      // For FORCE_CLIENT, we need to send the merged payload (our offline changes)
      const mergedPayload = resolution === 'FORCE_CLIENT' ? payload : undefined;
      await conflictResolver.resolveConflict({ operationId, resolution, mergedPayload });
      await refreshSyncStats();
      await load();
      onResolved();
    } catch (err) {
      Alert.alert('Resolution Error', err instanceof Error ? err.message : 'Unable to resolve conflict');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.heading}>Sync Conflicts ({items.length})</Text>
          <Pressable onPress={onClose}>
            <Text style={styles.closeText}>Done</Text>
          </Pressable>
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 32 }} size="large" color="#0284C7" />
        ) : items.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No unresolved sync conflicts.</Text>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.list}>
            {items.map((item) => (
              <View key={item.operation.operation_id} style={styles.card}>
                <Text style={styles.cardTitle}>
                  {item.operation.entity_type} • {item.operation.operation_type}
                </Text>
                <Text style={styles.cardMeta}>
                  Expected v{item.conflict?.expected_version ?? item.operation.expected_version ?? '?'} vs Server v
                  {item.conflict?.current_version ?? '?'}
                </Text>
                <Text style={styles.cardMsg}>{item.conflict?.message ?? item.operation.last_error}</Text>

                <Text style={styles.sectionLabel}>Your Offline Changes:</Text>
                <Text style={styles.codeBox}>{JSON.stringify(item.payload, null, 2)}</Text>

                {item.conflict?.server_record ? (
                  <>
                    <Text style={styles.sectionLabel}>Current Server Record:</Text>
                    <Text style={styles.codeBox}>{JSON.stringify(item.conflict.server_record, null, 2)}</Text>
                  </>
                ) : null}

                <View style={styles.btnRow}>
                  <Pressable
                    style={[styles.btn, styles.serverBtn]}
                    disabled={busyId === item.operation.operation_id}
                    onPress={() => void handleResolve(item.operation.operation_id, 'KEEP_SERVER')}
                  >
                    <Text style={styles.btnText}>Keep Server</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.btn, styles.clientBtn]}
                    disabled={busyId === item.operation.operation_id}
                    onPress={() => void handleResolve(item.operation.operation_id, 'FORCE_CLIENT', item.payload)}
                  >
                    <Text style={styles.btnText}>Apply Mine</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  heading: { fontSize: 18, fontWeight: '700', color: '#0F172A' },
  closeText: { fontSize: 15, fontWeight: '600', color: '#0284C7' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyText: { fontSize: 15, color: '#64748B' },
  list: { padding: 16, gap: 12 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  cardMeta: { fontSize: 12, fontWeight: '600', color: '#DC2626' },
  cardMsg: { fontSize: 13, color: '#334155' },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: '#475569', marginTop: 4 },
  codeBox: {
    fontSize: 11,
    fontFamily: 'monospace',
    backgroundColor: '#F1F5F9',
    padding: 8,
    borderRadius: 6,
    color: '#0F172A',
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: { flex: 1, paddingVertical: 10, borderRadius: 8, alignItems: 'center' },
  serverBtn: { backgroundColor: '#475569' },
  clientBtn: { backgroundColor: '#0284C7' },
  btnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 13 },
});
