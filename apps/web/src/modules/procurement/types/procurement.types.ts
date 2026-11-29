export type PurchaseOrderStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'RECEIVED' | 'CANCELLED';

export interface ProcurementSummary {
  tenant_id: string;
  active_suppliers: number;
  open_purchase_orders: number;
}

export interface Supplier {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  contact_email?: string | null;
  phone?: string | null;
  payment_terms?: string | null;
  active: boolean;
  version: number;
  created_at: string;
}

export interface SupplierCreateInput {
  code: string;
  name: string;
  contact_email?: string;
  phone?: string;
  payment_terms?: string;
}

export interface PurchaseOrderItem {
  id: string;
  material_code: string;
  description: string;
  unit_of_measure: string;
  ordered_qty: number;
  received_qty: number;
  unit_price: number;
}

export interface PurchaseOrderItemInput {
  material_code: string;
  description: string;
  unit_of_measure: string;
  ordered_qty: number;
  unit_price: number;
}

export interface PurchaseOrder {
  id: string;
  tenant_id: string;
  po_number: string;
  supplier_id: string;
  branch_code: string;
  status: PurchaseOrderStatus;
  currency_code: string;
  total_amount: number;
  expected_delivery_date?: string | null;
  notes?: string | null;
  created_by?: string | null;
  approved_by?: string | null;
  version: number;
  created_at: string;
  items: PurchaseOrderItem[];
}

export interface PurchaseOrderCreateInput {
  supplier_id: string;
  branch_code?: string;
  currency_code?: string;
  expected_delivery_date?: string;
  notes?: string;
  items: PurchaseOrderItemInput[];
}

export type PurchaseOrderAction = 'submit' | 'approve' | 'receive' | 'cancel';

export type PurchaseRequisitionStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'CONVERTED' | 'CANCELLED';
export type SupplierQuotationStatus = 'RECEIVED' | 'UNDER_REVIEW' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED';
export type GRNStatus = 'RECEIVED' | 'INSPECTION_PENDING' | 'INSPECTION_COMPLETE' | 'DISPUTED' | 'CLOSED';
export type InspectionStatus = 'PENDING' | 'IN_PROGRESS' | 'PASSED' | 'FAILED' | 'CONDITIONAL';
export type SupplierInvoiceStatus = 'PENDING' | 'MATCHED' | 'DISPUTED' | 'APPROVED' | 'PAID' | 'CANCELLED';
export type InvoiceMatchStatus = 'UNMATCHED' | 'TWO_WAY_MATCH' | 'THREE_WAY_MATCH' | 'EXCEPTION';
export type PurchaseReturnStatus = 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'IN_TRANSIT' | 'RECEIVED_BY_SUPPLIER' | 'CREDIT_NOTED' | 'CLOSED';
export type ReturnStatus = PurchaseReturnStatus;
export type ReturnType = 'QUALITY' | 'WRONG_ITEM' | 'EXCESS_QTY' | 'DAMAGED' | 'OTHER';

export type PurchaseRequisition = PurchaseRequisitionResponse;
export type SupplierQuotation = SupplierQuotationResponse;
export type GoodsReceiptNote = GRNResponse;
export type IncomingInspection = IncomingInspectionResponse;
export type SupplierInvoice = SupplierInvoiceResponse;
export type PurchaseReturn = PurchaseReturnResponse;
export type Warehouse = WarehouseResponse;

export interface PurchaseRequisitionResponse {
  id: string;
  pr_number: string;
  department?: string;
  priority: string;
  status: PurchaseRequisitionStatus | string;
  required_date?: string;
  notes?: string;
  created_at: string;
  items?: Array<{ id?: string; material_code: string; description: string; unit_of_measure: string; requested_qty: number; estimated_unit_price?: number }>;
}

export interface SupplierQuotationResponse {
  id: string;
  quotation_number: string;
  supplier_id: string;
  requisition_id?: string;
  status: SupplierQuotationStatus | string;
  currency_code: string;
  total_amount: number;
  valid_until: string;
  received_at?: string;
  items?: Array<{ id?: string; material_code: string; description: string; unit_of_measure: string; quoted_qty: number; unit_price: number; lead_time_days?: number }>;
}

export interface GRNResponse {
  id: string;
  grn_number: string;
  purchase_order_id: string;
  supplier_id: string;
  warehouse_id?: string;
  status: GRNStatus | string;
  carrier?: string;
  delivery_note_ref?: string;
  received_at: string;
  items?: Array<{ id?: string; purchase_order_item_id: string; material_code: string; received_qty: number; accepted_qty: number; rejected_qty: number; unit_of_measure: string; batch_no?: string }>;
}

export interface IncomingInspectionResponse {
  id: string;
  inspection_number: string;
  grn_id: string;
  grn_item_id: string;
  status: InspectionStatus | string;
  sampled_qty: number;
  passed_qty: number;
  failed_qty: number;
  defect_codes?: string;
  remarks?: string;
  requires_rework: boolean;
  inspected_at: string;
}

export interface SupplierInvoiceResponse {
  id: string;
  invoice_number: string;
  supplier_id: string;
  purchase_order_id?: string;
  grn_id?: string;
  invoice_date: string;
  due_date?: string;
  currency_code: string;
  total_amount: number;
  tax_amount: number;
  status: SupplierInvoiceStatus | string;
  match_status: InvoiceMatchStatus | string;
  notes?: string;
}

export interface PurchaseReturnResponse {
  id: string;
  return_number: string;
  supplier_id: string;
  grn_id?: string;
  purchase_order_id?: string;
  return_type: string;
  status: PurchaseReturnStatus | string;
  return_date: string;
  expected_credit_amount: number;
  actual_credit_amount?: number;
  carrier?: string;
  tracking_number?: string;
  items?: Array<{ id?: string; material_code: string; description: string; unit_of_measure: string; return_qty: number; unit_price: number }>;
}

export interface WarehouseResponse {
  id: string;
  code: string;
  name: string;
  address?: string;
  contact_person?: string;
  contact_phone?: string;
  is_default: boolean;
  active: boolean;
  created_at?: string;
}

export interface RawMaterialMovementResponse {
  id: string;
  material_id: string;
  movement_type: string;
  quantity: number;
  reference_type?: string;
  reference_no?: string;
  from_location?: string;
  to_location?: string;
  batch_no?: string;
  notes?: string;
  created_at: string;
}
