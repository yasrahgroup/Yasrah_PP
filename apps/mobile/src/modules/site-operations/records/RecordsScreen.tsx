import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type { ProductionOrderResponse } from '@yasrah/api-client';
import { cacheRepository } from '../../../database/repositories/cache-repository';
import { draftManager, type ParsedDraft } from '../../../offline-sync/queue/draft-manager';
import { queueManager } from '../../../offline-sync/queue/queue-manager';
import { canManageOrders } from '../../../platform/authorization/role-access';
import { mesApi } from '../../../api/client';
import { useAppStore } from '../../../shared/useAppStore';
import { StatusPill } from '../../../shared/components/StatusPill';
import { AppButton, AppCard, EmptyState, FilterChips } from '../../../shared/components/ui';
import { Colors, Radii, Shadows, Spacing, Typography } from '../../../shared/tokens';

const STATUS_FILTERS = [
  { value: 'ALL', label: 'All' },
  { value: 'DRAFT', label: 'Draft' },
  { value: 'READY_FOR_JOB_CARD', label: 'Ready' },
  { value: 'IN_PRODUCTION', label: 'In Production' },
  { value: 'COMPLETED', label: 'Completed' },
];

type SortKey = 'newest' | 'delivery' | 'order_no';

export function RecordsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);
  const refreshSyncStats = useAppStore((s) => s.refreshSyncStats);
  const canEdit = canManageOrders(user?.role);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<ParsedDraft<Record<string, unknown>>[]>([]);

  const loadDrafts = async () => {
    const found = await draftManager.listDrafts<Record<string, unknown>>('production_order');
    setDrafts(found);
  };

  useEffect(() => {
    void loadDrafts();
  }, []);

  const ordersQuery = useQuery<{ items: ProductionOrderResponse[]; totalPages: number }>({
    queryKey: ['records', statusFilter, search, page],
    queryFn: async () => {
      const apiStatus = statusFilter === 'ALL' ? undefined : statusFilter;
      if (isOnline) {
        try {
          const res = await mesApi.records.list({
            status: apiStatus,
            search: search.trim() || undefined,
            page,
            page_size: 20,
          });
          await cacheRepository.bulkUpsert(
            res.data.items.map((o) => ({
              entityType: 'production_order',
              entityId: o.id,
              record: o as unknown as Record<string, unknown>,
              version: o.version,
              updatedAt: o.created_at,
            }))
          );
          return { items: res.data.items, totalPages: Math.max(1, res.data.total_pages) };
        } catch {
          // Offline fallback
        }
      }
      const cached = await cacheRepository.listByType<ProductionOrderResponse>('production_order');
      const filtered = cached.filter((o) => {
        if (apiStatus && o.status !== apiStatus) return false;
        if (search.trim()) {
          const q = search.trim().toLowerCase();
          return (
            o.order_no.toLowerCase().includes(q) ||
            (o.customer_name ?? '').toLowerCase().includes(q) ||
            o.glass_spec.toLowerCase().includes(q)
          );
        }
        return true;
      });
      return { items: filtered, totalPages: 1 };
    },
  });

  const sortedItems = useMemo(() => {
    const list = [...(ordersQuery.data?.items ?? [])];
    if (sortBy === 'delivery') {
      list.sort((a, b) => a.delivery_date.localeCompare(b.delivery_date));
    } else if (sortBy === 'order_no') {
      list.sort((a, b) => a.order_no.localeCompare(b.order_no));
    } else {
      list.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    return list;
  }, [ordersQuery.data?.items, sortBy]);

  const cycleSort = () => {
    setSortBy((prev) => (prev === 'newest' ? 'delivery' : prev === 'delivery' ? 'order_no' : 'newest'));
  };

  const handleGenerateJobCard = async (order: ProductionOrderResponse) => {
    try {
      if (isOnline) {
        const jc = await mesApi.orders.generateJobCard(order.id);
        Alert.alert('Job Card Ready', `Job Card ${jc.data.job_card_no} generated.`);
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
      await queryClient.invalidateQueries({ queryKey: ['records'] });
      await queryClient.invalidateQueries({ queryKey: ['workflows'] });
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to generate job card');
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search order #, customer, spec..."
            placeholderTextColor={Colors.textDisabled}
            value={search}
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
          />
        </View>
        <Pressable accessibilityRole="button" style={styles.sortBtn} onPress={cycleSort}>
          <Ionicons name="swap-vertical-outline" size={16} color={Colors.textPrimary} />
          <Text style={styles.sortText}>
            {sortBy === 'newest' ? 'Newest' : sortBy === 'delivery' ? 'Due' : 'Order #'}
          </Text>
        </Pressable>
        {canEdit ? (
          <AppButton
            title="+ Order"
            size="sm"
            onPress={() => router.push('/orders/form' as Href)}
          />
        ) : null}
      </View>

      <View style={styles.filterBar}>
        <FilterChips
          options={STATUS_FILTERS}
          selected={statusFilter}
          onSelect={(val) => {
            setStatusFilter(val);
            setPage(1);
          }}
        />
      </View>

      {drafts.length > 0 ? (
        <View style={styles.draftBanner}>
          <Text style={styles.draftTitle}>Offline Drafts ({drafts.length})</Text>
          {drafts.map((d) => (
            <View key={d.draftId} style={styles.draftRow}>
              <Pressable
                style={{ flex: 1 }}
                onPress={() => router.push(`/orders/form?draftId=${encodeURIComponent(d.draftId)}` as Href)}
              >
                <Text style={styles.draftLink}>
                  Resume • {String(d.data.glass_spec ?? 'Order')} ({new Date(d.updatedAt).toLocaleTimeString()})
                </Text>
              </Pressable>
              <Pressable onPress={() => void draftManager.discardDraft(d.draftId).then(loadDrafts)}>
                <Text style={styles.discardText}>Discard</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <FlatList
        contentContainerStyle={styles.list}
        data={sortedItems}
        keyExtractor={(item) => item.id}
        refreshControl={
          <RefreshControl refreshing={ordersQuery.isFetching} onRefresh={() => void ordersQuery.refetch()} />
        }
        ListEmptyComponent={
          <EmptyState
            icon="document-text-outline"
            title="No Production Orders"
            description="Adjust your search or status filter, or create a new order."
            actionLabel={canEdit ? 'Create Order' : undefined}
            onAction={canEdit ? () => router.push('/orders/form' as Href) : undefined}
          />
        }
        ListFooterComponent={
          (ordersQuery.data?.totalPages ?? 1) > 1 ? (
            <View style={styles.pager}>
              <AppButton
                title="Prev"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onPress={() => setPage((p) => Math.max(1, p - 1))}
              />
              <Text style={styles.pageLabel}>
                Page {page} / {ordersQuery.data?.totalPages ?? 1}
              </Text>
              <AppButton
                title="Next"
                variant="outline"
                size="sm"
                disabled={page >= (ordersQuery.data?.totalPages ?? 1)}
                onPress={() => setPage((p) => p + 1)}
              />
            </View>
          ) : null
        }
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push(`/orders/${item.id}` as Href)}
          >
            <AppCard elevated>
              <View style={styles.rowBetween}>
                <Text style={styles.orderNo}>{item.order_no}</Text>
                <StatusPill label={item.status} />
              </View>
              <Text style={styles.meta}>
                {item.customer_name ?? 'Customer'} • {item.product_name ?? 'Glass'}
              </Text>
              <Text style={styles.spec}>
                {item.glass_spec} • {item.width_mm}×{item.height_mm} mm • Qty {item.quantity} ({item.area_m2} m²)
              </Text>
              <View style={styles.rowBetween}>
                <Text style={styles.due}>Due: {item.delivery_date} • v{item.version}</Text>
                {item.job_card_no ? (
                  <Text style={styles.jcTag}>JC: {item.job_card_no}</Text>
                ) : canEdit ? (
                  <Pressable
                    style={styles.releaseBtn}
                    onPress={(e) => {
                      e.stopPropagation();
                      void handleGenerateJobCard(item);
                    }}
                  >
                    <Text style={styles.releaseText}>Release JC</Text>
                  </Pressable>
                ) : null}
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
  searchInput: {
    flex: 1,
    ...Typography.bodyMd,
    color: Colors.textPrimary,
    paddingVertical: 6,
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm + 2,
    minHeight: 38,
    borderRadius: Radii.md,
    backgroundColor: Colors.neutralBg,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
  },
  sortText: { ...Typography.caption, fontWeight: '700', color: Colors.textPrimary },
  filterBar: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderDefault,
  },
  draftBanner: {
    backgroundColor: Colors.warningBg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.warningBorder,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    gap: Spacing.xs,
  },
  draftTitle: { ...Typography.label, color: Colors.warningText },
  draftRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  draftLink: { ...Typography.bodySm, color: Colors.brandPrimaryText, fontWeight: '600' },
  discardText: { ...Typography.bodySm, color: Colors.dangerText, fontWeight: '700' },
  list: { padding: Spacing.md, gap: Spacing.md, paddingBottom: Spacing.xxxl },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: Spacing.sm },
  orderNo: { ...Typography.headingMd, color: Colors.textPrimary },
  meta: { ...Typography.bodyMd, fontWeight: '600', color: Colors.textPrimary },
  spec: { ...Typography.bodySm, color: Colors.textSecondary },
  due: { ...Typography.caption, color: Colors.textMuted },
  jcTag: { ...Typography.label, color: Colors.successText },
  releaseBtn: {
    backgroundColor: Colors.brandPrimary,
    paddingHorizontal: Spacing.sm + 2,
    paddingVertical: 6,
    borderRadius: Radii.sm,
    ...Shadows.card,
  },
  releaseText: { ...Typography.caption, fontWeight: '700', color: Colors.textInverse },
  pager: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Spacing.md },
  pageLabel: { ...Typography.bodySm, color: Colors.textSecondary },
});
