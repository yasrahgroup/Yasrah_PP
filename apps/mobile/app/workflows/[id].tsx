import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type {
  ReworkItemResponse,
  WorkCenterResponse,
  WorkflowDetailResponse,
} from '@yasrah/api-client';
import {
  packingBatchCreateSchema,
  qcInspectionCreateSchema,
  reworkResolutionSchema,
  scanRequestSchema,
} from '@yasrah/validation';
import { cacheRepository } from '../../src/database/repositories/cache-repository';
import { queueManager } from '../../src/offline-sync/queue/queue-manager';
import { canPerformPacking, canPerformQc } from '../../src/platform/authorization/role-access';
import { mesApi } from '../../src/api/client';
import { useAppStore } from '../../src/shared/useAppStore';
import { StatusPill } from '../../src/shared/components/StatusPill';
import { AppButton, AppCard, AppInput, EmptyState, ProgressBar } from '../../src/shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../../src/shared/tokens';

export default function WorkflowDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const [stationCode, setStationCode] = useState('CUT-01');
  const [completedQty, setCompletedQty] = useState('0');
  const [rejectedQty, setRejectedQty] = useState('0');

  const [qcModalVisible, setQcModalVisible] = useState(false);
  const [checkedQty, setCheckedQty] = useState('');
  const [approvedQty, setApprovedQty] = useState('');
  const [holdQty, setHoldQty] = useState('0');
  const [holdReason, setHoldReason] = useState('');

  const [reworkTarget, setReworkTarget] = useState<ReworkItemResponse | null>(null);
  const [correctiveAction, setCorrectiveAction] = useState('');
  const [reworkDecision, setReworkDecision] = useState<'RELEASED' | 'REJECTED'>('RELEASED');

  const [packModalVisible, setPackModalVisible] = useState(false);
  const [rackNo, setRackNo] = useState('RACK-A01');
  const [packedQty, setPackedQty] = useState('');

  const detailQuery = useQuery<WorkflowDetailResponse | null>({
    queryKey: ['workflow-detail', id],
    enabled: Boolean(id),
    queryFn: async () => {
      if (!id) return null;
      const res = await mesApi.workflows.get(id);
      return res.data;
    },
  });

  const workCentersQuery = useQuery<WorkCenterResponse[]>({
    queryKey: ['work-centers'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.workCenters.list(true);
          return res.data;
        } catch {
          // Offline fallback
        }
      }
      return cacheRepository.listByType<WorkCenterResponse>('work_center');
    },
  });

  useEffect(() => {
    const activeStep = detailQuery.data?.job_card.routing_steps.find(
      (s) => s.status === 'IN_PROGRESS' || s.status === 'NOT_STARTED'
    );
    if (activeStep) {
      setStationCode(activeStep.work_center_code);
      setCompletedQty(String(activeStep.planned_qty));
    }
  }, [detailQuery.data]);

  const refreshAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['workflows'] });
    await queryClient.invalidateQueries({ queryKey: ['workflow-detail', id] });
    await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const submitScan = async (action: 'START' | 'CLOSE') => {
    const jc = detailQuery.data?.job_card;
    if (!jc) return;
    const payload = {
      qr_token: jc.qr_token,
      station_code: stationCode,
      action,
      completed_qty: action === 'CLOSE' ? Number(completedQty) : undefined,
      rejected_qty: action === 'CLOSE' ? Number(rejectedQty) : undefined,
    };
    const parsed = scanRequestSchema.safeParse(payload);
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid scan request');
      return;
    }

    try {
      if (isOnline) {
        await mesApi.scans.submit(parsed.data);
        await refreshAll();
        Alert.alert('Scan Recorded', `${action} accepted at ${stationCode}`);
      } else {
        await queueManager.enqueueOperation({
          operationType: 'SCAN_SUBMIT',
          entityType: 'job_card',
          entityId: jc.id,
          expectedVersion: jc.version,
          payload: parsed.data as unknown as Record<string, unknown>,
        });
        await refreshSyncStats();
        Alert.alert('Queued Offline', `Scan ${action} queued for automatic sync.`);
      }
    } catch (err) {
      Alert.alert('Scan Rejected', err instanceof Error ? err.message : 'Unable to submit station scan');
    }
  };

  const submitQc = async () => {
    const jcId = detailQuery.data?.job_card.id;
    if (!jcId) return;
    const holdCount = Number(holdQty || 0);
    const payload = {
      job_card_id: jcId,
      checked_qty: Number(checkedQty),
      approved_qty: Number(approvedQty),
      hold_qty: holdCount,
      holds:
        holdCount > 0
          ? [{ reference_no: `HLD-${Date.now().toString().slice(-4)}`, quantity: holdCount, reason: holdReason || 'Defect hold' }]
          : [],
    };
    const parsed = qcInspectionCreateSchema.safeParse(payload);
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid QC values');
      return;
    }

    try {
      if (isOnline) {
        await mesApi.qc.createInspection(parsed.data);
        await refreshAll();
      } else {
        await queueManager.enqueueOperation({
          operationType: 'QC_INSPECTION',
          entityType: 'qc_inspection',
          entityId: jcId,
          payload: parsed.data as unknown as Record<string, unknown>,
        });
        await refreshSyncStats();
      }
      setQcModalVisible(false);
    } catch (err) {
      Alert.alert('QC Error', err instanceof Error ? err.message : 'Unable to save QC inspection');
    }
  };

  const submitReworkResolution = () => {
    if (!reworkTarget) return;
    const parsed = reworkResolutionSchema.safeParse({
      corrective_action: correctiveAction,
      decision: reworkDecision,
      expected_version: reworkTarget.version,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid rework resolution');
      return;
    }
    Alert.alert(
      `Confirm Rework ${reworkDecision}`,
      `Submit ${reworkDecision} decision for ${reworkTarget.reference_no}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: async () => {
            try {
              if (isOnline) {
                await mesApi.qc.resolveRework(reworkTarget.id, parsed.data);
                await refreshAll();
              } else {
                await queueManager.enqueueOperation({
                  operationType: 'REWORK_RESOLVE',
                  entityType: 'rework_item',
                  entityId: reworkTarget.id,
                  expectedVersion: reworkTarget.version,
                  payload: parsed.data as unknown as Record<string, unknown>,
                });
                await refreshSyncStats();
              }
              setReworkTarget(null);
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Failed to resolve rework');
            }
          },
        },
      ]
    );
  };

  const submitPacking = async () => {
    const jcId = detailQuery.data?.job_card.id;
    if (!jcId) return;
    const parsed = packingBatchCreateSchema.safeParse({
      job_card_id: jcId,
      station_code: 'PCK-01',
      rack_no: rackNo,
      packed_qty: Number(packedQty),
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid packing input');
      return;
    }
    try {
      if (isOnline) {
        await mesApi.packing.createBatch(parsed.data);
        await refreshAll();
      } else {
        await queueManager.enqueueOperation({
          operationType: 'PACKING_BATCH',
          entityType: 'packing_batch',
          entityId: jcId,
          payload: parsed.data as unknown as Record<string, unknown>,
        });
        await refreshSyncStats();
      }
      setPackModalVisible(false);
    } catch (err) {
      Alert.alert('Packing Error', err instanceof Error ? err.message : 'Failed to create packing batch');
    }
  };

  const confirmCloseJobCard = () => {
    const jc = detailQuery.data?.job_card;
    if (!jc) return;
    Alert.alert('Close Job Card', `Lock and complete ${jc.job_card_no}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Close Job Card',
        style: 'destructive',
        onPress: async () => {
          try {
            const res = await mesApi.jobCards.close(jc.id);
            Alert.alert('Job Card Closed', res.data.message);
            await refreshAll();
          } catch (err) {
            Alert.alert('Close Blocked', err instanceof Error ? err.message : 'Check incomplete routing steps');
          }
        },
      },
    ]);
  };

  if (detailQuery.isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.brandPrimary} />
      </View>
    );
  }

  const detail = detailQuery.data;
  if (!detail) {
    return (
      <View style={styles.container}>
        <EmptyState
          icon="git-branch-outline"
          title="Workflow Not Available"
          description="Connect to the server or refresh to load this Job Card workflow."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const totalSteps = detail.job_card.routing_steps.length;
  const completedSteps = detail.job_card.routing_steps.filter((s) => s.status === 'COMPLETED').length;
  const progressPct = totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={detailQuery.isFetching} onRefresh={() => void refreshAll()} />}
    >
      <AppCard elevated>
        <View style={styles.rowBetween}>
          <Text style={styles.cardTitle}>{detail.job_card.job_card_no}</Text>
          <StatusPill label={detail.job_card.status} />
        </View>
        <Text style={styles.subText}>
          {detail.job_card.customer_name ?? 'Customer'} • {detail.job_card.product_name ?? 'Glass'}
        </Text>
        <View style={styles.progressRow}>
          <View style={{ flex: 1 }}>
            <ProgressBar progressPct={progressPct} />
          </View>
          <Text style={styles.progressText}>{completedSteps}/{totalSteps} steps</Text>
        </View>
        <Text style={styles.subText}>
          Packable Balance: {detail.packing_balance.packable_balance} (QC Approved: {detail.packing_balance.qc_approved}, Packed: {detail.packing_balance.total_packed})
        </Text>
      </AppCard>

      <AppCard elevated>
        <Text style={styles.sectionTitle}>Routing Sequence & Assignments</Text>
        {detail.job_card.routing_steps.map((step) => (
          <Pressable
            key={step.id}
            style={[styles.stepRow, stationCode === step.work_center_code && styles.stepRowActive]}
            onPress={() => {
              setStationCode(step.work_center_code);
              setCompletedQty(String(step.planned_qty));
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.stepTitle}>
                {step.sequence}. {step.stage} ({step.work_center_code})
              </Text>
              <Text style={styles.stepMeta}>
                {step.completed_qty} / {step.planned_qty} {step.qty_unit}
                {step.operator_name ? ` • Operator: ${step.operator_name}` : ''}
              </Text>
            </View>
            <StatusPill label={step.status} />
          </Pressable>
        ))}
      </AppCard>

      {detail.job_card.status !== 'LOCKED' ? (
        <AppCard elevated>
          <Text style={styles.sectionTitle}>Station Execution ({stationCode})</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {(workCentersQuery.data ?? []).map((wc) => (
              <Pressable
                key={wc.id}
                style={[styles.chip, stationCode === wc.code && styles.chipActive]}
                onPress={() => setStationCode(wc.code)}
              >
                <Text style={[styles.chipText, stationCode === wc.code && styles.chipTextActive]}>{wc.code}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <AppInput
            label="Completed Qty"
            keyboardType="number-pad"
            value={completedQty}
            onChangeText={setCompletedQty}
          />
          <AppInput
            label="Rejected Qty"
            keyboardType="number-pad"
            value={rejectedQty}
            onChangeText={setRejectedQty}
          />

          <View style={styles.rowGap}>
            <AppButton title="START Step" variant="primary" onPress={() => void submitScan('START')} style={{ flex: 1 }} />
            <AppButton title="CLOSE Step" variant="success" onPress={() => void submitScan('CLOSE')} style={{ flex: 1 }} />
          </View>
        </AppCard>
      ) : null}

      <View style={styles.rowGap}>
        {canPerformQc(user?.role) ? (
          <AppButton title="Record QC" variant="secondary" onPress={() => setQcModalVisible(true)} style={{ flex: 1 }} />
        ) : null}
        {canPerformPacking(user?.role) ? (
          <AppButton title="Pack Batch" variant="primary" onPress={() => setPackModalVisible(true)} style={{ flex: 1 }} />
        ) : null}
      </View>

      {detail.rework_items.length > 0 ? (
        <AppCard elevated>
          <Text style={styles.sectionTitle}>Rework Queue ({detail.rework_items.length})</Text>
          {detail.rework_items.map((rw) => (
            <View key={rw.id} style={styles.rwRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>
                  {rw.reference_no} • Qty {rw.quantity}
                </Text>
                <Text style={styles.stepMeta}>{rw.reason}</Text>
              </View>
              {rw.disposition === 'REWORK_REQUIRED' && canPerformQc(user?.role) ? (
                <AppButton title="Resolve" size="sm" variant="primary" onPress={() => setReworkTarget(rw)} />
              ) : (
                <StatusPill label={rw.disposition} />
              )}
            </View>
          ))}
        </AppCard>
      ) : null}

      {detail.history.length > 0 ? (
        <AppCard elevated>
          <Text style={styles.sectionTitle}>Activity & Scan History</Text>
          {detail.history.slice(0, 10).map((ev) => (
            <View key={ev.id} style={styles.historyRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.stepTitle}>
                  {ev.action} • {ev.work_center_code ?? ev.stage ?? 'Station'}
                </Text>
                <Text style={styles.stepMeta}>
                  {ev.operator_name ?? 'Operator'} • {new Date(ev.scanned_at).toLocaleString()}
                </Text>
              </View>
              <StatusPill label={ev.accepted ? 'ACCEPTED' : 'REJECTED'} tone={ev.accepted ? 'success' : 'danger'} />
            </View>
          ))}
        </AppCard>
      ) : null}

      {detail.job_card.status !== 'LOCKED' ? (
        <AppButton title="Close & Lock Job Card" variant="danger" size="lg" onPress={confirmCloseJobCard} />
      ) : null}

      <Modal visible={qcModalVisible} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>QC Inspection</Text>
          <AppInput label="Checked Qty" required keyboardType="number-pad" value={checkedQty} onChangeText={setCheckedQty} />
          <AppInput label="Approved Qty" required keyboardType="number-pad" value={approvedQty} onChangeText={setApprovedQty} />
          <AppInput label="Hold / Rework Qty" keyboardType="number-pad" value={holdQty} onChangeText={setHoldQty} />
          <AppInput label="Hold Reason" value={holdReason} onChangeText={setHoldReason} placeholder="Required if hold > 0" />
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setQcModalVisible(false)} style={{ flex: 1 }} />
            <AppButton title="Submit QC" variant="primary" onPress={() => void submitQc()} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>

      <Modal visible={Boolean(reworkTarget)} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>Resolve Rework ({reworkTarget?.reference_no})</Text>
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
              variant={reworkDecision === 'RELEASED' ? 'success' : 'outline'}
              onPress={() => setReworkDecision('RELEASED')}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Reject / Scrap"
              variant={reworkDecision === 'REJECTED' ? 'danger' : 'outline'}
              onPress={() => setReworkDecision('REJECTED')}
              style={{ flex: 1 }}
            />
          </View>
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setReworkTarget(null)} style={{ flex: 1 }} />
            <AppButton title="Confirm" variant="primary" onPress={submitReworkResolution} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>

      <Modal visible={packModalVisible} animationType="slide" presentationStyle="pageSheet">
        <ScrollView style={styles.modalBox} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.modalTitle}>Pack Batch (Avail: {detail.packing_balance.packable_balance})</Text>
          <AppInput label="Rack / Stillage No" required value={rackNo} onChangeText={setRackNo} />
          <AppInput label="Packed Qty" required keyboardType="number-pad" value={packedQty} onChangeText={setPackedQty} />
          <View style={styles.rowGap}>
            <AppButton title="Cancel" variant="outline" onPress={() => setPackModalVisible(false)} style={{ flex: 1 }} />
            <AppButton title="Confirm Packing" variant="primary" onPress={() => void submitPacking()} style={{ flex: 1 }} />
          </View>
        </ScrollView>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bgPrimary },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  cardTitle: { ...Typography.displayMd, color: Colors.textPrimary },
  subText: { ...Typography.bodySm, color: Colors.textSecondary },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginVertical: Spacing.xs },
  progressText: { ...Typography.label, color: Colors.brandPrimary },
  sectionTitle: { ...Typography.headingMd, color: Colors.textPrimary, marginBottom: Spacing.xs },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: Radii.md,
    backgroundColor: Colors.bgPrimary,
    borderWidth: 1,
    borderColor: Colors.borderSubtle,
  },
  stepRowActive: { backgroundColor: Colors.brandPrimaryLight, borderColor: Colors.brandPrimary },
  stepTitle: { ...Typography.headingSm, color: Colors.textPrimary },
  stepMeta: { ...Typography.bodySm, color: Colors.textSecondary },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radii.sm,
    backgroundColor: Colors.neutralBg,
  },
  chipActive: { backgroundColor: Colors.brandPrimary },
  chipText: { ...Typography.label, color: Colors.textSecondary },
  chipTextActive: { color: Colors.textInverse },
  rowGap: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.xs },
  rwRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  modalBox: { flex: 1, backgroundColor: Colors.bgPrimary },
  modalContent: { padding: Spacing.xl, gap: Spacing.md },
  modalTitle: { ...Typography.headingLg, color: Colors.textPrimary },
});
