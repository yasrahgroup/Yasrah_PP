import { setDatabaseAdapterForTest, type SqliteAdapter } from '../database/client';
import { cacheRepository } from '../database/repositories/cache-repository';
import { metadataRepository } from '../database/repositories/metadata-repository';
import { queueRepository } from '../database/repositories/queue-repository';
import { draftManager } from '../offline-sync/queue/draft-manager';
import { queueManager } from '../offline-sync/queue/queue-manager';
import { conflictResolver } from '../offline-sync/conflict-resolution/conflict-resolver';
import { pullService } from '../offline-sync/engine/pull-service';
import { pushService } from '../offline-sync/engine/push-service';
import { mesApi } from '../api/client';

function createInMemorySqliteAdapter(): SqliteAdapter {
  const cached = new Map<string, Record<string, unknown>>();
  const drafts = new Map<string, Record<string, unknown>>();
  const queue = new Map<string, Record<string, unknown>>();
  const meta = new Map<string, Record<string, unknown>>();

  return {
    async execAsync(sql: string) {
      if (sql.includes('DELETE FROM cached_records')) cached.clear();
      if (sql.includes('DELETE FROM offline_drafts')) drafts.clear();
      if (sql.includes('DELETE FROM sync_queue')) queue.clear();
      if (sql.includes('DELETE FROM sync_metadata')) meta.clear();
    },
    async withTransactionAsync(task: () => Promise<void>) {
      await task();
    },
    async runAsync(sql: string, ...params: unknown[]) {
      if (sql.includes('INSERT INTO cached_records')) {
        const [entity_type, entity_id, record_json, version, updated_at, deleted_at, synced_at] = params;
        cached.set(`${entity_type}:${entity_id}`, {
          entity_type,
          entity_id,
          record_json,
          version,
          updated_at,
          deleted_at,
          synced_at,
        });
        return { changes: 1 };
      }
      if (sql.includes('UPDATE cached_records SET deleted_at')) {
        const [deleted_at, updated_at, synced_at, entity_type, entity_id] = params;
        const row = cached.get(`${entity_type}:${entity_id}`);
        if (row) {
          row.deleted_at = deleted_at;
          row.updated_at = updated_at;
          row.synced_at = synced_at;
        }
        return { changes: row ? 1 : 0 };
      }
      if (sql.includes('INSERT INTO offline_drafts')) {
        const [draft_id, entity_type, target_entity_id, draft_json, form_step, status, created_at, updated_at] = params;
        const prev = drafts.get(String(draft_id));
        drafts.set(String(draft_id), {
          draft_id,
          entity_type,
          target_entity_id,
          draft_json,
          form_step,
          status,
          created_at: prev?.created_at ?? created_at,
          updated_at,
        });
        return { changes: 1 };
      }
      if (sql.includes('DELETE FROM offline_drafts')) {
        drafts.delete(String(params[0]));
        return { changes: 1 };
      }
      if (sql.includes('INSERT INTO sync_queue')) {
        const [
          operation_id,
          operation_type,
          entity_type,
          entity_id,
          expected_version,
          payload_json,
          created_at,
          updated_at,
        ] = params;
        queue.set(String(operation_id), {
          operation_id,
          operation_type,
          entity_type,
          entity_id,
          expected_version,
          payload_json,
          status: 'PENDING',
          retry_count: 0,
          next_retry_at: null,
          last_error: null,
          conflict_json: null,
          permanent_error: 0,
          created_at,
          updated_at,
        });
        return { changes: 1 };
      }
      if (sql.includes("UPDATE sync_queue SET status = 'PROCESSING'")) {
        const [updated_at, opId] = params;
        const row = queue.get(String(opId));
        if (row) {
          row.status = 'PROCESSING';
          row.updated_at = updated_at;
        }
        return { changes: 1 };
      }
      if (sql.includes("UPDATE sync_queue SET status = 'DONE'")) {
        const [updated_at, opId] = params;
        const row = queue.get(String(opId));
        if (row) {
          row.status = 'DONE';
          row.last_error = null;
          row.conflict_json = null;
          row.updated_at = updated_at;
        }
        return { changes: 1 };
      }
      if (sql.includes('UPDATE sync_queue SET status = \'PENDING\', retry_count')) {
        const [retry_count, next_retry_at, last_error, updated_at, opId] = params;
        const row = queue.get(String(opId));
        if (row) {
          row.status = 'PENDING';
          row.retry_count = retry_count;
          row.next_retry_at = next_retry_at;
          row.last_error = last_error;
          row.updated_at = updated_at;
        }
        return { changes: 1 };
      }
      if (sql.includes("UPDATE sync_queue SET status = 'CONFLICT'")) {
        const [conflict_json, last_error, updated_at, opId] = params;
        const row = queue.get(String(opId));
        if (row) {
          row.status = 'CONFLICT';
          row.conflict_json = conflict_json;
          row.last_error = last_error;
          row.updated_at = updated_at;
        }
        return { changes: 1 };
      }
      if (sql.includes("UPDATE sync_queue SET status = 'FAILED'")) {
        const [last_error, permanent_error, updated_at, opId] = params;
        const row = queue.get(String(opId));
        if (row) {
          row.status = 'FAILED';
          row.last_error = last_error;
          row.permanent_error = permanent_error;
          row.updated_at = updated_at;
        }
        return { changes: 1 };
      }
      if (sql.includes('INSERT INTO sync_metadata')) {
        const [meta_key, meta_value, updated_at] = params;
        meta.set(String(meta_key), { meta_key, meta_value, updated_at });
        return { changes: 1 };
      }
      return { changes: 0 };
    },
    async getFirstAsync<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T | null> {
      if (sql.includes('FROM cached_records')) {
        const row = cached.get(`${params[0]}:${params[1]}`);
        return row && row.deleted_at == null ? (row as T) : null;
      }
      if (sql.includes('FROM offline_drafts WHERE draft_id')) {
        return (drafts.get(String(params[0])) as T) ?? null;
      }
      if (sql.includes('FROM sync_queue WHERE operation_id')) {
        return (queue.get(String(params[0])) as T) ?? null;
      }
      if (sql.includes("COUNT(*) AS cnt FROM sync_queue WHERE status IN ('PENDING'")) {
        const cnt = Array.from(queue.values()).filter((r) => r.status === 'PENDING' || r.status === 'PROCESSING').length;
        return { cnt } as T;
      }
      if (sql.includes("COUNT(*) AS cnt FROM sync_queue WHERE status = 'CONFLICT'")) {
        const cnt = Array.from(queue.values()).filter((r) => r.status === 'CONFLICT').length;
        return { cnt } as T;
      }
      if (sql.includes("COUNT(*) AS cnt FROM sync_queue WHERE status = 'FAILED'")) {
        const cnt = Array.from(queue.values()).filter((r) => r.status === 'FAILED').length;
        return { cnt } as T;
      }
      if (sql.includes('FROM sync_metadata WHERE meta_key')) {
        return (meta.get(String(params[0])) as T) ?? null;
      }
      return null;
    },
    async getAllAsync<T = Record<string, unknown>>(sql: string, ...params: unknown[]): Promise<T[]> {
      if (sql.includes('FROM cached_records WHERE entity_type')) {
        return Array.from(cached.values()).filter(
          (r) => r.entity_type === params[0] && r.deleted_at == null
        ) as T[];
      }
      if (sql.includes('FROM offline_drafts WHERE entity_type')) {
        return Array.from(drafts.values()).filter((r) => r.entity_type === params[0]) as T[];
      }
      if (sql.includes('FROM offline_drafts')) {
        return Array.from(drafts.values()) as T[];
      }
      if (sql.includes("FROM sync_queue\n       WHERE status = 'PENDING'") || sql.includes("WHERE status = 'PENDING'")) {
        const now = String(params[0]);
        return Array.from(queue.values()).filter(
          (r) => r.status === 'PENDING' && (r.next_retry_at == null || String(r.next_retry_at) <= now)
        ) as T[];
      }
      if (sql.includes("FROM sync_queue WHERE status = 'CONFLICT'")) {
        return Array.from(queue.values()).filter((r) => r.status === 'CONFLICT') as T[];
      }
      return [];
    },
  };
}

describe('Mobile SQLite Offline Storage & Sync Engine', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    setDatabaseAdapterForTest(createInMemorySqliteAdapter());
  });

  it('persists and retrieves offline drafts immediately across reloads', async () => {
    const saved = await draftManager.saveDraft({
      entityType: 'production_order',
      data: { glass_spec: '8mm Tempered Clear', width_mm: 1500, height_mm: 2400, quantity: 6 },
      formStep: 'dimensions',
    });

    const loaded = await draftManager.getDraft(saved.draftId);
    expect(loaded).not.toBeNull();
    expect(loaded?.data.glass_spec).toBe('8mm Tempered Clear');

    await draftManager.markReadyForSync(saved.draftId, 'production_order', loaded!.data);
    const list = await draftManager.listDrafts('production_order');
    expect(list[0]?.status).toBe('READY_FOR_SYNC');
  });

  it('queues offline operations, tracks conflicts, and resolves them cleanly', async () => {
    const opApplied = await queueManager.enqueueOperation({
      operationType: 'CREATE_ORDER',
      entityType: 'production_order',
      payload: { glass_spec: '6mm Low-E', quantity: 5 },
    });
    const opConflict = await queueManager.enqueueOperation({
      operationType: 'UPDATE_ORDER',
      entityType: 'production_order',
      entityId: 'ord-123',
      expectedVersion: 1,
      payload: { quantity: 12 },
    });

    jest.spyOn(mesApi.sync, 'push').mockResolvedValue({
      data: {
        server_cursor: 10,
        server_time: new Date().toISOString(),
        results: [
          {
            operation_id: opApplied.operation_id,
            status: 'APPLIED',
            entity_type: 'production_order',
            entity_id: 'ord-new',
            new_version: 1,
            data: { id: 'ord-new', order_no: 'PO-2026-0099', quantity: 5 },
          },
          {
            operation_id: opConflict.operation_id,
            status: 'CONFLICT',
            entity_type: 'production_order',
            entity_id: 'ord-123',
            message: 'Modified on server',
            conflict: {
              entity_type: 'production_order',
              entity_id: 'ord-123',
              expected_version: 1,
              current_version: 2,
              server_record: { id: 'ord-123', quantity: 10, version: 2 },
              message: 'Version mismatch',
            },
          },
        ],
      },
    } as never);

    const outcome = await pushService.pushPending('mob-device-1');
    expect(outcome.applied).toBe(1);
    expect(outcome.conflicts).toBe(1);

    const cachedOrder = await cacheRepository.getById<{ order_no: string }>('production_order', 'ord-new');
    expect(cachedOrder?.order_no).toBe('PO-2026-0099');

    const conflicts = await conflictResolver.listConflicts();
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]?.conflict?.current_version).toBe(2);

    jest.spyOn(mesApi.sync, 'resolve').mockResolvedValue({
      data: {
        operation_id: opConflict.operation_id,
        status: 'APPLIED',
        entity_type: 'production_order',
        entity_id: 'ord-123',
        new_version: 3,
        data: { id: 'ord-123', quantity: 12, version: 3 },
      },
    } as never);

    await conflictResolver.resolveConflict({
      operationId: opConflict.operation_id,
      resolution: 'FORCE_CLIENT',
    });

    const counts = await queueRepository.getCounts();
    expect(counts.conflicts).toBe(0);
    expect(counts.pending).toBe(0);
  });

  it('pulls incremental server changes and soft-deletes removed records', async () => {
    await metadataRepository.setLastCursor(5);

    jest.spyOn(mesApi.sync, 'pull').mockResolvedValue({
      data: {
        cursor: 5,
        next_cursor: 7,
        has_more: false,
        server_time: new Date().toISOString(),
        changes: [
          {
            cursor_id: 6,
            entity_type: 'production_order',
            entity_id: 'ord-live-1',
            version: 2,
            operation: 'UPSERT',
            changed_at: '2026-11-25T10:00:00Z',
            record: { id: 'ord-live-1', order_no: 'PO-2026-0001' },
          },
          {
            cursor_id: 7,
            entity_type: 'production_order',
            entity_id: 'ord-deleted',
            version: 3,
            operation: 'DELETE',
            changed_at: '2026-11-25T10:01:00Z',
            record: null,
          },
        ],
      },
    } as never);

    await cacheRepository.upsert({
      entityType: 'production_order',
      entityId: 'ord-deleted',
      record: { id: 'ord-deleted' },
      version: 2,
    });

    const pullRes = await pullService.pullIncremental();
    expect(pullRes.latestCursor).toBe(7);
    expect(pullRes.appliedChanges).toBe(2);

    const alive = await cacheRepository.getById('production_order', 'ord-live-1');
    const deleted = await cacheRepository.getById('production_order', 'ord-deleted');
    expect(alive).not.toBeNull();
    expect(deleted).toBeNull();
  });

  it('enqueues site survey openings and dispatch POD operations for offline synchronization', async () => {
    const surveyOp = await queueManager.enqueueOperation({
      operationType: 'SITE_SURVEY_OPENING',
      entityType: 'site_survey_opening',
      entityId: 'surv-101',
      payload: {
        openingCode: 'W-01',
        floorLocation: 'Level 1',
        width: 1500,
        height: 2400,
        glassType: '12mm Tempered Clear',
        quantity: 2,
      },
    });

    const podOp = await queueManager.enqueueOperation({
      operationType: 'DISPATCH_POD',
      entityType: 'dispatch_note',
      entityId: 'dn-201',
      payload: {
        status: 'DELIVERED',
        receivedBy: 'Hassan Al-Kuwari',
        podNotes: 'A-frame verified, zero breakage',
      },
    });

    expect(surveyOp.operation_type).toBe('SITE_SURVEY_OPENING');
    expect(surveyOp.entity_type).toBe('site_survey_opening');
    expect(podOp.operation_type).toBe('DISPATCH_POD');
    expect(podOp.entity_type).toBe('dispatch_note');

    const pending = await queueManager.getReadyOperations();
    expect(pending.length).toBeGreaterThanOrEqual(2);
  });
});
