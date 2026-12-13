import axios from 'axios';
import type { SyncPushOperation, SyncOperationResult } from '@yasrah/api-client';
import { mesApi } from '../../api/client';
import { cacheRepository } from '../../database/repositories/cache-repository';
import { queueRepository } from '../../database/repositories/queue-repository';
import { queueManager } from '../queue/queue-manager';

export interface PushBatchOutcome {
  attempted: number;
  applied: number;
  conflicts: number;
  failed: number;
  deferred: number;
}

export const pushService = {
  async pushPending(deviceId: string): Promise<PushBatchOutcome> {
    const readyRows = await queueManager.getReadyOperations(25);
    if (readyRows.length === 0) {
      return { attempted: 0, applied: 0, conflicts: 0, failed: 0, deferred: 0 };
    }

    for (const row of readyRows) {
      await queueRepository.markProcessing(row.operation_id);
    }

    const validRows: typeof readyRows = [];
    const operations: SyncPushOperation[] = [];
    let malformedFailed = 0;

    for (const row of readyRows) {
      try {
        const parsed = JSON.parse(row.payload_json) as Record<string, unknown>;
        validRows.push(row);
        operations.push({
          operation_id: row.operation_id,
          operation_type: row.operation_type,
          entity_type: row.entity_type,
          entity_id: row.entity_id ?? undefined,
          expected_version: row.expected_version ?? undefined,
          payload: parsed,
        });
      } catch {
        malformedFailed++;
        await queueManager.recordPermanentFailure(row.operation_id, 'Corrupted offline payload JSON');
      }
    }

    if (operations.length === 0) {
      return { attempted: readyRows.length, applied: 0, conflicts: 0, failed: malformedFailed, deferred: 0 };
    }

    try {
      const response = await mesApi.sync.push({
        device_id: deviceId,
        operations,
      });

      let applied = 0;
      let conflicts = 0;
      let failed = malformedFailed;

      const byId = new Map(response.data.results.map((r) => [r.operation_id, r]));
      for (const row of validRows) {
        const res: SyncOperationResult | undefined = byId.get(row.operation_id);
        if (!res) {
          await queueManager.recordTransientFailure(row, 'Missing operation result from server');
          continue;
        }

        if (res.status === 'APPLIED' || res.status === 'DUPLICATE' || res.status === 'accepted' || res.status === 'already_processed') {
          applied++;
          await queueRepository.markDone(row.operation_id);
          if (res.data && res.entity_id) {
            await cacheRepository.upsert({
              entityType: res.entity_type,
              entityId: res.entity_id,
              record: res.data,
              version: res.new_version ?? 1,
            });
          }
        } else if (res.status === 'CONFLICT' || res.status === 'conflict') {
          conflicts++;
          await queueRepository.markConflict(
            row.operation_id,
            JSON.stringify(res.conflict ?? {}),
            res.message ?? 'Version conflict'
          );
        } else {
          failed++;
          await queueManager.recordPermanentFailure(
            row.operation_id,
            res.message ?? 'Server rejected operation'
          );
        }
      }

      return {
        attempted: readyRows.length,
        applied,
        conflicts,
        failed,
        deferred: 0,
      };
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      const msg = error instanceof Error ? error.message : 'Network error during sync push';

      // Preserve queued operations on 401 (expired session awaiting refresh/re-login), 408, and 429
      if (status && status >= 400 && status < 500 && status !== 401 && status !== 408 && status !== 429) {
        for (const row of validRows) {
          await queueManager.recordPermanentFailure(row.operation_id, `HTTP ${status}: ${msg}`);
        }
        return { attempted: readyRows.length, applied: 0, conflicts: 0, failed: malformedFailed + validRows.length, deferred: 0 };
      }

      let deferred = 0;
      let failed = malformedFailed;
      for (const row of validRows) {
        const outcome = await queueManager.recordTransientFailure(row, msg);
        if (outcome === 'MAX_RETRIES') failed++;
        else deferred++;
      }
      return { attempted: readyRows.length, applied: 0, conflicts: 0, failed, deferred };
    }
  },
};
