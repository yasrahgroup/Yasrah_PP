# Inventory Mobile Module (`apps/mobile/src/modules/inventory`)

## 1. Module Identity
- **Module Name**: `inventory`
- **Offline Capability**: **YES** (approved for offline writes)
- **Expo SDK**: Preserves workspace `expo` (`~52.0.25`) in `apps/mobile/package.json`.

## 2. Structure
- `api/inventoryApi.ts`: Uses shared `mesApi` client with `X-Idempotency-Key` header support.
- `repositories/inventoryLocalRepository.ts`: Tenant-scoped SQLite repository (`inventory_stock_cache`, `inventory_offline_movements`).
- `hooks/useInventorySync.ts`: Offline queue enrollment, `flushPendingInventoryMovements`, retry limit (`5`), `409` conflict handling, and permission-revocation guards.
- `permissions/inventoryPermissions.ts`: `canViewInventory`, `canManageInventory`.
- `components/StockMovementModal.tsx`: Zod-validated movement form (`rawMaterialMovementCreateSchema`).
- `screens/InventoryScreen.tsx` & `app/inventory.tsx`: Expo Router screen with sync status banner, search, filter chips, and offline fallback.
- `routes/inventoryRoutes.ts` & `index.ts`: Route constants and public barrel exports.

## 3. SQLite Migration & Security
- Migration `002_inventory_offline_cache.ts` creates `inventory_stock_cache` and `inventory_offline_movements` keyed by `tenant_id`.
- Auth tokens are stored exclusively in `expo-secure-store` (`src/security/secure-storage.ts`), never in SQLite tables.
- Switching tenants clears tenant-scoped local tables via `clearTenantData(tenantId)`.
