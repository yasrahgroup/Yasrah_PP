import type { MigrationDefinition } from './001_initial';

export const INVENTORY_OFFLINE_MIGRATION: MigrationDefinition = {
  version: 2,
  name: '002_inventory_offline_cache',
  sql: `
    CREATE TABLE IF NOT EXISTS inventory_stock_cache (
      tenant_id TEXT NOT NULL,
      material_id TEXT NOT NULL,
      material_code TEXT NOT NULL,
      material_name TEXT NOT NULL,
      unit_of_measure TEXT NOT NULL,
      available_qty REAL NOT NULL DEFAULT 0,
      reorder_level REAL NOT NULL DEFAULT 0,
      low_stock INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      PRIMARY KEY (tenant_id, material_id)
    );
    CREATE INDEX IF NOT EXISTS ix_inventory_stock_cache_tenant
      ON inventory_stock_cache (tenant_id, material_code);

    CREATE TABLE IF NOT EXISTS inventory_offline_movements (
      operation_id TEXT PRIMARY KEY NOT NULL,
      tenant_id TEXT NOT NULL,
      material_id TEXT NOT NULL,
      movement_type TEXT NOT NULL,
      quantity REAL NOT NULL,
      reference_no TEXT,
      notes TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'SYNCED', 'CONFLICT', 'FAILED')),
      retry_count INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ix_inventory_offline_movements_tenant_status
      ON inventory_offline_movements (tenant_id, status, created_at ASC);
  `,
};
