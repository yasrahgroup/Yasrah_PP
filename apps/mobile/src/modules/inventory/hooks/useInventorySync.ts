import { useCallback, useEffect, useState } from 'react';
import { inventoryApi } from '../api/inventoryApi';
import { canManageInventory } from '../permissions/inventoryPermissions';
import { DEFAULT_TENANT_ID, inventoryLocalRepository } from '../repositories/inventoryLocalRepository';
import type { InventoryMovementType } from '../types/inventory.types';

const MAX_RETRIES = 5;

export interface SyncStatusInfo {
  pendingCount: number;
  isSyncing: boolean;
  lastError: string | null;
}

export async function flushPendingInventoryMovements(
  tenantId: string,
  role: string | undefined
): Promise<{ synced: number; conflicts: number; failed: number }> {
  if (!canManageInventory(role)) {
    throw new Error('Permission revoked: user is no longer authorized to sync inventory writes');
  }

  const pending = await inventoryLocalRepository.listPendingMovements(tenantId);
  let synced = 0;
  let conflicts = 0;
  let failed = 0;

  for (const op of pending) {
    if (op.retry_count >= MAX_RETRIES) {
      failed += 1;
      continue;
    }

    try {
      await inventoryApi.submitMovement(
        {
          material_id: op.material_id,
          movement_type: op.movement_type as 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RETURN',
          quantity: op.quantity,
          reference_no: op.reference_no ?? undefined,
          notes: op.notes ?? undefined,
        },
        op.operation_id
      );
      await inventoryLocalRepository.markSynced(tenantId, op.operation_id);
      synced += 1;
    } catch (err: unknown) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      const message = err instanceof Error ? err.message : 'Sync failed';
      if (status === 409) {
        await inventoryLocalRepository.markConflict(tenantId, op.operation_id, message);
        conflicts += 1;
      } else if (status === 401 || status === 403) {
        await inventoryLocalRepository.markRetryFailed(tenantId, op.operation_id, 'Authorization revoked');
        throw err;
      } else {
        await inventoryLocalRepository.markRetryFailed(tenantId, op.operation_id, message);
        failed += 1;
      }
    }
  }

  return { synced, conflicts, failed };
}

export function useInventorySync(role: string | undefined, tenantId: string = DEFAULT_TENANT_ID) {
  const [status, setStatus] = useState<SyncStatusInfo>({
    pendingCount: 0,
    isSyncing: false,
    lastError: null,
  });

  const refreshCounts = useCallback(async () => {
    const pending = await inventoryLocalRepository.listPendingMovements(tenantId);
    setStatus((prev) => ({ ...prev, pendingCount: pending.length }));
  }, [tenantId]);

  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts]);

  const queueOfflineMovement = useCallback(
    async (params: {
      materialId: string;
      movementType: InventoryMovementType;
      quantity: number;
      referenceNo?: string;
      notes?: string;
    }) => {
      if (!canManageInventory(role)) {
        throw new Error('Insufficient permissions for offline inventory write');
      }
      const row = await inventoryLocalRepository.enqueueMovement({
        tenantId,
        ...params,
      });
      await refreshCounts();
      return row;
    },
    [role, tenantId, refreshCounts]
  );

  const syncNow = useCallback(async () => {
    setStatus((prev) => ({ ...prev, isSyncing: true, lastError: null }));
    try {
      const result = await flushPendingInventoryMovements(tenantId, role);
      await refreshCounts();
      return result;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Inventory sync interrupted';
      setStatus((prev) => ({ ...prev, lastError: msg }));
      throw err;
    } finally {
      setStatus((prev) => ({ ...prev, isSyncing: false }));
    }
  }, [tenantId, role, refreshCounts]);

  return {
    ...status,
    queueOfflineMovement,
    syncNow,
    refreshCounts,
  };
}
