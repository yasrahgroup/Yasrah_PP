import { getDatabase } from '../client';
import type { CachedEntityType, CachedRecordRow } from '../schema';

export interface CacheUpsertItem<T = Record<string, unknown>> {
  entityType: CachedEntityType | string;
  entityId: string;
  record: T;
  version?: number;
  updatedAt?: string;
  deletedAt?: string | null;
}

export const cacheRepository = {
  async upsert<T = Record<string, unknown>>(item: CacheUpsertItem<T>): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO cached_records (entity_type, entity_id, record_json, version, updated_at, deleted_at, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(entity_type, entity_id) DO UPDATE SET
         record_json = excluded.record_json,
         version = excluded.version,
         updated_at = excluded.updated_at,
         deleted_at = excluded.deleted_at,
         synced_at = excluded.synced_at`,
      item.entityType,
      item.entityId,
      JSON.stringify(item.record),
      item.version ?? 1,
      item.updatedAt ?? now,
      item.deletedAt ?? null,
      now
    );
  },

  async bulkUpsert<T = Record<string, unknown>>(items: CacheUpsertItem<T>[]): Promise<void> {
    if (items.length === 0) return;
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.withTransactionAsync(async () => {
      for (const item of items) {
        await db.runAsync(
          `INSERT INTO cached_records (entity_type, entity_id, record_json, version, updated_at, deleted_at, synced_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(entity_type, entity_id) DO UPDATE SET
             record_json = excluded.record_json,
             version = excluded.version,
             updated_at = excluded.updated_at,
             deleted_at = excluded.deleted_at,
             synced_at = excluded.synced_at`,
          item.entityType,
          item.entityId,
          JSON.stringify(item.record),
          item.version ?? 1,
          item.updatedAt ?? now,
          item.deletedAt ?? null,
          now
        );
      }
    });
  },

  async getById<T = Record<string, unknown>>(entityType: string, entityId: string): Promise<T | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<CachedRecordRow>(
      'SELECT * FROM cached_records WHERE entity_type = ? AND entity_id = ? AND deleted_at IS NULL',
      entityType,
      entityId
    );
    if (!row) return null;
    return JSON.parse(row.record_json) as T;
  },

  async listByType<T = Record<string, unknown>>(entityType: string): Promise<T[]> {
    const db = await getDatabase();
    const rows = await db.getAllAsync<CachedRecordRow>(
      'SELECT * FROM cached_records WHERE entity_type = ? AND deleted_at IS NULL ORDER BY updated_at DESC',
      entityType
    );
    return rows.map((r) => JSON.parse(r.record_json) as T);
  },

  async markDeleted(entityType: string, entityId: string, deletedAt?: string): Promise<void> {
    const db = await getDatabase();
    const now = deletedAt ?? new Date().toISOString();
    await db.runAsync(
      'UPDATE cached_records SET deleted_at = ?, updated_at = ?, synced_at = ? WHERE entity_type = ? AND entity_id = ?',
      now,
      now,
      new Date().toISOString(),
      entityType,
      entityId
    );
  },
};
