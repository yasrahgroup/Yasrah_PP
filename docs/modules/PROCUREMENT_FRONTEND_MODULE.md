# Procurement Frontend Module (`apps/web/src/modules/procurement`)

## 1. Purpose
Feature-based React 18 + TypeScript module for managing approved glass suppliers and purchase order lifecycles (`DRAFT` → `SUBMITTED` → `APPROVED` → `RECEIVED` / `CANCELLED`), backed by `/api/v1/procurement/**`.

## 2. Module Structure
- `api/procurementApi.ts`: Uses the shared `api` transport client (`shared/api/client.ts`).
- `queries/useProcurementQueries.ts`: TanStack Query hooks (`useProcurementSummary`, `useSuppliers`, `usePurchaseOrders`, `useCreateSupplier`, `useCreatePurchaseOrder`, `useTransitionPurchaseOrder`).
- `permissions/procurementPermissions.ts` & `hooks/useProcurementPermissions.ts`: Role-aware UI gates (`canViewProcurement`, `canManageProcurement`).
- `components/`: `SupplierFormModal`, `PurchaseOrderFormModal` (Zod-validated), `PurchaseOrderTable`.
- `pages/ProcurementPage.tsx`: Responsive dashboard, KPI cards, tabbed PO/Supplier views, loading/empty/error/success states.
- `routes/procurementRoutes.tsx`: Exports `procurementRoutes` (`/purchasing`, `/purchase`, `/procurement`).
- `types/procurement.types.ts`: TypeScript domain & API contracts.
- `index.ts`: Public module barrel exports.

## 3. Dependency Rules
- Imports only from `shared/*`, `platform/*`, and `App` toast context; never imports internal files of other `modules/*`.
- Backend remains the final authorization and tenant-isolation authority.
