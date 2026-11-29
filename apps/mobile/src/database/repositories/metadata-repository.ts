import { getDatabase } from '../client';
import type { SyncMetadataRow } from '../schema';

const KEYS = {
  LAST_CURSOR: 'last_pull_cursor',
  LAST_SYNC_AT: 'last_sync_at',
  LAST_SYNC_ERROR: 'last_sync_error',
} as const;

export const metadataRepository = {
  async get(key: string): Promise<string | null> {
    const db = await getDatabase();
    const row = await db.getFirstAsync<SyncMetadataRow>(
      'SELECT meta_value FROM sync_metadata WHERE meta_key = ?',
      key
    );
    return row?.meta_value ?? null;
  },

  async set(key: string, value: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `INSERT INTO sync_metadata (meta_key, meta_value, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(meta_key) DO UPDATE SET
         meta_value = excluded.meta_value,
         updated_at = excluded.updated_at`,
      key,
      value,
      new Date().toISOString()
    );
  },

  async getLastCursor(): Promise<number> {
    const raw = await this.get(KEYS.LAST_CURSOR);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) ? parsed : 0;
  },

  async setLastCursor(cursor: number): Promise<void> {
    await this.set(KEYS.LAST_CURSOR, String(cursor));
  },

  async getLastSyncAt(): Promise<string | null> {
    return this.get(KEYS.LAST_SYNC_AT);
  },

  async setLastSyncAt(isoTime: string): Promise<void> {
    await this.set(KEYS.LAST_SYNC_AT, isoTime);
  },

  async setLastSyncError(message: string): Promise<void> {
    await this.set(KEYS.LAST_SYNC_ERROR, message);
  },
};
