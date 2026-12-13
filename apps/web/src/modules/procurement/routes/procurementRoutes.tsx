import { lazy, Suspense, type ReactNode } from 'react';
import { Route } from 'react-router-dom';
import { PermissionRouteGuard } from '../../../app/router/guards';
import { Loading } from '../../../shared/components/Loading';

const ProcurementPage = lazy(() =>
  import('../pages/ProcurementPage').then((m) => ({ default: m.ProcurementPage }))
);
const PurchaseRequisitionsPage = lazy(() =>
  import('../pages/PurchaseRequisitionsPage').then((m) => ({ default: m.PurchaseRequisitionsPage }))
);
const SupplierQuotationsPage = lazy(() =>
  import('../pages/SupplierQuotationsPage').then((m) => ({ default: m.SupplierQuotationsPage }))
);
const GoodsReceiptNotesPage = lazy(() =>
  import('../pages/GoodsReceiptNotesPage').then((m) => ({ default: m.GoodsReceiptNotesPage }))
);
const IncomingInspectionsPage = lazy(() =>
  import('../pages/IncomingInspectionsPage').then((m) => ({ default: m.IncomingInspectionsPage }))
);
const SupplierInvoicesPage = lazy(() =>
  import('../pages/SupplierInvoicesPage').then((m) => ({ default: m.SupplierInvoicesPage }))
);
const PurchaseReturnsPage = lazy(() =>
  import('../pages/PurchaseReturnsPage').then((m) => ({ default: m.PurchaseReturnsPage }))
);
const WarehousesPage = lazy(() =>
  import('../pages/WarehousesPage').then((m) => ({ default: m.WarehousesPage }))
);

const guarded = (path: string, element: ReactNode) => (
  <PermissionRouteGuard path={path} featureKey="PROCUREMENT">
    <Suspense fallback={<Loading />}>{element}</Suspense>
  </PermissionRouteGuard>
);

export const procurementRoutes = (
  <>
    <Route path="purchasing" element={guarded('/purchasing', <ProcurementPage />)} />
    <Route path="purchase" element={guarded('/purchase', <ProcurementPage />)} />
    <Route path="procurement" element={guarded('/procurement', <ProcurementPage />)} />
    <Route path="requisitions" element={guarded('/requisitions', <PurchaseRequisitionsPage />)} />
    <Route path="supplier-quotations" element={guarded('/supplier-quotations', <SupplierQuotationsPage />)} />
    <Route path="grns" element={guarded('/grns', <GoodsReceiptNotesPage />)} />
    <Route path="inspections" element={guarded('/inspections', <IncomingInspectionsPage />)} />
    <Route path="invoices" element={guarded('/invoices', <SupplierInvoicesPage />)} />
    <Route path="returns" element={guarded('/returns', <PurchaseReturnsPage />)} />
    <Route path="warehouses" element={guarded('/warehouses', <WarehousesPage />)} />
  </>
);

export const purchaseRequisitionsRoutes = <Route path="requisitions" element={guarded('/requisitions', <PurchaseRequisitionsPage />)} />;
export const requisitionsRoutes = purchaseRequisitionsRoutes;
export const supplierQuotationsRoutes = <Route path="quotations" element={guarded('/supplier-quotations', <SupplierQuotationsPage />)} />;
export const quotationsRoutes = supplierQuotationsRoutes;
export const goodsReceiptNotesRoutes = <Route path="grns" element={guarded('/grns', <GoodsReceiptNotesPage />)} />;
export const grnsRoutes = goodsReceiptNotesRoutes;
export const incomingInspectionsRoutes = <Route path="inspections" element={guarded('/inspections', <IncomingInspectionsPage />)} />;
export const inspectionsRoutes = incomingInspectionsRoutes;
export const supplierInvoicesRoutes = <Route path="invoices" element={guarded('/invoices', <SupplierInvoicesPage />)} />;
export const invoicesRoutes = supplierInvoicesRoutes;
export const purchaseReturnsRoutes = <Route path="returns" element={guarded('/returns', <PurchaseReturnsPage />)} />;
export const returnsRoutes = purchaseReturnsRoutes;
export const warehousesRoutes = <Route path="warehouses" element={guarded('/warehouses', <WarehousesPage />)} />;
