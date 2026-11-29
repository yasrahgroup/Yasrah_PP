import { setDatabaseAdapterForTest, type SqliteAdapter } from '../database/client';
import {
  canManageInventory,
  canViewInventory,
  flushPendingInventoryMovements,
  inventoryApi,
  inventoryLocalRepository,
} from '../modules/inventory';

function createInventorySqliteStub(): SqliteAdapter {
  const stock = new Map<string, Record<string, unknown>>();
  const movements = new Map<string, Record<string, unknown>>();

  return {
    async execAsync() {},
    async withTransactionAsync(task: () => Promise<void>) {
      await task();
    },
    async runAsync(sql: string, ...params: unknown[]) {
      if (sql.includes('INSERT INTO inventory_stock_cache')) {
        const [tenant_id, material_id, material_code, material_name, unit_of_measure, available_qty, reorder_level, low_stock, updated_at] = params;
        stock.set(`${tenant_id}:${material_id}`, {
          tenant_id,
          material_id,
          material_code,
          material_name,
          unit_of_measure,
          available_qty,
          reorder_level,
          low_stock,
          updated_at,
        });
        return { changes: 1 };
      }
      if (sql.includes('INSERT INTO inventory_offline_movements')) {
        const [operation_id, tenant_id, material_id, movement_type, quantity, reference_no, notes, created_at, updated_at] = params;
        movements.set(String(operation_id), {
          operation_id,
          tenant_id,
          material_id,
          movement_type,
          quantity,
          reference_no,
          notes,
          status: 'PENDING',
          retry_count: 0,
          last_error: null,
          created_at,
          updated_at,
        });
        return { changes: 1 };
      }
      if (sql.includes("SET status = 'SYNCED'")) {
        const [updated_at, tenant_id, operation_id] = params;
        const row = movements.get(String(operation_id));
        if (row && row.tenant_id === tenant_id) {
          row.status = 'SYNCED';
          row.last_error = null;
          row.updated_at = updated_at;
        }
        return { changes: row ? 1 : 0 };
      }
      if (sql.includes("SET status = 'CONFLICT'")) {
        const [last_error, updated_at, tenant_id, operation_id] = params;
        const row = movements.get(String(operation_id));
        if (row && row.tenant_id === tenant_id) {
          row.status = 'CONFLICT';
          row.last_error = last_error;
          row.updated_at = updated_at;
        }
        return { changes: row ? 1 : 0 };
      }
      if (sql.includes('DELETE FROM inventory_stock_cache')) {
        const tenantId = String(params[0]);
        for (const [k, v] of stock.entries()) {
          if (v.tenant_id === tenantId) stock.delete(k);
        }
        return { changes: 1 };
      }
      if (sql.includes('DELETE FROM inventory_offline_movements')) {
        const tenantId = String(params[0]);
        for (const [k, v] of movements.entries()) {
          if (v.tenant_id === tenantId) movements.delete(k);
        }
        return { changes: 1 };
      }
      return { changes: 0 };
    },
    async getFirstAsync() {
      return null;
    },
    async getAllAsync<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
      const tenantId = String(params[0]);
      if (sql.includes('FROM inventory_stock_cache')) {
        return Array.from(stock.values()).filter((r) => r.tenant_id === tenantId) as T[];
      }
      if (sql.includes('FROM inventory_offline_movements')) {
        return Array.from(movements.values()).filter(
          (r) => r.tenant_id === tenantId && (r.status === 'PENDING' || r.status === 'FAILED')
        ) as T[];
      }
      return [];
    },
  };
}

describe('Mobile Inventory Module (Offline + Tenant Isolation + Permissions)', () => {
  beforeEach(() => {
    setDatabaseAdapterForTest(createInventorySqliteStub());
    jest.restoreAllMocks();
  });

  afterAll(() => {
    setDatabaseAdapterForTest(null);
  });

  it('enforces view and write permissions', () => {
    expect(canViewInventory('OPERATOR')).toBe(true);
    expect(canViewInventory('AUDITOR')).toBe(true);
    expect(canViewInventory(undefined)).toBe(false);

    expect(canManageInventory('ADMIN')).toBe(true);
    expect(canManageInventory('MANAGER')).toBe(true);
    expect(canManageInventory('PACKING')).toBe(true);
    expect(canManageInventory('AUDITOR')).toBe(false);
    expect(canManageInventory('OPERATOR')).toBe(false);
  });

  it('isolates offline stock cache and queued movements per tenant and clears on switch', async () => {
    const tenantA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const tenantB = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

    await inventoryLocalRepository.cacheStock(tenantA, [
      {
        material_id: 'mat-1',
        material_code: 'FLOAT-6MM',
        material_name: '6mm Float',
        total_on_hand: 50,
        total_reserved: 0,
        total_available: 50,
        unit_of_measure: 'SQM',
        low_stock: false,
        reorder_needed: false,
        stock_entries: [],
      },
    ]);

    const op = await inventoryLocalRepository.enqueueMovement({
      tenantId: tenantA,
      materialId: 'mat-1',
      movementType: 'ISSUE',
      quantity: 5,
      referenceNo: 'JC-001',
    });

    expect(op.operation_id).toMatch(/^inv-op-/);
    expect(await inventoryLocalRepository.listCachedStock(tenantA)).toHaveLength(1);
    expect(await inventoryLocalRepository.listCachedStock(tenantB)).toHaveLength(0);
    expect(await inventoryLocalRepository.listPendingMovements(tenantA)).toHaveLength(1);
    expect(await inventoryLocalRepository.listPendingMovements(tenantB)).toHaveLength(0);

    await inventoryLocalRepository.clearTenantData(tenantA);
    expect(await inventoryLocalRepository.listCachedStock(tenantA)).toHaveLength(0);
    expect(await inventoryLocalRepository.listPendingMovements(tenantA)).toHaveLength(0);
  });

  it('flushes offline movements with idempotency key, handles 409 conflicts, and blocks revoked permissions', async () => {
    const tenantA = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    await inventoryLocalRepository.enqueueMovement({
      tenantId: tenantA,
      materialId: 'mat-1',
      movementType: 'RECEIPT',
      quantity: 12,
    });

    const spy = jest.spyOn(inventoryApi, 'submitMovement').mockResolvedValueOnce(undefined);
    const result = await flushPendingInventoryMovements(tenantA, 'PACKING');
    expect(result).toEqual({ synced: 1, conflicts: 0, failed: 0 });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(await inventoryLocalRepository.listPendingMovements(tenantA)).toHaveLength(0);

    await inventoryLocalRepository.enqueueMovement({
      tenantId: tenantA,
      materialId: 'mat-2',
      movementType: 'ISSUE',
      quantity: 3,
    });
    jest.spyOn(inventoryApi, 'submitMovement').mockRejectedValueOnce({ response: { status: 409 } });
    const conflictResult = await flushPendingInventoryMovements(tenantA, 'MANAGER');
    expect(conflictResult).toEqual({ synced: 0, conflicts: 1, failed: 0 });

    await expect(flushPendingInventoryMovements(tenantA, 'AUDITOR')).rejects.toThrow('Permission revoked');
  });
});
