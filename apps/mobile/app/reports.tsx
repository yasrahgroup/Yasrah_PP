import React, { useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import type { ProductionSummaryResponse, ScanEventResponse } from '@yasrah/api-client';
import { mesApi } from '../src/api/client';
import { StatusPill } from '../src/shared/components/StatusPill';
import { AppCard, EmptyState, FilterChips, ProgressBar } from '../src/shared/components/ui';
import { Colors, Spacing, Typography } from '../src/shared/tokens';

const TABS = [
  { value: 'SUMMARY', label: 'Production Summary' },
  { value: 'AUDIT', label: 'Scan Audit Log' },
];

export default function ReportsScreen() {
  const [tab, setTab] = useState('SUMMARY');

  const summaryQuery = useQuery<ProductionSummaryResponse>({
    queryKey: ['reports-summary'],
    enabled: tab === 'SUMMARY',
    queryFn: async () => {
      const res = await mesApi.reports.getProductionSummary();
      return res.data;
    },
  });

  const auditQuery = useQuery<ScanEventResponse[]>({
    queryKey: ['reports-audit'],
    enabled: tab === 'AUDIT',
    queryFn: async () => {
      const res = await mesApi.scans.audit({ limit: 50 });
      return res.data;
    },
  });

  return (
    <View style={styles.container}>
      <View style={styles.filterBar}>
        <FilterChips options={TABS} selected={tab} onSelect={setTab} />
      </View>

      {tab === 'SUMMARY' ? (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={summaryQuery.isFetching} onRefresh={() => void summaryQuery.refetch()} />
          }
        >
          <View style={styles.kpiRow}>
            <AppCard style={styles.kpiCard}>
              <Text style={styles.kpiValue}>{summaryQuery.data?.total_orders ?? 0}</Text>
              <Text style={styles.kpiLabel}>Total Orders</Text>
            </AppCard>
            <AppCard style={styles.kpiCard}>
              <Text style={styles.kpiValue}>{summaryQuery.data?.in_production ?? 0}</Text>
              <Text style={styles.kpiLabel}>In Production</Text>
            </AppCard>
            <AppCard style={styles.kpiCard}>
              <Text style={styles.kpiValue}>{summaryQuery.data?.completed ?? 0}</Text>
              <Text style={styles.kpiLabel}>Completed</Text>
            </AppCard>
            <AppCard style={styles.kpiCard}>
              <Text style={[styles.kpiValue, { color: Colors.dangerText }]}>{summaryQuery.data?.overdue ?? 0}</Text>
              <Text style={styles.kpiLabel}>Overdue</Text>
            </AppCard>
          </View>

          {(summaryQuery.data?.orders ?? []).length === 0 ? (
            <EmptyState icon="bar-chart-outline" title="No Summary Data" description="Pull down to refresh production summary." />
          ) : (
            (summaryQuery.data?.orders ?? []).map((ord) => (
              <AppCard key={ord.id} elevated>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>{ord.order_no}</Text>
                  <StatusPill label={ord.status} />
                </View>
                <Text style={styles.meta}>
                  {ord.customer_name} • {ord.product_name} • Qty {ord.quantity}
                </Text>
                <View style={styles.progressRow}>
                  <View style={{ flex: 1 }}>
                    <ProgressBar progressPct={ord.progress_pct} />
                  </View>
                  <Text style={styles.progressPct}>{ord.progress_pct}%</Text>
                </View>
              </AppCard>
            ))
          )}
        </ScrollView>
      ) : (
        <ScrollView
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl refreshing={auditQuery.isFetching} onRefresh={() => void auditQuery.refetch()} />
          }
        >
          {(auditQuery.data ?? []).length === 0 ? (
            <EmptyState icon="list-outline" title="No Scan Events" description="Station scan audit events will appear here." />
          ) : (
            (auditQuery.data ?? []).map((ev) => (
              <AppCard key={ev.id} elevated>
                <View style={styles.rowBetween}>
                  <Text style={styles.title}>
                    {ev.job_card_no ?? 'Job Card'} • {ev.action}
                  </Text>
                  <StatusPill label={ev.accepted ? 'ACCEPTED' : 'REJECTED'} tone={ev.accepted ? 'success' : 'danger'} />
                </View>
                <Text style={styles.meta}>
                  Station: {ev.work_center_code ?? ev.stage ?? 'N/A'} • Operator: {ev.operator_name ?? 'N/A'}
                </Text>
                <Text style={styles.timeText}>{new Date(ev.scanned_at).toLocaleString()}</Text>
                {ev.reason ? <Text style={styles.reason}>{ev.reason}</Text> : null}
              </AppCard>
            ))
          )}
        </ScrollView>
      )}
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
  content: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  kpiRow: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  kpiCard: { width: '48%', alignItems: 'flex-start' },
  kpiValue: { ...Typography.displayMd, color: Colors.textPrimary },
  kpiLabel: { ...Typography.caption, color: Colors.textSecondary },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { ...Typography.headingSm, color: Colors.textPrimary },
  meta: { ...Typography.bodySm, color: Colors.textSecondary },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.xs },
  progressPct: { ...Typography.label, color: Colors.brandPrimary },
  timeText: { ...Typography.caption, color: Colors.textMuted },
  reason: { ...Typography.caption, color: Colors.dangerText },
});
