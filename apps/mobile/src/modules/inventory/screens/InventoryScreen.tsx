import React, { useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import type { CuttingPatternResponse, StockAvailabilityItem } from '@yasrah/api-client';
import { StatusPill } from '../../../shared/components/StatusPill';
import { AppButton, AppCard, EmptyState, FilterChips } from '../../../shared/components/ui';
import { Colors, Radii, Spacing, Typography } from '../../../shared/tokens';
import { useAppStore } from '../../../shared/useAppStore';
import { inventoryApi } from '../api/inventoryApi';
import { StockMovementModal } from '../components/StockMovementModal';
import { useInventorySync } from '../hooks/useInventorySync';
import { canManageInventory, canViewInventory } from '../permissions/inventoryPermissions';
import { DEFAULT_TENANT_ID, inventoryLocalRepository } from '../repositories/inventoryLocalRepository';
import type { InventoryMovementType } from '../types/inventory.types';

const TABS = [
  { value: 'STOCK', label: 'Stock Availability' },
  { value: 'LOW', label: 'Low Stock' },
  { value: 'PATTERNS', label: 'Cutting Patterns' },
];

export function InventoryScreen() {
  const queryClient = useQueryClient();
  const user = useAppStore((s) => s.user);
  const isOnline = useAppStore((s) => s.isOnline);

  const canView = canViewInventory(user?.role);
  const canManage = canManageInventory(user?.role);

  const [tab, setTab] = useState('STOCK');
  const [search, setSearch] = useState('');
  const [moveTarget, setMoveTarget] = useState<StockAvailabilityItem | null>(null);

  const { pendingCount, isSyncing, lastError, queueOfflineMovement, syncNow } = useInventorySync(
    user?.role,
    DEFAULT_TENANT_ID
  );

  const stockQuery = useQuery<StockAvailabilityItem[]>({
    queryKey: ['inventory-stock', tab],
    enabled: canView && tab !== 'PATTERNS',
    queryFn: async () => {
      try {
        const items = await inventoryApi.getStockAvailability(tab === 'LOW');
        await inventoryLocalRepository.cacheStock(DEFAULT_TENANT_ID, items);
        return items;
      } catch (err) {
        const cached = await inventoryLocalRepository.listCachedStock(DEFAULT_TENANT_ID);
        if (cached.length > 0) {
          return cached.map((c) => ({
            material_id: c.material_id,
            material_code: c.material_code,
            material_name: c.material_name,
            total_on_hand: c.available_qty,
            total_reserved: c.reorder_level,
            total_available: c.available_qty,
            unit_of_measure: c.unit_of_measure,
            low_stock: c.low_stock === 1,
            reorder_needed: c.low_stock === 1,
            stock_entries: [],
          }));
        }
        throw err;
      }
    },
  });

  const patternsQuery = useQuery<CuttingPatternResponse[]>({
    queryKey: ['cutting-patterns', search],
    enabled: canView && tab === 'PATTERNS',
    queryFn: () => inventoryApi.listCuttingPatterns(search),
  });

  const filteredStock = useMemo(() => {
    const items = stockQuery.data ?? [];
    if (!search.trim()) return items;
    const q = search.trim().toLowerCase();
    return items.filter(
      (i) => i.material_code.toLowerCase().includes(q) || i.material_name.toLowerCase().includes(q)
    );
  }, [stockQuery.data, search]);

  if (!canView) {
    return (
      <View style={styles.centered}>
        <EmptyState title="Access Restricted" description="Your role does not have permission to view inventory." />
      </View>
    );
  }

  const handleMovementSubmit = async (payload: {
    materialId: string;
    movementType: InventoryMovementType;
    quantity: number;
    referenceNo?: string;
    notes?: string;
  }) => {
    try {
      if (isOnline) {
        await inventoryApi.submitMovement({
          material_id: payload.materialId,
          movement_type: payload.movementType as 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RETURN',
          quantity: payload.quantity,
          reference_no: payload.referenceNo,
          notes: payload.notes,
        });
        await queryClient.invalidateQueries({ queryKey: ['inventory-stock'] });
        Alert.alert('Stock Updated', `${payload.movementType} recorded.`);
      } else {
        const queued = await queueOfflineMovement(payload);
        Alert.alert('Queued Offline', `Operation ${queued.operation_id} saved to offline queue.`);
      }
      setMoveTarget(null);
    } catch {
      const queued = await queueOfflineMovement(payload);
      setMoveTarget(null);
      Alert.alert('Saved Offline', `Network unavailable. Queued as ${queued.operation_id}.`);
    }
  };

  return (
    <View style={styles.container}>
      {pendingCount > 0 && (
        <View style={styles.syncBanner}>
          <Text style={styles.syncText}>
            {pendingCount} pending offline stock movement(s){lastError ? ` · ${lastError}` : ''}
          </Text>
          <AppButton
            title={isSyncing ? 'Syncing...' : 'Sync Now'}
            size="sm"
            variant="primary"
            loading={isSyncing}
            onPress={() => void syncNow()}
          />
        </View>
      )}

      <View style={styles.searchRow}>
        <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search material code or name..."
          placeholderTextColor={Colors.textMuted}
          style={styles.searchInput}
        />
      </View>

      <FilterChips options={TABS} selected={tab} onSelect={setTab} />

      {tab === 'PATTERNS' ? (
        <FlatList
          data={patternsQuery.data ?? []}
          keyExtractor={(item) => item.id}
          refreshControl={<RefreshControl refreshing={patternsQuery.isRefetching} onRefresh={() => void patternsQuery.refetch()} />}
          ListEmptyComponent={<EmptyState title="No Cutting Patterns" description="No glass cutting patterns match your search." />}
          renderItem={({ item }) => (
            <AppCard style={styles.card}>
              <Text style={styles.cardTitle}>{item.name}</Text>
              <Text style={styles.cardSub}>
                {item.sheet_width_mm} × {item.sheet_height_mm} mm · {item.sheet_thickness_mm} mm
              </Text>
            </AppCard>
          )}
        />
      ) : (
        <FlatList
          data={filteredStock}
          keyExtractor={(item) => item.material_id}
          refreshControl={<RefreshControl refreshing={stockQuery.isRefetching} onRefresh={() => void stockQuery.refetch()} />}
          ListEmptyComponent={<EmptyState title="No Materials" description="No inventory materials match the current filter." />}
          renderItem={({ item }) => (
            <AppCard style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{item.material_code}</Text>
                  <Text style={styles.cardSub}>{item.material_name}</Text>
                </View>
                <StatusPill tone={item.low_stock ? 'warning' : 'success'} label={item.low_stock ? 'Low Stock' : 'In Stock'} />
              </View>
              <View style={styles.cardFooter}>
                <Text style={styles.qtyText}>
                  {item.total_available} {item.unit_of_measure}
                </Text>
                {canManage && (
                  <AppButton title="Record Movement" size="sm" variant="secondary" onPress={() => setMoveTarget(item)} />
                )}
              </View>
            </AppCard>
          )}
        />
      )}

      <StockMovementModal
        target={moveTarget}
        isOnline={isOnline}
        onClose={() => setMoveTarget(null)}
        onSubmit={handleMovementSubmit}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.bgPrimary,
    padding: Spacing.md,
    gap: Spacing.md,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    padding: Spacing.lg,
  },
  syncBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.warningBg,
    borderRadius: Radii.md,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  syncText: {
    ...Typography.bodySm,
    color: Colors.warningText,
    flex: 1,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.bgSurface,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.borderDefault,
    paddingHorizontal: Spacing.md,
    gap: Spacing.sm,
  },
  searchInput: {
    flex: 1,
    height: 42,
    color: Colors.textPrimary,
  },
  card: {
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  cardTitle: {
    ...Typography.headingSm,
    color: Colors.textPrimary,
  },
  cardSub: {
    ...Typography.bodySm,
    color: Colors.textSecondary,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  qtyText: {
    ...Typography.headingMd,
    color: Colors.brandPrimaryText,
  },
});
