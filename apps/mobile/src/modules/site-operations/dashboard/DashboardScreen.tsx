import React from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { DashboardResponse, ProductionOrderResponse, WorkflowSummaryItem } from '@yasrah/api-client';
import { cacheRepository } from '../../../database/repositories/cache-repository';
import {
  canAccessInventory,
  canManageOperations,
  canManageOrders,
  canPerformPacking,
  canPerformQc,
} from '../../../platform/authorization/role-access';
import { mesApi } from '../../../api/client';
import { useAppStore } from '../../../shared/useAppStore';
import { StatusPill } from '../../../shared/components/StatusPill';
import { AppCard, EmptyState, ProgressBar, SectionHeader } from '../../../shared/components/ui';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../../shared/tokens';

export function DashboardScreen() {
  const router = useRouter();
  const isOnline = useAppStore((s) => s.isOnline);
  const user = useAppStore((s) => s.user);
  const setUnreadNotifications = useAppStore((s) => s.setUnreadNotifications);

  const { data, isFetching, refetch, error } = useQuery<DashboardResponse>({
    queryKey: ['dashboard'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.dashboard.get();
          setUnreadNotifications(res.data.unread_notifications);
          return res.data;
        } catch {
          // Fall back to SQLite cached records below
        }
      }
      const [orders, workflows] = await Promise.all([
        cacheRepository.listByType<ProductionOrderResponse>('production_order'),
        cacheRepository.listByType<WorkflowSummaryItem>('workflow'),
      ]);
      const inProd = orders.filter((o) => o.status === 'IN_PRODUCTION').length;
      const completed = orders.filter((o) => o.status === 'COMPLETED').length;
      const today = new Date().toISOString().slice(0, 10);
      const overdue = orders.filter((o) => o.delivery_date < today && o.status !== 'COMPLETED').length;
      return {
        total_orders: orders.length,
        in_production: inProd,
        completed,
        overdue,
        open_job_cards: workflows.filter((w) => w.status !== 'LOCKED' && w.status !== 'COMPLETED').length,
        pending_approvals: workflows.reduce((acc, w) => acc + (w.pending_rework_count || 0), 0),
        unread_notifications: 0,
        recent_records: orders.slice(0, 10),
        active_workflows: workflows.slice(0, 10),
      };
    },
  });

  const quickActions: Array<{ id: string; label: string; icon: string; route: string; color: string }> = [
    { id: 'scan', label: 'Scan QR', icon: 'qr-code-outline', route: '/scan', color: Colors.brandPrimary },
  ];
  if (canManageOrders(user?.role)) {
    quickActions.push({ id: 'new-order', label: 'New Order', icon: 'add-circle-outline', route: '/orders/form', color: Colors.infoText });
  }
  if (canPerformQc(user?.role)) {
    quickActions.push({ id: 'qc', label: 'QC & Rework', icon: 'shield-checkmark-outline', route: '/qc', color: Colors.warningText });
  }
  if (canPerformPacking(user?.role)) {
    quickActions.push({ id: 'packing', label: 'Pack Batch', icon: 'cube-outline', route: '/packing', color: Colors.successText });
  }
  if (canAccessInventory(user?.role)) {
    quickActions.push({ id: 'inventory', label: 'Stock', icon: 'layers-outline', route: '/inventory', color: Colors.navyBgActive });
  }
  if (canManageOperations(user?.role)) {
    quickActions.push({ id: 'handover', label: 'Handover', icon: 'swap-horizontal-outline', route: '/operations/handovers', color: Colors.textSecondary });
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={isFetching} onRefresh={() => void refetch()} />}
    >
      <View style={styles.welcomeCard}>
        <View style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>Welcome back, {user?.full_name ?? user?.username}</Text>
            <Text style={styles.roleText}>
              {user?.role ?? 'OPERATOR'} • {data?.unread_notifications ?? 0} unread alerts
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            style={styles.notifBadgeBtn}
            onPress={() => router.push('/(tabs)/notifications')}
          >
            <Ionicons name="notifications-outline" size={20} color={Colors.navyTextPrimary} />
          </Pressable>
        </View>
      </View>

      {error ? (
        <AppCard tone="warning" style={styles.errorBanner}>
          <Text style={styles.errorText}>Showing cached SQLite data. Pull down to retry.</Text>
        </AppCard>
      ) : null}

      <SectionHeader title="Quick Actions" />
      <View style={styles.quickGrid}>
        {quickActions.map((qa) => (
          <Pressable
            key={qa.id}
            accessibilityRole="button"
            style={({ pressed }) => [styles.quickBtn, pressed && { opacity: 0.85 }]}
            onPress={() => router.push(qa.route as Href)}
          >
            <View style={[styles.quickIcon, { backgroundColor: `${qa.color}18` }]}>
              <Ionicons name={qa.icon as keyof typeof Ionicons.glyphMap} size={22} color={qa.color} />
            </View>
            <Text style={styles.quickLabel} numberOfLines={1}>{qa.label}</Text>
          </Pressable>
        ))}
      </View>

      <SectionHeader title="Business Summary" />
      <View style={styles.kpiGrid}>
        <KpiCard label="Total Orders" value={data?.total_orders ?? 0} color={Colors.brandPrimary} />
        <KpiCard label="In Production" value={data?.in_production ?? 0} color={Colors.infoText} />
        <KpiCard label="Open Job Cards" value={data?.open_job_cards ?? 0} color={Colors.navyBgActive} />
        <KpiCard label="Overdue" value={data?.overdue ?? 0} color={Colors.dangerText} />
        <KpiCard label="Pending QC/Rework" value={data?.pending_approvals ?? 0} color={Colors.warningText} />
        <KpiCard label="Completed" value={data?.completed ?? 0} color={Colors.successText} />
      </View>

      <SectionHeader
        title="Assigned & Active Workflows"
        actionLabel="View All"
        onAction={() => router.push('/(tabs)/workflows')}
      />

      {(data?.active_workflows ?? []).length === 0 ? (
        <EmptyState
          icon="git-branch-outline"
          title="No Active Workflows"
          description="Scan a Job Card QR code or release an order to start production."
          actionLabel="Scan QR"
          onAction={() => router.push('/scan' as Href)}
        />
      ) : (
        (data?.active_workflows ?? []).slice(0, 5).map((wf) => (
          <Pressable
            key={wf.job_card_id}
            accessibilityRole="button"
            onPress={() => router.push(`/workflows/${wf.job_card_id}` as Href)}
          >
            <AppCard elevated>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{wf.job_card_no}</Text>
                <StatusPill label={wf.current_stage} />
              </View>
              <Text style={styles.cardSub}>
                {wf.order_no ?? 'Order'} • {wf.customer_name ?? 'Customer'} • Qty {wf.quantity}
              </Text>
              <View style={styles.progressRow}>
                <View style={{ flex: 1 }}>
                  <ProgressBar progressPct={wf.progress_pct} />
                </View>
                <Text style={styles.progressText}>{wf.progress_pct}%</Text>
              </View>
            </AppCard>
          </Pressable>
        ))
      )}

      {(data?.recent_records ?? []).length > 0 ? (
        <>
          <SectionHeader
            title="Recent Production Orders"
            actionLabel="All Orders"
            onAction={() => router.push('/(tabs)/records')}
          />
          {(data?.recent_records ?? []).slice(0, 4).map((ord) => (
            <Pressable
              key={ord.id}
              accessibilityRole="button"
              onPress={() => router.push(`/orders/${ord.id}` as Href)}
            >
              <AppCard>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{ord.order_no}</Text>
                  <StatusPill label={ord.status} />
                </View>
                <Text style={styles.cardSub}>
                  {ord.customer_name ?? 'Customer'} • {ord.glass_spec} • Qty {ord.quantity}
                </Text>
              </AppCard>
            </Pressable>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

function KpiCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={[styles.kpiCard, { borderLeftColor: color }]}>
      <Text style={styles.kpiValue}>{value}</Text>
      <Text style={styles.kpiLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  content: { padding: Spacing.lg, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  welcomeCard: {
    backgroundColor: Colors.navyBg,
    padding: Spacing.lg,
    borderRadius: Radii.lg,
    gap: Spacing.xs,
    ...Shadows.card,
  },
  greeting: { ...Typography.headingLg, color: Colors.navyTextPrimary },
  roleText: { ...Typography.bodySm, color: Colors.navyTextSecondary, marginTop: 2 },
  notifBadgeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.navyBgHover,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: { backgroundColor: Colors.warningBg, padding: Spacing.md },
  errorText: { ...Typography.bodySm, color: Colors.warningText },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  quickBtn: {
    width: '31%',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    alignItems: 'center',
    gap: Spacing.xs,
    minHeight: 78,
    justifyContent: 'center',
    ...Shadows.card,
  },
  quickIcon: {
    width: 38,
    height: 38,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { ...Typography.caption, fontWeight: '700', color: Colors.textPrimary, textAlign: 'center' },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm + 2 },
  kpiCard: {
    width: '48%',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderLeftWidth: 4,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    ...Shadows.card,
  },
  kpiValue: { ...Typography.displayMd, color: Colors.textPrimary },
  kpiLabel: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  cardTitle: { ...Typography.headingSm, color: Colors.textPrimary },
  cardSub: { ...Typography.bodySm, color: Colors.textSecondary },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.xs },
  progressText: { ...Typography.label, color: Colors.brandPrimary, minWidth: 38, textAlign: 'right' },
});
