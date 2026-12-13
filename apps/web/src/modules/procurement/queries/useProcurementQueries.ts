import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '../../../shared/api/client';
import { procurementApi } from '../api/procurementApi';
import type {
  PurchaseOrderAction,
  PurchaseOrderCreateInput,
  SupplierCreateInput,
} from '../types/procurement.types';

export interface ProcurementRecord {
  id: string;
  status?: string;
  pr_number?: string;
  quotation_number?: string;
  grn_number?: string;
  return_number?: string;
  inspection_number?: string;
  invoice_number?: string;
  po_number?: string;
  department?: string;
  requested_by?: string;
  priority?: string;
  required_date?: string;
  supplier_name?: string;
  supplier_id?: string;
  warehouse_code?: string;
  received_date?: string;
  received_at?: string;
  received_by?: string;
  received_by_name?: string;
  purchase_order_id?: string;
  carrier?: string;
  delivery_note_ref?: string;
  warehouse_id?: string;
  warehouse_name?: string;
  warehouse_type?: string;
  address?: string;
  contact_person?: string;
  contact_phone?: string;
  is_active?: boolean;
  is_default?: boolean;
  total_capacity?: number;
  material_code?: string;
  inspected_qty?: number;
  sampled_qty?: number;
  passed_qty?: number;
  failed_qty?: number;
  result?: string;
  overall_result?: string;
  inspection_date?: string;
  inspector_name?: string;
  inspected_by?: string;
  inspected_at?: string;
  grn_id?: string;
  grn_item_id?: string;
  requires_rework?: boolean;
  remarks?: string;
  requisition_id?: string;
  invoice_date?: string;
  due_date?: string;
  supplier_invoice_number?: string;
  po_id?: string;
  paid_amount?: number;
  balance_due?: number;
  currency_code?: string;
  tax_amount?: number;
  return_date?: string;
  return_reason?: string;
  return_no?: string;
  return_type?: string;
  reason_description?: string;
  expected_credit_amount?: number;
  defect_codes?: string;
  supplierId?: string;
  valid_until?: string;
  quotation_date?: string;
  quotation_no?: string;
  total_amount?: number;
  match_status?: string;
  code?: string;
  name?: string;
  location?: string;
  branch?: string;
  manager_name?: string;
  active?: boolean;
  capacity_sqm?: number;
  notes?: string;
  created_at?: string;
  items?: Array<{
    id?: string;
    purchase_order_item_id?: string;
    material_code?: string;
    description?: string;
    unit_of_measure?: string;
    quantity?: number;
    received_qty?: number;
    accepted_qty?: number;
    rejected_qty?: number;
    requested_qty?: number;
    quoted_qty?: number;
    return_qty?: number;
    unit_price?: number;
    estimated_unit_price?: number;
    lead_time_days?: number;
    batch_no?: string;
    [key: string]: unknown;
  }>;
  [key: string]: unknown;
}

export type ProcurementPayload = Record<string, unknown>;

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
    queryFn: () => api.get<ProcurementRecord[]>('/api/v1/procurement/requisitions'),
    enabled,
  });
}

export function useCreatePurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProcurementPayload) => api.post<ProcurementRecord>('/api/v1/procurement/requisitions', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useSubmitPurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<ProcurementRecord>(`/api/v1/procurement/requisitions/${id}/submit`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useApprovePurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.post<ProcurementRecord>(`/api/v1/procurement/requisitions/${id}/approve`),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useRejectPurchaseRequisition() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      api.post<ProcurementRecord>(`/api/v1/procurement/requisitions/${id}/reject`, { reason }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useSupplierQuotations(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'quotations'],
    queryFn: () => api.get<ProcurementRecord[]>('/api/v1/procurement/quotations'),
    enabled,
  });
}

export function useCreateSupplierQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProcurementPayload) => api.post<ProcurementRecord>('/api/v1/procurement/quotations', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useReviewSupplierQuotation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<ProcurementRecord>(`/api/v1/procurement/quotations/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useGoodsReceiptNotes(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'grns'],
    queryFn: () => api.get<ProcurementRecord[]>('/api/v1/procurement/grns'),
    enabled,
  });
}

export function useCreateGoodsReceiptNote() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProcurementPayload) => api.post<ProcurementRecord>('/api/v1/procurement/grns', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useUpdateGrnStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<ProcurementRecord>(`/api/v1/procurement/grns/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useIncomingInspections(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'inspections'],
    queryFn: () => api.get<ProcurementRecord[]>('/api/v1/procurement/inspections'),
    enabled,
  });
}

export function useCreateIncomingInspection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProcurementPayload) => api.post<ProcurementRecord>('/api/v1/procurement/inspections', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useCompleteIncomingInspection() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...rest }: { id: string; [key: string]: unknown }) =>
      api.post<ProcurementRecord>(`/api/v1/procurement/inspections/${id}/complete`, rest),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useSupplierInvoices(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'invoices'],
    queryFn: () => api.get<ProcurementRecord[]>('/api/v1/procurement/invoices'),
    enabled,
  });
}

export function useCreateSupplierInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProcurementPayload) => api.post<ProcurementRecord>('/api/v1/procurement/invoices', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useUpdateInvoiceStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<ProcurementRecord>(`/api/v1/procurement/invoices/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function usePurchaseReturns(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'returns'],
    queryFn: () => api.get<ProcurementRecord[]>('/api/v1/procurement/returns'),
    enabled,
  });
}

export function useCreatePurchaseReturn() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProcurementPayload) => api.post<ProcurementRecord>('/api/v1/procurement/returns', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useUpdateReturnStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch<ProcurementRecord>(`/api/v1/procurement/returns/${id}/status`, { status }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}

export function useWarehouses(enabled = true) {
  return useQuery({
    queryKey: [...procurementKeys.all, 'warehouses'],
    queryFn: () => api.get<ProcurementRecord[]>('/api/v1/procurement/warehouses'),
    enabled,
  });
}

export function useCreateWarehouse() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ProcurementPayload) => api.post<ProcurementRecord>('/api/v1/procurement/warehouses', payload),
    onSuccess: () => void qc.invalidateQueries({ queryKey: procurementKeys.all }),
  });
}
