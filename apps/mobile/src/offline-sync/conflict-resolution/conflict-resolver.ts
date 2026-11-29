import type { ConflictInfo, SyncOperationResult } from '@yasrah/api-client';
import { mesApi } from '../../api/client';
import { cacheRepository } from '../../database/repositories/cache-repository';
import { queueRepository } from '../../database/repositories/queue-repository';
import type { SyncQueueRow } from '../../database/schema';

export interface ParsedConflictItem {
  operation: SyncQueueRow;
  payload: Record<string, unknown>;
  conflict: ConflictInfo | null;
}

export const conflictResolver = {
  async listConflicts(): Promise<ParsedConflictItem[]> {
    const rows = await queueRepository.listConflicts();
    return rows.map((operation) => ({
      operation,
      payload: JSON.parse(operation.payload_json) as Record<string, unknown>,
      conflict: operation.conflict_json ? (JSON.parse(operation.conflict_json) as ConflictInfo) : null,
    }));
  },

  async resolveConflict(params: {
    operationId: string;
    resolution: 'KEEP_SERVER' | 'FORCE_CLIENT' | 'RETRY';
    mergedPayload?: Record<string, unknown>;
  }): Promise<SyncOperationResult> {
    const response = await mesApi.sync.resolve({
      operation_id: params.operationId,
      resolution: params.resolution,
      merged_payload: params.mergedPayload,
    });
    const result = response.data;

    if (
      result.status === 'APPLIED' ||
      result.status === 'DUPLICATE' ||
      result.status === 'accepted' ||
      result.status === 'already_processed' ||
      params.resolution === 'KEEP_SERVER'
    ) {
      await queueRepository.markDone(params.operationId);
      if (result.data && result.entity_id) {
        await cacheRepository.upsert({
          entityType: result.entity_type,
          entityId: result.entity_id,
          record: result.data,
          version: result.new_version ?? 1,
        });
      }
    } else if (result.status === 'CONFLICT' || result.status === 'conflict') {
      await queueRepository.markConflict(
        params.operationId,
        JSON.stringify(result.conflict ?? {}),
        result.message ?? 'Conflict still unresolved'
      );
    } else {
      await queueRepository.markFailed(params.operationId, result.message ?? 'Resolution failed', true);
    }

    return result;
  },
};
