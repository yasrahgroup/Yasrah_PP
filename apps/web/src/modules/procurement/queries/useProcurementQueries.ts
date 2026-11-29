import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../../shared/api/client';
import { procurementApi } from '../api/procurementApi';
import type {
  PurchaseOrderAction,
  PurchaseOrderCreateInput,
  SupplierCreateInput,
} from '../types/procurement.types';

export const procurementKeys = {
  all: ['procurement'] as const,
  summary: () => [...procurementKeys.all, 'summary'] as const,
  suppliers: () => [...procurementKeys.all, 'suppliers'] as const,
  purchaseOrders: () => [...procurementKeys.all, 'purchase-orders'] as const,
};

export function useProcurementSummary(enabled = true) {
  return useQuery({
    queryKey: procurementKeys.summary(),
    queryFn: () => procurementApi.getSummary(),
    enabled,
  });
}

export function useSuppliers(enabled = true) {
  return useQuery({
    queryKey: procurementKeys.suppliers(),
    queryFn: () => procurementApi.listSuppliers(),
    enabled,
  });
}

export function usePurchaseOrders(enabled = true) {
  return useQuery({
    queryKey: procurementKeys.purchaseOrders(),
    queryFn: () => procurementApi.listPurchaseOrders(),
    enabled,
  });
}

export function useCreateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: SupplierCreateInput) => procurementApi.createSupplier(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: procurementKeys.all });
    },
  });
}

export function useCreatePurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: PurchaseOrderCreateInput) => procurementApi.createPurchaseOrder(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: procurementKeys.all });
    },
  });
}

export function useTransitionPurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: PurchaseOrderAction }) =>
      procurementApi.transitionPurchaseOrder(id, action),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: procurementKeys.all });
    },
  });
}

export function usePurchaseRequisitions(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'requisitions'],
    queryFn: () => api.get<any[]>('/api/v1/procurement/requisitions'),
    enabled,
  });
}

export function useCreatePurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: any) => api.post<any>('/api/v1/procurement/requisitions', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useSubmitPurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<any>(`/api/v1/procurement/requisitions/${id}/submit`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useApprovePurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<any>(`/api/v1/procurement/requisitions/${id}/approve`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useRejectPurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      api.post<any>(`/api/v1/procurement/requisitions/${id}/reject`, { reason }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useSupplierQuotations(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'quotations'],
    queryFn: () => api.get<any[]>('/api/v1/procurement/quotations'),
    enabled,
  });
}

export function useCreateSupplierQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: any) => api.post<any>('/api/v1/procurement/quotations', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useReviewSupplierQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<any>(`/api/v1/procurement/quotations/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useGoodsReceiptNotes(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'grns'],
    queryFn: () => api.get<any[]>('/api/v1/procurement/grns'),
    enabled,
  });
}

export function useCreateGoodsReceiptNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: any) => api.post<any>('/api/v1/procurement/grns', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useUpdateGrnStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<any>(`/api/v1/procurement/grns/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useIncomingInspections(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'inspections'],
    queryFn: () => api.get<any[]>('/api/v1/procurement/inspections'),
    enabled,
  });
}

export function useCreateIncomingInspection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: any) => api.post<any>('/api/v1/procurement/inspections', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useCompleteIncomingInspection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...rest }: { id: string; [key: string]: any }) =>
      api.post<any>(`/api/v1/procurement/inspections/${id}/complete`, rest),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useSupplierInvoices(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'invoices'],
    queryFn: () => api.get<any[]>('/api/v1/procurement/invoices'),
    enabled,
  });
}

export function useCreateSupplierInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: any) => api.post<any>('/api/v1/procurement/invoices', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useUpdateInvoiceStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<any>(`/api/v1/procurement/invoices/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function usePurchaseReturns(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'returns'],
    queryFn: () => api.get<any[]>('/api/v1/procurement/returns'),
    enabled,
  });
}

export function useCreatePurchaseReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: any) => api.post<any>('/api/v1/procurement/returns', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useUpdateReturnStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<any>(`/api/v1/procurement/returns/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useWarehouses(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'warehouses'],
    queryFn: () => api.get<any[]>('/api/v1/procurement/warehouses'),
    enabled,
  });
}

export function useCreateWarehouse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: any) => api.post<any>('/api/v1/procurement/warehouses', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}
