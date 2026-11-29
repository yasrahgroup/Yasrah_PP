import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ScanLookupResponse, WorkCenterResponse } from '@yasrah/api-client';
import { scanRequestSchema } from '@yasrah/validation';
import { cacheRepository } from '../src/database/repositories/cache-repository';
import { queueManager } from '../src/offline-sync/queue/queue-manager';
import { mesApi } from '../src/api/client';
import { useAppStore } from '../src/shared/useAppStore';
import { StatusPill } from '../src/shared/components/StatusPill';
import { AppButton, AppCard, AppInput } from '../src/shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../src/shared/tokens';

function extractQrToken(rawValue: string): string {
  const parts = rawValue.trim().split('/');
  return parts[parts.length - 1] || rawValue.trim();
}

export default function ScanScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);

  const [scannerVisible, setScannerVisible] = useState(false);
  const [cameraPermission, requestPermission] = useCameraPermissions();

  const [qrInput, setQrInput] = useState('');
  const [stationCode, setStationCode] = useState('CUT-01');
  const [lookup, setLookup] = useState<ScanLookupResponse | null>(null);
  const [completedQty, setCompletedQty] = useState('0');
  const [rejectedQty, setRejectedQty] = useState('0');
  const [breakageQty, setBreakageQty] = useState('0');
  const [batchNo, setBatchNo] = useState('');
  const [comments, setComments] = useState('');
  const [busy, setBusy] = useState(false);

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

  const handleOpenScanner = async () => {
    if (!cameraPermission?.granted) {
      const granted = await requestPermission();
      if (!granted.granted) {
        Alert.alert('Camera Permission', 'Camera access is needed to scan Job Card QR codes.');
        return;
      }
    }
    setScannerVisible(true);
  };

  const performLookup = async (rawToken: string) => {
    const token = extractQrToken(rawToken);
    if (!token) {
      Alert.alert('QR Token Required', 'Scan a QR code or paste a Job Card QR token.');
      return;
    }
    setQrInput(token);
    setBusy(true);
    try {
      const res = await mesApi.scans.lookup(token, stationCode);
      setLookup(res.data);
      if (res.data.current_step) {
        setStationCode(res.data.current_step.work_center_code);
        setCompletedQty(String(res.data.current_step.planned_qty));
      }
    } catch (err) {
      Alert.alert('Lookup Failed', err instanceof Error ? err.message : 'Unable to resolve QR token');
    } finally {
      setBusy(false);
    }
  };

  const submitScan = async (action: 'START' | 'CLOSE') => {
    const token = lookup?.qr_token || extractQrToken(qrInput);
    const parsed = scanRequestSchema.safeParse({
      qr_token: token,
      station_code: stationCode,
      action,
      completed_qty: action === 'CLOSE' ? Number(completedQty) : undefined,
      rejected_qty: action === 'CLOSE' ? Number(rejectedQty) : undefined,
      breakage_qty: action === 'CLOSE' ? Number(breakageQty) : undefined,
      batch_no: batchNo || undefined,
      comments: comments || undefined,
    });
    if (!parsed.success) {
      Alert.alert('Validation Error', parsed.error.issues[0]?.message ?? 'Invalid scan inputs');
      return;
    }

    setBusy(true);
    try {
      if (isOnline) {
        await mesApi.scans.submit(parsed.data);
        await queryClient.invalidateQueries({ queryKey: ['workflows'] });
        await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
        Alert.alert('Scan Recorded', `${action} accepted at ${stationCode}`);
        if (lookup?.qr_token) {
          await performLookup(lookup.qr_token);
        }
      } else {
        await queueManager.enqueueOperation({
          operationType: 'SCAN_SUBMIT',
          entityType: 'job_card',
          entityId: lookup?.job_card_id ?? undefined,
          payload: parsed.data as unknown as Record<string, unknown>,
        });
        await refreshSyncStats();
        Alert.alert('Queued Offline', `Scan ${action} queued for automatic sync.`);
      }
    } catch (err) {
      Alert.alert('Scan Rejected', err instanceof Error ? err.message : 'Unable to submit scan');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <AppCard elevated>
        <Text style={styles.title}>QR Job Card Lookup</Text>
        <AppButton
          title="Open Camera QR Scanner"
          variant="secondary"
          size="lg"
          icon={<Ionicons name="qr-code-outline" size={20} color={Colors.textInverse} />}
          onPress={() => void handleOpenScanner()}
        />
        <AppInput
          label="Or Enter QR Token Manually"
          value={qrInput}
          onChangeText={setQrInput}
          autoCapitalize="none"
          placeholder="Paste UUID QR token"
        />
        <AppButton
          title="Lookup Job Card"
          variant="outline"
          loading={busy}
          onPress={() => void performLookup(qrInput)}
        />
      </AppCard>

      {lookup ? (
        <AppCard elevated tone="info">
          <View style={styles.rowBetween}>
            <Text style={styles.title}>{lookup.job_card_no}</Text>
            <StatusPill label={lookup.status} />
          </View>
          <Text style={styles.meta}>
            {lookup.order_no ?? 'Order'} • {lookup.customer_name ?? 'Customer'}
          </Text>
          <Text style={styles.meta}>
            {lookup.product_name ?? 'Product'} • {lookup.dimensions ?? ''} • Qty {lookup.order_quantity}
          </Text>
          {lookup.current_step ? (
            <Text style={styles.stepHighlight}>
              Current Step: {lookup.current_step.sequence}. {lookup.current_step.stage} ({lookup.current_step.work_center_code}) — {lookup.current_step.status}
            </Text>
          ) : null}
          <AppButton
            title="Open Full Workflow"
            variant="ghost"
            size="sm"
            onPress={() => router.push(`/workflows/${lookup.job_card_id}` as Href)}
          />
        </AppCard>
      ) : null}

      <AppCard elevated>
        <Text style={styles.title}>Station Execution ({stationCode})</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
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

        <AppInput label="Completed Qty" keyboardType="number-pad" value={completedQty} onChangeText={setCompletedQty} />
        <AppInput label="Rejected Qty" keyboardType="number-pad" value={rejectedQty} onChangeText={setRejectedQty} />
        <AppInput label="Breakage Qty" keyboardType="number-pad" value={breakageQty} onChangeText={setBreakageQty} />
        <AppInput label="Batch / Furnace No" value={batchNo} onChangeText={setBatchNo} placeholder="Optional batch #" />
        <AppInput label="Comments" multiline value={comments} onChangeText={setComments} placeholder="Optional floor notes" />

        <View style={styles.rowGap}>
          <AppButton title="START Step" variant="primary" loading={busy} onPress={() => void submitScan('START')} style={{ flex: 1 }} />
          <AppButton title="CLOSE Step" variant="success" loading={busy} onPress={() => void submitScan('CLOSE')} style={{ flex: 1 }} />
        </View>
      </AppCard>

      <Modal visible={scannerVisible} animationType="slide">
        <View style={{ flex: 1, backgroundColor: '#000000' }}>
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={(event) => {
              setScannerVisible(false);
              void performLookup(event.data);
            }}
          />
          <View style={styles.camFooter}>
            <AppButton title="Cancel Scanner" variant="danger" onPress={() => setScannerVisible(false)} />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  title: { ...Typography.headingMd, color: Colors.textPrimary },
  meta: { ...Typography.bodySm, color: Colors.textSecondary },
  stepHighlight: { ...Typography.label, color: Colors.brandPrimary, marginTop: Spacing.xs },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chipRow: { gap: Spacing.sm, paddingVertical: Spacing.xs },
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
  camFooter: { position: 'absolute', bottom: 40, left: 24, right: 24 },
});
