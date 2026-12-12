import { Route } from 'react-router-dom';
import { ProcurementPage } from '../pages/ProcurementPage';
import { PurchaseRequisitionsPage } from '../pages/PurchaseRequisitionsPage';
import { SupplierQuotationsPage } from '../pages/SupplierQuotationsPage';
import { GoodsReceiptNotesPage } from '../pages/GoodsReceiptNotesPage';
import { IncomingInspectionsPage } from '../pages/IncomingInspectionsPage';
import { SupplierInvoicesPage } from '../pages/SupplierInvoicesPage';
import { PurchaseReturnsPage } from '../pages/PurchaseReturnsPage';
import { WarehousesPage } from '../pages/WarehousesPage';
import { PermissionRouteGuard } from '../../../app/router/guards';

const guarded = (path: string, element: React.ReactNode) => (
  <PermissionRouteGuard path={path} featureKey="PROCUREMENT">{element}</PermissionRouteGuard>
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
