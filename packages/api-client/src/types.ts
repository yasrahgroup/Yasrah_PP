export type UserRole =
  | 'ADMIN'
  | 'MANAGER'
  | 'OPERATOR'
  | 'QC'
  | 'PACKING'
  | 'AUDITOR';

export type OrderStatus = 'DRAFT' | 'READY_FOR_JOB_CARD' | 'IN_PRODUCTION' | 'COMPLETED' | 'CANCELLED';
export type JobCardStatus = 'OPEN' | 'IN_PRODUCTION' | 'COMPLETED' | 'LOCKED';
export type StageName =
  | 'CUTTING'
  | 'GRINDING'
  | 'TEMPERING'
  | 'ASSEMBLY'
  | 'QC'
  | 'PACKING';
export type RoutingStepStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'ON_HOLD';
export type ScanAction = 'START' | 'CLOSE';
export type ReworkDisposition = 'REWORK_REQUIRED' | 'RELEASED' | 'SCRAPPED';
export type ReworkDecision = 'RELEASED' | 'REJECTED';
export type MaterialType = 'GLASS_SHEET' | 'SPACER' | 'SEALANT' | 'DESICCANT' | 'PVB_FILM' | 'OTHER';
export type UnitOfMeasure = 'SQM' | 'KG' | 'LITER' | 'METER' | 'PCS' | 'BOX';
export type MovementType = 'RECEIPT' | 'ISSUE' | 'RETURN' | 'ADJUSTMENT' | 'SCRAP';

export interface UserResponse {
  id: string;
  username: string;
  full_name: string;
  role: UserRole | string;
  active: boolean;
  created_at: string;
  tenant_id?: string | null;
  company_id?: string | null;
  permissions?: string[];
}

export interface LoginRequest {
  username: string;
  password: string;
  device_id?: string;
}

export interface RefreshTokenRequest {
  refresh_token: string;
  device_id?: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
  user: UserResponse;
}

export interface CustomerResponse {
  id: string;
  name: string;
  code?: string | null;
  created_at: string;
  version: number;
}

export interface ProjectResponse {
  id: string;
  customer_id: string;
  name: string;
  code?: string | null;
  created_at: string;
  version: number;
}

export interface ProductResponse {
  id: string;
  code: string;
  name: string;
  product_type: string;
  lites_per_unit: number;
  routing_stages: Record<string, unknown>[];
  created_at: string;
  version: number;
}

export interface WorkCenterResponse {
  id: string;
  code: string;
  name: string;
  stage: StageName | string;
  active: boolean;
  created_at: string;
  version: number;
}

export interface ProductionOrderResponse {
  id: string;
  order_no: string;
  customer_id: string;
  project_id?: string | null;
  product_id: string;
  glass_spec: string;
  width_mm: number;
  height_mm: number;
  quantity: number;
  area_m2: number;
  delivery_date: string;
  drawing_ref?: string | null;
  instructions?: string | null;
  status: OrderStatus | string;
  created_by: string;
  created_at: string;
  version: number;
  customer_name?: string | null;
  project_name?: string | null;
  product_name?: string | null;
  product_code?: string | null;
  lites_per_unit?: number | null;
  job_card_no?: string | null;
  job_card_id?: string | null;
}

export interface ProductionOrderCreate {
  customer_id: string;
  project_id?: string | null;
  product_id: string;
  glass_spec: string;
  width_mm: number;
  height_mm: number;
  quantity: number;
  delivery_date: string;
  drawing_ref?: string;
  instructions?: string;
  lites_per_unit?: number;
}

export interface ProductionOrderUpdate {
  glass_spec?: string;
  width_mm?: number;
  height_mm?: number;
  quantity?: number;
  delivery_date?: string;
  drawing_ref?: string;
  instructions?: string;
  status?: OrderStatus | string;
  expected_version?: number;
}

export interface ProductionOrderListResponse {
  items: ProductionOrderResponse[];
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
}

export interface JobCardResponse {
  id: string;
  job_card_no: string;
  production_order_id: string;
  qr_token: string;
  status: JobCardStatus | string;
  created_at: string;
  closed_at?: string | null;
  qr_expires_at?: string | null;
  version: number;
}

export interface RoutingStepSummary {
  id: string;
  sequence: number;
  stage: StageName | string;
  work_center_id: string;
  work_center_code: string;
  work_center_name: string;
  planned_qty: number;
  qty_unit: string;
  status: RoutingStepStatus | string;
  completed_qty: number;
  start_at?: string | null;
  end_at?: string | null;
  operator_name?: string | null;
  version: number;
}

export interface JobCardDetailResponse extends JobCardResponse {
  production_order?: ProductionOrderResponse | null;
  customer_name?: string | null;
  project_name?: string | null;
  product_name?: string | null;
  product_code?: string | null;
  lites_per_unit?: number | null;
  routing_steps: RoutingStepSummary[];
}

export interface QrResponse {
  qr_url: string;
  qr_token: string;
  job_card_no: string;
  qr_expires_at?: string | null;
}

export interface JobCardCloseResponse {
  success: boolean;
  message: string;
  job_card_no: string;
  incomplete_steps: string[];
}

export interface ScanRequest {
  qr_token: string;
  station_code: string;
  action: ScanAction;
  completed_qty?: number;
  rejected_qty?: number;
  breakage_qty?: number;
  batch_no?: string;
  comments?: string;
}

export interface ScanResponse {
  accepted: boolean;
  job_card_no: string;
  stage: string;
  status: string;
  server_time: string;
  routing_step_id: string;
}

export interface LookupStepInfo {
  id: string;
  sequence: number;
  stage: string;
  work_center_code: string;
  work_center_name: string;
  planned_qty: number;
  qty_unit: string;
  status: string;
  has_active_start: boolean;
  start_time?: string | null;
}

export interface ScanLookupResponse {
  job_card_id: string;
  job_card_no: string;
  qr_token: string;
  status: string;
  stage?: string | null;
  suggested_action?: ScanAction | string | null;
  order_no?: string | null;
  customer_name?: string | null;
  product_name?: string | null;
  dimensions?: string | null;
  order_quantity: number;
  total_area: number;
  current_step?: LookupStepInfo | null;
}

export interface ScanEventResponse {
  id: number;
  event_uuid: string;
  job_card_id?: string | null;
  routing_step_id?: string | null;
  work_center_id: string;
  operator_id?: string | null;
  action: ScanAction | string;
  scanned_at: string;
  accepted: boolean;
  reason?: string | null;
  operator_name?: string | null;
  work_center_code?: string | null;
  stage?: string | null;
  job_card_no?: string | null;
}

export interface HoldItemCreate {
  reference_no: string;
  quantity: number;
  reason: string;
}

export interface QcInspectionCreate {
  job_card_id: string;
  checked_qty: number;
  approved_qty: number;
  hold_qty: number;
  comments?: string;
  holds?: HoldItemCreate[];
}

export interface QcInspectionResponse {
  id: string;
  routing_step_id: string;
  inspector_id: string;
  checked_qty: number;
  approved_qty: number;
  hold_qty: number;
  comments?: string | null;
  inspected_at: string;
  packable_balance: number;
}

export interface ReworkItemResponse {
  id: string;
  qc_inspection_id: string;
  reference_no: string;
  quantity: number;
  reason: string;
  disposition: ReworkDisposition | string;
  corrective_action?: string | null;
  reinspected_by?: string | null;
  decision?: string | null;
  comments?: string | null;
  released_at?: string | null;
  version: number;
}

export interface ReworkResolution {
  corrective_action: string;
  decision: ReworkDecision;
  comments?: string;
  expected_version?: number;
}

export interface PackingBatchCreate {
  job_card_id: string;
  station_code: string;
  rack_no: string;
  packed_qty: number;
  comments?: string;
}

export interface PackingBatchResponse {
  id: string;
  routing_step_id: string;
  operator_id: string;
  rack_no: string;
  packed_qty: number;
  comments?: string | null;
  packed_at: string;
}

export interface PackingBalanceResponse {
  qc_approved: number;
  total_packed: number;
  packable_balance: number;
}

export interface WorkflowSummaryItem {
  job_card_id: string;
  job_card_no: string;
  production_order_id: string;
  order_no?: string | null;
  customer_name?: string | null;
  product_name?: string | null;
  quantity: number;
  status: string;
  current_stage: string;
  progress_pct: number;
  pending_rework_count: number;
  packable_balance: number;
  created_at: string;
  version: number;
}

export interface WorkflowDetailResponse {
  job_card: JobCardDetailResponse;
  inspections: QcInspectionResponse[];
  rework_items: ReworkItemResponse[];
  packing_batches: PackingBatchResponse[];
  packing_balance: PackingBalanceResponse;
  history: ScanEventResponse[];
}

export interface WorkflowActionRequest {
  action_type: string;
  comment?: string;
  expected_version?: number;
  payload?: Record<string, unknown>;
}

export interface DashboardResponse {
  total_orders: number;
  in_production: number;
  completed: number;
  overdue: number;
  open_job_cards: number;
  pending_approvals: number;
  unread_notifications: number;
  recent_records: ProductionOrderResponse[];
  active_workflows: WorkflowSummaryItem[];
}

export interface NotificationResponse {
  id: string;
  title: string;
  body: string;
  category: string;
  entity_type?: string | null;
  entity_id?: string | null;
  deep_link?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationResponse[];
  total: number;
  unread_count: number;
}

export interface DeviceRegisterRequest {
  device_id: string;
  platform: 'ios' | 'android' | 'web';
  push_token?: string;
}

export interface DeviceResponse {
  id: string;
  user_id: string;
  device_id: string;
  platform: string;
  is_active: boolean;
  created_at: string;
  last_seen_at: string;
}

export interface SyncPushOperation {
  operation_id: string;
  operation_type: string;
  entity_type: string;
  entity_id?: string;
  expected_version?: number;
  payload: Record<string, unknown>;
}

export interface SyncPushRequest {
  device_id?: string;
  operations: SyncPushOperation[];
}

export interface ConflictInfo {
  entity_type: string;
  entity_id: string;
  expected_version?: number | null;
  current_version?: number | null;
  server_record: Record<string, unknown>;
  message: string;
}

export interface SyncOperationResult {
  operation_id: string;
  status: 'APPLIED' | 'CONFLICT' | 'FAILED' | 'DUPLICATE' | string;
  entity_type: string;
  entity_id?: string | null;
  new_version?: number | null;
  message?: string | null;
  conflict?: ConflictInfo | null;
  data?: Record<string, unknown> | null;
}

export interface SyncPushResponse {
  results: SyncOperationResult[];
  server_cursor: number;
  server_time: string;
}

export interface SyncChangeItem {
  cursor_id: number;
  entity_type: string;
  entity_id: string;
  version: number;
  operation: 'UPSERT' | 'DELETE' | string;
  changed_at: string;
  record?: Record<string, unknown> | null;
}

export interface SyncPullResponse {
  cursor: number;
  next_cursor: number;
  has_more: boolean;
  changes: SyncChangeItem[];
  server_time: string;
}

export interface SyncStatusResponse {
  latest_cursor: number;
  unread_notifications: number;
  recent_operations: Array<{
    operation_id: string;
    entity_type: string;
    entity_id?: string | null;
    operation_type: string;
    status: string;
    created_at: string;
  }>;
  server_time: string;
}

export interface ProductionOrderSummary {
  id: string;
  order_no: string;
  customer_name: string;
  project_name?: string | null;
  product_name: string;
  quantity: number;
  area_m2: number;
  delivery_date: string;
  status: string;
  job_card_no?: string | null;
  job_card_id?: string | null;
  progress_pct: number;
}

export interface ProductionSummaryResponse {
  total_orders: number;
  in_production: number;
  completed: number;
  overdue: number;
  orders: ProductionOrderSummary[];
}

export interface ApiErrorResponse {
  detail?: string;
  message?: string;
  code?: string;
  timestamp?: string;
  field_errors?: Record<string, string>;
}

export interface SyncResolveRequest {
  operation_id: string;
  resolution: 'KEEP_SERVER' | 'FORCE_CLIENT' | 'RETRY';
  merged_payload?: Record<string, unknown>;
}

// Raw Materials, Stock & Cutting Patterns
export interface RawMaterialResponse {
  id: string;
  code: string;
  name: string;
  material_type: MaterialType | string;
  unit_of_measure: UnitOfMeasure | string;
  thickness_mm?: number | null;
  width_mm?: number | null;
  height_mm?: number | null;
  color?: string | null;
  specification?: string | null;
  min_stock_level?: number | null;
  reorder_level?: number | null;
  reorder_quantity?: number | null;
  unit_cost?: number | null;
  currency?: string | null;
  active: boolean;
}

export interface RawMaterialStockEntry {
  id: string;
  material_id: string;
  location?: string | null;
  batch_no?: string | null;
  quantity_on_hand: number;
  quantity_reserved: number;
  quantity_available: number;
  material_code?: string | null;
  material_name?: string | null;
}

export interface StockAvailabilityItem {
  material_id: string;
  material_code: string;
  material_name: string;
  total_on_hand: number;
  total_reserved: number;
  total_available: number;
  unit_of_measure: string;
  low_stock: boolean;
  reorder_needed: boolean;
  stock_entries: RawMaterialStockEntry[];
}

export interface RawMaterialMovementCreate {
  material_id: string;
  stock_entry_id?: string;
  movement_type: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'RETURN' | 'TRANSFER';
  quantity: number;
  reference_type?: string;
  reference_no?: string;
  from_location?: string;
  to_location?: string;
  batch_no?: string;
  notes?: string;
}

export interface CuttingPatternPart {
  id?: string;
  part_name?: string;
  width_mm: number;
  height_mm: number;
  quantity_per_pattern: number;
  sequence?: number;
}

export interface CuttingPatternResponse {
  id: string;
  name: string;
  description?: string | null;
  sheet_width_mm: number;
  sheet_height_mm: number;
  sheet_thickness_mm: number;
  glass_spec?: string | null;
  parts?: CuttingPatternPart[];
  created_at?: string;
}

// Operations Management: Shift Handovers & Work Center Downtime
export interface ShiftHandoverResponse {
  id: string;
  shift_date: string;
  shift_name: string;
  from_shift: string;
  to_shift: string;
  work_center_id?: string | null;
  outgoing_notes: string;
  incoming_notes: string;
  open_issues: string;
  safety_notes: string;
  handed_over_by?: string | null;
  created_at: string;
}

export interface ShiftHandoverCreate {
  shift_date: string;
  shift_name: string;
  from_shift: string;
  to_shift: string;
  work_center_id?: string;
  outgoing_notes: string;
  incoming_notes: string;
  open_issues: string;
  safety_notes: string;
}

export interface WorkCenterDowntimeResponse {
  id: string;
  work_center_id: string;
  work_center_code: string;
  work_center_name: string;
  reason: string;
  started_at: string;
  ended_at?: string | null;
  notes?: string | null;
  resolution_notes?: string | null;
  reported_by?: string | null;
  duration_minutes?: number | null;
}

export interface WorkCenterDowntimeCreate {
  reason: string;
  started_at: string;
  notes?: string;
}

export interface WorkCenterDowntimeEnd {
  ended_at: string;
  resolution_notes?: string;
}
