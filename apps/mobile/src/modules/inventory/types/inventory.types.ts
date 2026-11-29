export type InventoryMovementType = 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RETURN' | 'TRANSFER';
export type OfflineMovementStatus = 'PENDING' | 'SYNCED' | 'CONFLICT' | 'FAILED';

export interface CachedStockRow {
  tenant_id: string;
  material_id: string;
  material_code: string;
  material_name: string;
  unit_of_measure: string;
  available_qty: number;
  reorder_level: number;
  low_stock: number;
  updated_at: string;
}

export interface OfflineInventoryMovementRow {
  operation_id: string;
  tenant_id: string;
  material_id: string;
  movement_type: InventoryMovementType;
  quantity: number;
  reference_no?: string | null;
  notes?: string | null;
  status: OfflineMovementStatus;
  retry_count: number;
  last_error?: string | null;
  created_at: string;
  updated_at: string;
}

export interface InventorySyncSummary {
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastSyncedAt: string | null;
}
