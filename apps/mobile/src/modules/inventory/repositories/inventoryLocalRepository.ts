import * as Crypto from 'expo-crypto';
import type { StockAvailabilityItem } from '@yasrah/api-client';
import { getDatabase } from '../../../database/client';
import type {
  CachedStockRow,
  InventoryMovementType,
  OfflineInventoryMovementRow,
} from '../types/inventory.types';

export const DEFAULT_TENANT_ID = '00000000-0000-0000-0000-000000000001';

export const inventoryLocalRepository = {
  async cacheStock(tenantId: string, items: StockAvailabilityItem[]): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      for (const item of items) {
        await db.runAsync(
          `INSERT INTO inventory_stock_cache (
            tenant_id, material_id, material_code, material_name, unit_of_measure,
            available_qty, reorder_level, low_stock, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(tenant_id, material_id) DO UPDATE SET
            material_code = excluded.material_code,
            material_name = excluded.material_name,
            unit_of_measure = excluded.unit_of_measure,
            available_qty = excluded.available_qty,
            reorder_level = excluded.reorder_level,
            low_stock = excluded.low_stock,
            updated_at = excluded.updated_at`,
          tenantId,
          item.material_id,
          item.material_code,
          item.material_name,
          item.unit_of_measure,
          item.total_available ?? 0,
          item.total_reserved ?? 0,
          item.low_stock ? 1 : 0,
          now
        );
      }
    });
  },

  async listCachedStock(tenantId: string): Promise<CachedStockRow[]> {
    const db = await getDatabase();
    return db.getAllAsync<CachedStockRow>(
      'SELECT * FROM inventory_stock_cache WHERE tenant_id = ? ORDER BY material_code ASC',
      tenantId
    );
  },

  async enqueueMovement(params: {
    tenantId: string;
    materialId: string;
    movementType: InventoryMovementType;
    quantity: number;
    referenceNo?: string;
    notes?: string;
  }): Promise<OfflineInventoryMovementRow> {
    const db = await getDatabase();
    const operationId = `inv-op-${Crypto.randomUUID()}`;
    const now = new Date().toISOString();

    await db.runAsync(
      `INSERT INTO inventory_offline_movements (
        operation_id, tenant_id, material_id, movement_type, quantity,
        reference_no, notes, status, retry_count, last_error, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', 0, NULL, ?, ?)`,
      operationId,
      params.tenantId,
      params.materialId,
      params.movementType,
      params.quantity,
      params.referenceNo ?? null,
      params.notes ?? null,
      now,
      now
    );

    return {
      operation_id: operationId,
      tenant_id: params.tenantId,
      material_id: params.materialId,
      movement_type: params.movementType,
      quantity: params.quantity,
      reference_no: params.referenceNo ?? null,
      notes: params.notes ?? null,
      status: 'PENDING',
      retry_count: 0,
      last_error: null,
      created_at: now,
      updated_at: now,
    };
  },

  async listPendingMovements(tenantId: string): Promise<OfflineInventoryMovementRow[]> {
    const db = await getDatabase();
    return db.getAllAsync<OfflineInventoryMovementRow>(
      `SELECT * FROM inventory_offline_movements
       WHERE tenant_id = ? AND status IN ('PENDING', 'FAILED')
       ORDER BY created_at ASC`,
      tenantId
    );
  },

  async markSynced(tenantId: string, operationId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE inventory_offline_movements
       SET status = 'SYNCED', last_error = NULL, updated_at = ?
       WHERE tenant_id = ? AND operation_id = ?`,
      new Date().toISOString(),
      tenantId,
      operationId
    );
  },

  async markConflict(tenantId: string, operationId: string, errorMessage: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE inventory_offline_movements
       SET status = 'CONFLICT', last_error = ?, updated_at = ?
       WHERE tenant_id = ? AND operation_id = ?`,
      errorMessage,
      new Date().toISOString(),
      tenantId,
      operationId
    );
  },

  async markRetryFailed(tenantId: string, operationId: string, errorMessage: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE inventory_offline_movements
       SET status = 'FAILED', retry_count = retry_count + 1, last_error = ?, updated_at = ?
       WHERE tenant_id = ? AND operation_id = ?`,
      errorMessage,
      new Date().toISOString(),
      tenantId,
      operationId
    );
  },

  async clearTenantData(tenantId: string): Promise<void> {
    const db = await getDatabase();
    await db.withTransactionAsync(async () => {
      await db.runAsync('DELETE FROM inventory_stock_cache WHERE tenant_id = ?', tenantId);
      await db.runAsync('DELETE FROM inventory_offline_movements WHERE tenant_id = ?', tenantId);
    });
  },
};
