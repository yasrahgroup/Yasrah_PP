export type CachedEntityType =
  | 'production_order'
  | 'job_card'
  | 'customer'
  | 'project'
  | 'product'
  | 'work_center'
  | 'qc_inspection'
  | 'rework_item'
  | 'packing_batch'
  | 'notification'
  | 'workflow';

export interface CachedRecordRow {
  entity_type: string;
  entity_id: string;
  record_json: string;
  version: number;
  updated_at: string;
  deleted_at: string | null;
  synced_at: string;
}

export type DraftStatus = 'DRAFT' | 'READY_FOR_SYNC' | 'SYNCED';

export interface OfflineDraftRow {
  draft_id: string;
  entity_type: string;
  target_entity_id: string | null;
  draft_json: string;
  form_step: string | null;
  status: DraftStatus;
  created_at: string;
  updated_at: string;
}

export type SyncQueueStatus = 'PENDING' | 'PROCESSING' | 'CONFLICT' | 'FAILED' | 'DONE';

export interface SyncQueueRow {
  operation_id: string;
  operation_type: string;
  entity_type: string;
  entity_id: string | null;
  expected_version: number | null;
  payload_json: string;
  status: SyncQueueStatus;
  retry_count: number;
  next_retry_at: string | null;
  last_error: string | null;
  conflict_json: string | null;
  permanent_error: number;
  created_at: string;
  updated_at: string;
}

export interface SyncMetadataRow {
  meta_key: string;
  meta_value: string;
  updated_at: string;
}

export const SQLITE_TABLES_DDL = `
CREATE TABLE IF NOT EXISTS cached_records (
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  record_json TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  synced_at TEXT NOT NULL,
  PRIMARY KEY (entity_type, entity_id)
);

CREATE INDEX IF NOT EXISTS idx_cached_records_type_updated
  ON cached_records (entity_type, updated_at DESC);

CREATE TABLE IF NOT EXISTS offline_drafts (
  draft_id TEXT PRIMARY KEY NOT NULL,
  entity_type TEXT NOT NULL,
  target_entity_id TEXT,
  draft_json TEXT NOT NULL,
  form_step TEXT,
  status TEXT NOT NULL DEFAULT 'DRAFT',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_offline_drafts_type_status
  ON offline_drafts (entity_type, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS sync_queue (
  operation_id TEXT PRIMARY KEY NOT NULL,
  operation_type TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  expected_version INTEGER,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  last_error TEXT,
  conflict_json TEXT,
  permanent_error INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_queue_status_retry
  ON sync_queue (status, next_retry_at, created_at);

CREATE TABLE IF NOT EXISTS sync_metadata (
  meta_key TEXT PRIMARY KEY NOT NULL,
  meta_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
