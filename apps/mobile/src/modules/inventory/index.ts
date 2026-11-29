export { InventoryScreen } from './screens/InventoryScreen';
export { StockMovementModal } from './components/StockMovementModal';
export { useInventorySync, flushPendingInventoryMovements } from './hooks/useInventorySync';
export { inventoryApi } from './api/inventoryApi';
export { inventoryLocalRepository, DEFAULT_TENANT_ID } from './repositories/inventoryLocalRepository';
export {
  canViewInventory,
  canManageInventory,
  INVENTORY_VIEW_ROLES,
  INVENTORY_WRITE_ROLES,
} from './permissions/inventoryPermissions';
export { INVENTORY_ROUTES } from './routes/inventoryRoutes';
export type {
  InventoryMovementType,
  OfflineMovementStatus,
  CachedStockRow,
  OfflineInventoryMovementRow,
  InventorySyncSummary,
} from './types/inventory.types';
