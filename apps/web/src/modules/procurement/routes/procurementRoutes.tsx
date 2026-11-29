import { Route } from 'react-router-dom';
import { ProcurementPage } from '../pages/ProcurementPage';
import { PurchaseRequisitionsPage } from '../pages/PurchaseRequisitionsPage';
import { SupplierQuotationsPage } from '../pages/SupplierQuotationsPage';
import { GoodsReceiptNotesPage } from '../pages/GoodsReceiptNotesPage';
import { IncomingInspectionsPage } from '../pages/IncomingInspectionsPage';
import { SupplierInvoicesPage } from '../pages/SupplierInvoicesPage';
import { PurchaseReturnsPage } from '../pages/PurchaseReturnsPage';
import { WarehousesPage } from '../pages/WarehousesPage';

export const procurementRoutes = (
  <>
    <Route path="purchasing" element={<ProcurementPage />} />
    <Route path="purchase" element={<ProcurementPage />} />
    <Route path="procurement" element={<ProcurementPage />} />
    <Route path="requisitions" element={<PurchaseRequisitionsPage />} />
    <Route path="supplier-quotations" element={<SupplierQuotationsPage />} />
    <Route path="grns" element={<GoodsReceiptNotesPage />} />
    <Route path="inspections" element={<IncomingInspectionsPage />} />
    <Route path="invoices" element={<SupplierInvoicesPage />} />
    <Route path="returns" element={<PurchaseReturnsPage />} />
    <Route path="warehouses" element={<WarehousesPage />} />
  </>
);

export const purchaseRequisitionsRoutes = <Route path="requisitions" element={<PurchaseRequisitionsPage />} />;
export const requisitionsRoutes = purchaseRequisitionsRoutes;
export const supplierQuotationsRoutes = <Route path="quotations" element={<SupplierQuotationsPage />} />;
export const quotationsRoutes = supplierQuotationsRoutes;
export const goodsReceiptNotesRoutes = <Route path="grns" element={<GoodsReceiptNotesPage />} />;
export const grnsRoutes = goodsReceiptNotesRoutes;
export const incomingInspectionsRoutes = <Route path="inspections" element={<IncomingInspectionsPage />} />;
export const inspectionsRoutes = incomingInspectionsRoutes;
export const supplierInvoicesRoutes = <Route path="invoices" element={<SupplierInvoicesPage />} />;
export const invoicesRoutes = supplierInvoicesRoutes;
export const purchaseReturnsRoutes = <Route path="returns" element={<PurchaseReturnsPage />} />;
export const returnsRoutes = purchaseReturnsRoutes;
export const warehousesRoutes = <Route path="warehouses" element={<WarehousesPage />} />;
