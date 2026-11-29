import { getDatabase } from '../client';
import type { SyncQueueRow } from '../schema';

export interface QueueCounts {
  pending: number;
  conflicts: number;
  failed: number;
}

export const queueRepository = {
  async enqueue(op: {
    operationId: string;
    operationType: string;
    entityType: string;
    entityId?: string | null;
    expectedVersion?: number | null;
    payload: Record<string, unknown>;
  }): Promise<SyncQueueRow> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO sync_queue (
         operation_id, operation_type, entity_type, entity_id, expected_version,
         payload_json, status, retry_count, next_retry_at, last_error, conflict_json,
         permanent_error, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, 'PENDING', 0, NULL, NULL, NULL, 0, ?, ?)`,
      op.operationId,
      op.operationType,
      op.entityType,
      op.entityId ?? null,
      op.expectedVersion ?? null,
      JSON.stringify(op.payload),
      now,
      now
    );
    const row = await db.getFirstAsync<SyncQueueRow>(
      'SELECT * FROM sync_queue WHERE operation_id = ?',
      op.operationId
    );
    return row!;
  },

  async listReadyPending(limit = 50): Promise<SyncQueueRow[]> {
    const db = await getDatabase();
    const now = new Date().toISOString();
    return db.getAllAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue
       WHERE status = 'PENDING' AND (next_retry_at IS NULL OR next_retry_at <= ?)
       ORDER BY created_at ASC
       LIMIT ?`,
      now,
      limit
    );
  },

  async listConflicts(): Promise<SyncQueueRow[]> {
    const db = await getDatabase();
    return db.getAllAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE status = 'CONFLICT' ORDER BY updated_at DESC`
    );
  },

  async listAllActive(): Promise<SyncQueueRow[]> {
    const db = await getDatabase();
    return db.getAllAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE status != 'DONE' ORDER BY created_at DESC`
    );
  },

  async markProcessing(operationId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE sync_queue SET status = 'PROCESSING', updated_at = ? WHERE operation_id = ?`,
      new Date().toISOString(),
      operationId
    );
  },

  async markDone(operationId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE sync_queue SET status = 'DONE', last_error = NULL, conflict_json = NULL, updated_at = ? WHERE operation_id = ?`,
      new Date().toISOString(),
      operationId
    );
  },

  async markRetry(operationId: string, retryCount: number, nextRetryAt: string, error: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE sync_queue SET status = 'PENDING', retry_count = ?, next_retry_at = ?, last_error = ?, updated_at = ? WHERE operation_id = ?`,
      retryCount,
      nextRetryAt,
      error,
      new Date().toISOString(),
      operationId
    );
  },

  async markConflict(operationId: string, conflictJson: string, error?: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE sync_queue SET status = 'CONFLICT', conflict_json = ?, last_error = ?, updated_at = ? WHERE operation_id = ?`,
      conflictJson,
      error ?? 'Version conflict detected',
      new Date().toISOString(),
      operationId
    );
  },

  async markFailed(operationId: string, error: string, permanent = false): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE sync_queue SET status = 'FAILED', last_error = ?, permanent_error = ?, updated_at = ? WHERE operation_id = ?`,
      error,
      permanent ? 1 : 0,
      new Date().toISOString(),
      operationId
    );
  },

  async resetForRetry(operationId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync(
      `UPDATE sync_queue SET status = 'PENDING', retry_count = 0, next_retry_at = NULL, permanent_error = 0, updated_at = ? WHERE operation_id = ?`,
      new Date().toISOString(),
      operationId
    );
  },

  async deleteOperation(operationId: string): Promise<void> {
    const db = await getDatabase();
    await db.runAsync('DELETE FROM sync_queue WHERE operation_id = ?', operationId);
  },

  async getCounts(): Promise<QueueCounts> {
    const db = await getDatabase();
    const pendingRow = await db.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM sync_queue WHERE status IN ('PENDING', 'PROCESSING')`
    );
    const conflictRow = await db.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM sync_queue WHERE status = 'CONFLICT'`
    );
    const failedRow = await db.getFirstAsync<{ cnt: number }>(
      `SELECT COUNT(*) AS cnt FROM sync_queue WHERE status = 'FAILED'`
    );
    return {
      pending: Number(pendingRow?.cnt ?? 0),
      conflicts: Number(conflictRow?.cnt ?? 0),
      failed: Number(failedRow?.cnt ?? 0),
    };
  },
};
