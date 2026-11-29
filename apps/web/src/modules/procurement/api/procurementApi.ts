import api from '../../../shared/api/client';
import type {
  ProcurementSummary,
  PurchaseOrder,
  PurchaseOrderAction,
  PurchaseOrderCreateInput,
  Supplier,
  SupplierCreateInput,
} from '../types/procurement.types';

export const procurementApi = {
  getSummary: (): Promise<ProcurementSummary> =>
    api.get<ProcurementSummary>('/api/v1/procurement/summary'),

  listSuppliers: (): Promise<Supplier[]> =>
    api.get<Supplier[]>('/api/v1/procurement/suppliers'),

  createSupplier: (payload: SupplierCreateInput): Promise<Supplier> =>
    api.post<Supplier>('/api/v1/procurement/suppliers', payload),

  listPurchaseOrders: (): Promise<PurchaseOrder[]> =>
    api.get<PurchaseOrder[]>('/api/v1/procurement/purchase-orders'),

  createPurchaseOrder: (payload: PurchaseOrderCreateInput): Promise<PurchaseOrder> =>
    api.post<PurchaseOrder>('/api/v1/procurement/purchase-orders', payload),

  transitionPurchaseOrder: (id: string, action: PurchaseOrderAction): Promise<PurchaseOrder> =>
    api.post<PurchaseOrder>(`/api/v1/procurement/purchase-orders/${id}/${action}`),
};
