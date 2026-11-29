import React from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ProductionOrderResponse } from '@yasrah/api-client';
import { cacheRepository } from '../../src/database/repositories/cache-repository';
import { queueManager } from '../../src/offline-sync/queue/queue-manager';
import { canManageOrders } from '../../src/platform/authorization/role-access';
import { mesApi } from '../../src/api/client';
import { useAppStore } from '../../src/shared/useAppStore';
import { StatusPill } from '../../src/shared/components/StatusPill';
import { AppButton, AppCard, EmptyState } from '../../src/shared/components/ui';
import { Colors, Spacing, Typography } from '../../src/shared/tokens';

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);
  const canEdit = canManageOrders(user?.role);

  const { data: order, isLoading } = useQuery<ProductionOrderResponse | null>({
    queryKey: ['order-detail', id],
    enabled: Boolean(id),
    queryFn: async () => {
      if (!id) return null;
      if (isOnline) {
        try {
          const res = await mesApi.records.get(id);
          await cacheRepository.upsert({
            entityType: 'production_order',
            entityId: res.data.id,
            record: res.data as unknown as Record<string, unknown>,
            version: res.data.version,
          });
          return res.data;
        } catch {
          // Offline fallback
        }
      }
      return cacheRepository.getById<ProductionOrderResponse>('production_order', id);
    },
  });

  const handleGenerateJobCard = async () => {
    if (!order) return;
    try {
      if (isOnline) {
        const jc = await mesApi.orders.generateJobCard(order.id);
        Alert.alert('Job Card Created', `Job Card ${jc.data.job_card_no} is ready for production.`);
      } else {
        await queueManager.enqueueOperation({
          operationType: 'GENERATE_JOB_CARD',
          entityType: 'production_order',
          entityId: order.id,
          expectedVersion: order.version,
          payload: { production_order_id: order.id },
        });
        await refreshSyncStats();
        Alert.alert('Queued Offline', 'Job Card generation queued for sync.');
      }
      await queryClient.invalidateQueries({ queryKey: ['order-detail', id] });
      await queryClient.invalidateQueries({ queryKey: ['records'] });
      await queryClient.invalidateQueries({ queryKey: ['workflows'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to generate Job Card');
    }
  };

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.brandPrimary} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.container}>
        <EmptyState
          icon="document-text-outline"
          title="Order Not Found"
          description="This production order could not be loaded."
          actionLabel="Go Back"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AppCard elevated>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.orderNo}>{order.order_no}</Text>
            <Text style={styles.customer}>{order.customer_name ?? 'Customer'}</Text>
          </View>
          <StatusPill label={order.status} />
        </View>
        {order.project_name ? <Text style={styles.sub}>Project: {order.project_name}</Text> : null}
        <Text style={styles.sub}>Version v{order.version} • Created {new Date(order.created_at).toLocaleDateString()}</Text>
      </AppCard>

      <AppCard elevated>
        <Text style={styles.sectionTitle}>Glass & Dimension Specifications</Text>
        <DetailRow label="Product" value={order.product_name ?? order.product_code ?? order.product_id} />
        <DetailRow label="Glass Spec" value={order.glass_spec} />
        <DetailRow label="Dimensions" value={`${order.width_mm} × ${order.height_mm} mm`} />
        <DetailRow label="Quantity" value={`${order.quantity} units`} />
        <DetailRow label="Total Area" value={`${order.area_m2} m²`} />
        <DetailRow label="Delivery Date" value={order.delivery_date} />
        {order.drawing_ref ? <DetailRow label="Drawing Ref" value={order.drawing_ref} /> : null}
        {order.instructions ? <DetailRow label="Instructions" value={order.instructions} /> : null}
      </AppCard>

      <AppCard elevated>
        <Text style={styles.sectionTitle}>Related Job Card</Text>
        {order.job_card_id ? (
          <Pressable
            accessibilityRole="button"
            style={styles.jcLink}
            onPress={() => router.push(`/workflows/${order.job_card_id}` as Href)}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.jcTitle}>{order.job_card_no ?? 'Open Job Card'}</Text>
              <Text style={styles.sub}>Tap to view routing sequence, QC & packing</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={Colors.brandPrimary} />
          </Pressable>
        ) : (
          <Text style={styles.sub}>No Job Card has been released for this order yet.</Text>
        )}
      </AppCard>

      {canEdit ? (
        <View style={styles.actions}>
          <AppButton
            title="Edit Order"
            variant="outline"
            onPress={() => router.push(`/orders/form?id=${order.id}` as Href)}
            style={{ flex: 1 }}
          />
          {!order.job_card_id ? (
            <AppButton
              title="Release Job Card"
              variant="primary"
              onPress={() => void handleGenerateJobCard()}
              style={{ flex: 1 }}
            />
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.bgPrimary },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  orderNo: { ...Typography.displayMd, color: Colors.textPrimary },
  customer: { ...Typography.headingSm, color: Colors.brandPrimary, marginTop: 2 },
  sub: { ...Typography.bodySm, color: Colors.textSecondary },
  sectionTitle: { ...Typography.headingMd, color: Colors.textPrimary, marginBottom: Spacing.xs },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
    paddingVertical: Spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  detailLabel: { ...Typography.bodySm, color: Colors.textSecondary, flex: 1 },
  detailValue: { ...Typography.label, color: Colors.textPrimary, flex: 1.4, textAlign: 'right' },
  jcLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  jcTitle: { ...Typography.headingSm, color: Colors.brandPrimary },
  actions: { flexDirection: 'row', gap: Spacing.sm },
});
