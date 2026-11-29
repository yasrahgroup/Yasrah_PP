import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { WorkflowSummaryItem } from '@yasrah/api-client';
import { cacheRepository } from '../../../database/repositories/cache-repository';
import { mesApi } from '../../../api/client';
import { useAppStore } from '../../../shared/useAppStore';
import { StatusPill } from '../../../shared/components/StatusPill';
import { AppButton, AppCard, EmptyState, FilterChips, ProgressBar } from '../../../shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../../../shared/tokens';

const STAGE_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'CUTTING', label: 'Cutting' },
  { value: 'GRINDING', label: 'Grinding' },
  { value: 'TEMPERING', label: 'Tempering' },
  { value: 'ASSEMBLY', label: 'Assembly' },
  { value: 'QC', label: 'QC' },
  { value: 'PACKING', label: 'Packing' },
];

export function WorkflowsScreen() {
  const router = useRouter();
  const isOnline = useAppStore((s) => s.isOnline);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('ALL');

  const workflowsQuery = useQuery<WorkflowSummaryItem[]>({
    queryKey: ['workflows'],
    queryFn: async () => {
      if (isOnline) {
        try {
          const res = await mesApi.workflows.list();
          await cacheRepository.bulkUpsert(
            res.data.map((w) => ({
              entityType: 'workflow',
              entityId: w.job_card_id,
              record: w as unknown as Record<string, unknown>,
              version: w.version,
              updatedAt: w.created_at,
            }))
          );
          return res.data;
        } catch {
          // Offline fallback
        }
      }
      return cacheRepository.listByType<WorkflowSummaryItem>('workflow');
    },
  });

  const filtered = useMemo(() => {
    const items = workflowsQuery.data ?? [];
    return items.filter((wf) => {
      if (stageFilter !== 'ALL' && wf.current_stage !== stageFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          wf.job_card_no.toLowerCase().includes(q) ||
          (wf.order_no ?? '').toLowerCase().includes(q) ||
          (wf.customer_name ?? '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [workflowsQuery.data, stageFilter, search]);

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search job card #, order, customer..."
            placeholderTextColor={Colors.textDisabled}
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <AppButton
          title="Scan QR"
          variant="secondary"
          size="sm"
          icon={<Ionicons name="qr-code-outline" size={16} color={Colors.textInverse} />}
          onPress={() => router.push('/scan' as Href)}
        />
      </View>

      <View style={styles.filterBar}>
        <FilterChips options={STAGE_FILTERS} selected={stageFilter} onSelect={setStageFilter} />
      </View>

      <FlatList
        contentContainerStyle={styles.list}
        data={filtered}
        keyExtractor={(item) => item.job_card_id}
        refreshControl={
          <RefreshControl refreshing={workflowsQuery.isFetching} onRefresh={() => void workflowsQuery.refetch()} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="git-branch-outline"
            title="No Job Card Workflows"
            description="Scan a Job Card QR code or release an order to start tracking floor progress."
            actionLabel="Open QR Scanner"
            onAction={() => router.push('/scan' as Href)}
          />
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/workflows/${item.job_card_id}` as Href)}
          >
            <AppCard elevated>
              <View style={styles.rowBetween}>
                <Text style={styles.title}>{item.job_card_no}</Text>
                <StatusPill label={item.current_stage} />
              </View>
              <Text style={styles.sub}>
                {item.order_no ?? 'Order'} • {item.customer_name ?? 'Customer'} • {item.product_name ?? 'Glass'}
              </Text>
              <View style={styles.progressRow}>
                <View style={{ flex: 1 }}>
                  <ProgressBar progressPct={item.progress_pct} />
                </View>
                <Text style={styles.progressPct}>{item.progress_pct}%</Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={styles.meta}>Qty {item.quantity} • Packable {item.packable_balance}</Text>
                {item.pending_rework_count > 0 ? (
                  <StatusPill label={`${item.pending_rework_count} Rework`} tone="warning" />
                ) : (
                  <StatusPill label={item.status} />
                )}
              </View>
            </AppCard>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.bgPrimary },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    gap: Spacing.sm,
    backgroundColor: Colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderSubtle,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.xs,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    borderRadius: Radii.md,
    paddingHorizontal: Spacing.sm + 2,
    backgroundColor: Colors.bgPrimary,
    minHeight: 40,
  },
  searchInput: { flex: 1, ...Typography.bodyMd, color: Colors.textPrimary, paddingVertical: 6 },
  filterBar: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderDefault,
  },
  list: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  title: { ...Typography.headingMd, color: Colors.textPrimary },
  sub: { ...Typography.bodySm, color: Colors.textSecondary },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginVertical: Spacing.xs },
  progressPct: { ...Typography.label, color: Colors.brandPrimary, minWidth: 38, textAlign: 'right' },
  meta: { ...Typography.caption, color: Colors.textMuted },
});
