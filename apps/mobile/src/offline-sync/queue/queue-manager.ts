import * as Crypto from 'expo-crypto';
import { queueRepository, type QueueCounts } from '../../database/repositories/queue-repository';
import type { SyncQueueRow } from '../../database/schema';

const MAX_RETRIES = 5;
const BASE_BACKOFF_MS = 2000;

// Map mobile operation types to backend SyncService expected types
type BackendOperationType = 
  | 'CREATE'
  | 'UPDATE'
  | 'DELETE'
  | 'SCAN'
  | 'QC_INSPECTION'
  | 'REWORK_RESOLVE'
  | 'PACKING_BATCH'
  | 'SITE_SURVEY_OPENING'
  | 'DISPATCH_POD';

type BackendEntityType = 
  | 'production_order'
  | 'scan'
  | 'qc_inspection'
  | 'rework_item'
  | 'packing_batch'
  | 'site_survey_opening'
  | 'dispatch_note';

interface MobileOperation {
  operationType: 
    | 'CREATE_ORDER'
    | 'UPDATE_ORDER'
    | 'GENERATE_JOB_CARD'
    | 'SCAN_SUBMIT'
    | 'QC_INSPECTION'
    | 'REWORK_RESOLVE'
    | 'PACKING_BATCH'
    | 'WORKFLOW_ACTION'
    | 'SITE_SURVEY_OPENING'
    | 'DISPATCH_POD';
  entityType: string;
  entityId?: string | null;
  expectedVersion?: number | null;
  payload: Record<string, unknown>;
}

function mapToBackendOperation(mobileOp: MobileOperation): { operationType: BackendOperationType; entityType: BackendEntityType } {
  switch (mobileOp.operationType) {
    case 'CREATE_ORDER':
      return { operationType: 'CREATE', entityType: 'production_order' };
    case 'UPDATE_ORDER':
      return { operationType: 'UPDATE', entityType: 'production_order' };
    case 'GENERATE_JOB_CARD':
      // Backend handles job card generation as part of order creation
      // We'll map this to UPDATE on production_order
      return { operationType: 'UPDATE', entityType: 'production_order' };
    case 'SCAN_SUBMIT':
      return { operationType: 'SCAN', entityType: 'scan' };
    case 'QC_INSPECTION':
      return { operationType: 'QC_INSPECTION', entityType: 'qc_inspection' };
    case 'REWORK_RESOLVE':
      return { operationType: 'REWORK_RESOLVE', entityType: 'rework_item' };
    case 'PACKING_BATCH':
      return { operationType: 'PACKING_BATCH', entityType: 'packing_batch' };
    case 'SITE_SURVEY_OPENING':
      return { operationType: 'SITE_SURVEY_OPENING', entityType: 'site_survey_opening' };
    case 'DISPATCH_POD':
      return { operationType: 'DISPATCH_POD', entityType: 'dispatch_note' };
    case 'WORKFLOW_ACTION':
      // Default fallback
      return { operationType: 'UPDATE', entityType: 'production_order' };
    default:
      return { operationType: 'UPDATE', entityType: 'production_order' };
  }
}

export const queueManager = {
  async enqueueOperation(params: {
    operationType:
      | 'CREATE_ORDER'
      | 'UPDATE_ORDER'
      | 'GENERATE_JOB_CARD'
      | 'SCAN_SUBMIT'
      | 'QC_INSPECTION'
      | 'REWORK_RESOLVE'
      | 'PACKING_BATCH'
      | 'WORKFLOW_ACTION'
      | 'SITE_SURVEY_OPENING'
      | 'DISPATCH_POD';
    entityType: string;
    entityId?: string | null;
    expectedVersion?: number | null;
    payload: Record<string, unknown>;
  }): Promise<SyncQueueRow> {
    const operationId = `op-${Crypto.randomUUID()}`;
    const mapped = mapToBackendOperation(params);
    
    return queueRepository.enqueue({
      operationId,
      operationType: mapped.operationType,
      entityType: mapped.entityType,
      entityId: params.entityId ?? null,
      expectedVersion: params.expectedVersion ?? null,
      payload: params.payload,
    });
  },

  async getReadyOperations(limit = 50): Promise<SyncQueueRow[]> {
    return queueRepository.listReadyPending(limit);
  },

  async recordTransientFailure(row: SyncQueueRow, errorMessage: string): Promise<'RETRY_SCHEDULED' | 'MAX_RETRIES'> {
    const nextCount = row.retry_count + 1;
    if (nextCount > MAX_RETRIES) {
      await queueRepository.markFailed(row.operation_id, `Max retries exceeded: ${errorMessage}`, false);
      return 'MAX_RETRIES';
    }
    const delayMs = Math.min(BASE_BACKOFF_MS * Math.pow(2, nextCount - 1), 60000);
    const nextRetryAt = new Date(Date.now() + delayMs).toISOString();
    await queueRepository.markRetry(row.operation_id, nextCount, nextRetryAt, errorMessage);
    return 'RETRY_SCHEDULED';
  },

  async recordPermanentFailure(operationId: string, errorMessage: string): Promise<void> {
    await queueRepository.markFailed(operationId, errorMessage, true);
  },

  async retryFailedOperation(operationId: string): Promise<void> {
    await queueRepository.resetForRetry(operationId);
  },

  async removeOperation(operationId: string): Promise<void> {
    await queueRepository.deleteOperation(operationId);
  },

  async getCounts(): Promise<QueueCounts> {
    return queueRepository.getCounts();
  },
};
