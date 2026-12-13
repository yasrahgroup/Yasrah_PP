import api from './client';
import type {
  ApiPayload,
  ApInvoiceRecord,
  AuditLogRecord,
  BalanceSheetReportRecord,
  BankAccountRecord,
  CashFlowReportRecord,
  CoaAccountRecord,
  CreditDebitNoteRecord,
  CrmCommunicationRecord,
  CrmCustomerHistoryRecord,
  CrmCustomerRecord,
  CrmEnquiryRecord,
  CrmFollowUpRecord,
  CrmLeadRecord,
  DispatchNoteRecord,
  EstimationRecord,
  ExecutiveAnalyticsRecord,
  FinanceExpenseRecord,
  FinanceInvoiceRecord,
  FinanceSettingsRecord,
  FinanceSummaryRecord,
  GlassRemnantRecord,
  HandoverChecklistRecord,
  HandoverDetailRecord,
  InstallationSnagRecord,
  InstallationTaskRecord,
  InstallationTeamRecord,
  InventoryRackRecord,
  InventoryReconciliationReportRecord,
  JournalEntryRecord,
  MaterialConsumptionRecord,
  MaterialConsumptionSummaryRecord,
  PlanningCapacityRecord,
  PlanningMachineRecord,
  PlanningScheduleRecord,
  PlanningTerminalRecord,
  ProfitAndLossReportRecord,
  ProjectDetailsRecord,
  RemnantMatchRecord,
  RemnantYieldReportRecord,
  SalesEnquiryRecord,
  SalesOrderRecord,
  SalesPipelineRecord,
  SalesQuotationRecord,
  SiteSurveyDetailRecord,
  SiteSurveyRecord,
  StockAdjustmentRequestRecord,
  TaxConfigRecord,
  TeamMemberRecord,
  TrialBalanceReportRecord,
  VatReturnRecord,
} from './endpointTypes';
import type {
  CustomerResponse,
  JobCardCloseResponse,
  JobCardDetailResponse,
  JobCardResponse,
  PackingBalanceResponse,
  PackingBatchCreate,
  PackingBatchResponse,
  ProductionOrderCreate,
  ProductionOrderListResponse,
  ProductionOrderResponse,
  ProductionSummaryResponse,
  ProductResponse,
  ProjectResponse,
  QcInspectionCreate,
  QcInspectionResponse,
  QrResponse,
  ReworkItemResponse,
  ReworkResolution,
  ScanEventResponse,
  ScanLookupResponse,
  ScanRequest,
  ScanResponse,
  TokenResponse,
  UserResponse,
  WorkCenterResponse,
} from '@yasrah/api-client';

// Auth
export interface AuthTokenResponse {
  access_token: string | null;
  token_type?: string | null;
  expires_in?: number | null;
  refresh_token?: string | null;
  user?: UserResponse | null;
  mfa_required?: boolean;
  mfa_challenge_token?: string | null;
}

export interface MfaSetupResponse {
  secret?: string;
  otpauth_uri?: string;
  qr_uri?: string;
  manual_entry_key?: string;
}

export interface UserSessionItem {
  id: string;
  device_id?: string | null;
  ip_address?: string | null;
  user_agent?: string | null;
  created_at: string;
  expires_at: string;
  current?: boolean;
}

export const authApi = {
  login: (username: string, password: string) =>
    api.post<AuthTokenResponse>('/api/v1/auth/login', { username, password }),
  mfaVerify: (mfa_challenge_token: string, code: string) =>
    api.post<AuthTokenResponse>('/api/v1/auth/mfa/verify', { mfa_challenge_token, code }),
  mfaSetup: () => api.post<MfaSetupResponse>('/api/v1/auth/mfa/setup'),
  mfaConfirm: (code: string) =>
    api.post<{ mfa_enabled: boolean; message?: string }>('/api/v1/auth/mfa/confirm', { code }),
  changePassword: (current_password: string, new_password: string) =>
    api.post<{ message: string }>('/api/v1/auth/change-password', { current_password, new_password }),
  requestPasswordReset: (username_or_email: string) =>
    api.post<{ message: string; reset_token?: string }>('/api/v1/auth/password-reset/request', {
      username_or_email,
      username: username_or_email,
    }),
  confirmPasswordReset: (token: string, new_password: string) =>
    api.post<{ message: string }>('/api/v1/auth/password-reset/confirm', { token, new_password }),
  listSessions: () => api.get<UserSessionItem[]>('/api/v1/auth/sessions'),
  revokeSession: (id: string) => api.delete<{ message?: string }>(`/api/v1/auth/sessions/${id}`),
  me: () => api.get<UserResponse>('/api/v1/auth/me'),
  refresh: (refresh_token: string) =>
    api.post<TokenResponse>('/api/v1/auth/refresh', { refresh_token }),
  logout: (refresh_token?: string | null) =>
    api.post<{ message: string }>('/api/v1/auth/logout', refresh_token ? { refresh_token } : {}),
};

// Customers
export const customersApi = {
  list: (search?: string) =>
    api.get<CustomerResponse[]>('/api/v1/customers', { params: { search } }),
  create: (data: { name: string; code?: string }) =>
    api.post<CustomerResponse>('/api/v1/customers', data),
  get: (id: string) => api.get<CustomerResponse>(`/api/v1/customers/${id}`),
  delete: (id: string) => api.delete<void>(`/api/v1/customers/${id}`),
};

// Projects
export const projectsApi = {
  list: (customer_id?: string, search?: string) =>
    api.get<ProjectResponse[]>('/api/v1/projects', { params: { customer_id, search } }),
  create: (data: { customer_id: string; name: string; code?: string }) =>
    api.post<ProjectResponse>('/api/v1/projects', data),
  get: (id: string) => api.get<ProjectResponse>(`/api/v1/projects/${id}`),
  delete: (id: string) => api.delete<void>(`/api/v1/projects/${id}`),
};

// Products
export const productsApi = {
  list: (search?: string) =>
    api.get<ProductResponse[]>('/api/v1/products', { params: { search } }),
  create: (data: { code: string; name: string; product_type: string; lites_per_unit?: number }) =>
    api.post<ProductResponse>('/api/v1/products', data),
  get: (id: string) => api.get<ProductResponse>(`/api/v1/products/${id}`),
  delete: (id: string) => api.delete<void>(`/api/v1/products/${id}`),
};

// Work Centers
export const workCentersApi = {
  list: (active?: boolean) =>
    api.get<WorkCenterResponse[]>('/api/v1/work-centers', { params: { active } }),
  create: (data: { code: string; name: string; stage: string; active?: boolean }) =>
    api.post<WorkCenterResponse>('/api/v1/work-centers', data),
  get: (id: string) => api.get<WorkCenterResponse>(`/api/v1/work-centers/${id}`),
  delete: (id: string) => api.delete<void>(`/api/v1/work-centers/${id}`),
};

// Production Orders
export const ordersApi = {
  list: (params?: { status?: string; search?: string; page?: number; page_size?: number }) =>
    api.get<ProductionOrderListResponse>('/api/v1/orders', { params }),
  create: (data: ProductionOrderCreate) =>
    api.post<ProductionOrderResponse>('/api/v1/orders', data),
  get: (id: string) => api.get<ProductionOrderResponse>(`/api/v1/orders/${id}`),
  generateJobCard: (id: string) => api.post<JobCardResponse>(`/api/v1/orders/${id}/job-card`),
  getJobCardQR: (id: string) => api.get<QrResponse>(`/api/v1/orders/${id}/job-card/qr`),
};

// Job Cards
export const jobCardsApi = {
  list: (status?: string) => api.get<JobCardResponse[]>('/api/v1/job-cards', { params: { status } }),
  get: (id: string) => api.get<JobCardDetailResponse>(`/api/v1/job-cards/${id}`),
  getQR: (id: string) => api.get<QrResponse>(`/api/v1/job-cards/${id}/qr`),
  close: (id: string) => api.post<JobCardCloseResponse>(`/api/v1/job-cards/${id}/close`),
  getAuditEvents: (id: string) =>
    api.get<ScanEventResponse[]>(`/api/v1/job-cards/${id}/audit-events`),
};

// Scans
export const scansApi = {
  submit: (data: ScanRequest) => api.post<ScanResponse>('/api/v1/scans', data),
  lookup: (qr_token: string, station_code?: string) =>
    api.get<ScanLookupResponse>(`/api/v1/scans/lookup/${encodeURIComponent(qr_token)}`, {
      params: station_code ? { station_code } : undefined,
    }),
  audit: (params?: {
    job_card_no?: string;
    station_code?: string;
    action?: string;
    accepted?: boolean;
    limit?: number;
  }) => api.get<ScanEventResponse[]>('/api/v1/scans/audit', { params }),
};

// QC
export const qcApi = {
  createInspection: (data: QcInspectionCreate) =>
    api.post<QcInspectionResponse>('/api/v1/qc/inspections', data),
  listInspections: (jobCardId: string) =>
    api.get<QcInspectionResponse[]>(`/api/v1/qc/${jobCardId}/inspections`),
  getPackableBalance: (jobCardId: string) =>
    api.get<{ packable_balance: number }>(`/api/v1/qc/${jobCardId}/packable-balance`),
  listRework: (jobCardId: string) =>
    api.get<ReworkItemResponse[]>(`/api/v1/qc/${jobCardId}/rework`),
  listAllRework: (disposition?: string) =>
    api.get<ReworkItemResponse[]>('/api/v1/qc/rework', { params: disposition ? { disposition } : undefined }),
  resolveRework: (reworkId: string, data: ReworkResolution) =>
    api.post<ReworkItemResponse>(`/api/v1/qc/rework/${reworkId}/resolve`, data),
};

// Packing
export const packingApi = {
  createBatch: (data: PackingBatchCreate) =>
    api.post<PackingBatchResponse>('/api/v1/packing/batches', data),
  listBatches: (jobCardId: string) =>
    api.get<PackingBatchResponse[]>(`/api/v1/packing/${jobCardId}/batches`),
  getBalance: (jobCardId: string) =>
    api.get<PackingBalanceResponse>(`/api/v1/packing/${jobCardId}/balance`),
};

// Reports
export const reportsApi = {
  getProductionSummary: (params?: {
    customer_id?: string;
    status?: string;
    date_from?: string;
    date_to?: string;
  }) => api.get<ProductionSummaryResponse>('/api/v1/reports/production-summary', { params }),
  getAuditEvents: (jobCardId: string) =>
    api.get<ScanEventResponse[]>(`/api/v1/reports/job-card/${jobCardId}/audit`),
};

// Notifications
export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category?: string;
  entity_type?: string;
  entity_id?: string;
  deep_link?: string;
  is_read: boolean;
  read_at?: string;
  created_at: string;
}

export interface NotificationListResponse {
  items: NotificationItem[];
  total: number;
  unread_count: number;
}

export const notificationsApi = {
  list: (params?: { page?: number; page_size?: number }) =>
    api.get<NotificationListResponse>('/api/v1/notifications', { params }),
  markRead: (id: string) =>
    api.post<NotificationItem>(`/api/v1/notifications/${id}/read`),
};

// Raw Materials & Stock
export interface RawMaterialItem {
  id: string;
  code: string;
  name: string;
  material_type: string;
  unit_of_measure: string;
  thickness_mm?: number;
  width_mm?: number;
  height_mm?: number;
  color?: string;
  specification?: string;
  min_stock_level?: number;
  reorder_level?: number;
  reorder_quantity?: number;
  unit_cost?: number;
  currency?: string;
  active: boolean;
}

export interface RawMaterialStockEntry {
  id: string;
  material_id: string;
  location?: string;
  batch_no?: string;
  quantity_on_hand: number;
  quantity_reserved: number;
  quantity_available: number;
  material_code?: string;
  material_name?: string;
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

export const rawMaterialsApi = {
  list: (params?: { material_type?: string; active?: boolean; search?: string }) =>
    api.get<RawMaterialItem[]>('/api/v1/raw-materials', { params }),
  getAvailability: (params?: { material_type?: string; low_stock_only?: boolean }) =>
    api.get<StockAvailabilityItem[]>('/api/v1/raw-materials/availability', { params }),
  createMovement: (data: RawMaterialMovementCreate) =>
    api.post('/api/v1/raw-materials/movements', data),
};

export interface CuttingPatternPart {
  id?: string;
  part_name?: string;
  width_mm: number;
  height_mm: number;
  quantity_per_pattern: number;
  sequence?: number;
}

export interface CuttingPattern {
  id?: string;
  name?: string;
  description?: string;
  sheet_width_mm: number;
  sheet_height_mm: number;
  sheet_thickness_mm: number;
  glass_spec?: string;
  parts?: CuttingPatternPart[];
  created_at?: string;
}

export interface CuttingPatternCreate {
  name: string;
  description?: string;
  sheet_width_mm: number;
  sheet_height_mm: number;
  sheet_thickness_mm: number;
  glass_spec?: string;
  parts: CuttingPatternPart[];
}

export const cuttingPatternsApi = {
  list: (search?: string) =>
    api.get<CuttingPattern[]>('/api/v1/raw-materials/cutting-patterns', { params: { search } }),
  get: (id: string) => api.get<CuttingPattern>(`/api/v1/raw-materials/cutting-patterns/${id}`),
  create: (data: CuttingPatternCreate) =>
    api.post<CuttingPattern>('/api/v1/raw-materials/cutting-patterns', data),
};

export interface ShiftHandover {
  id: string;
  shift_date: string;
  shift_name: string;
  from_shift: string;
  to_shift: string;
  work_center_id?: string;
  outgoing_notes: string;
  incoming_notes: string;
  open_issues: string;
  safety_notes: string;
  handed_over_by?: string;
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

export const shiftHandoversApi = {
  list: () => api.get<ShiftHandover[]>('/api/v1/shift-handovers'),
  create: (data: ShiftHandoverCreate) =>
    api.post<ShiftHandover>('/api/v1/shift-handovers', data),
};

export interface WorkCenterDowntime {
  id: string;
  work_center_id: string;
  work_center_code: string;
  work_center_name: string;
  reason: string;
  started_at: string;
  ended_at?: string | null;
  notes?: string;
  resolution_notes?: string;
  reported_by?: string;
  duration_minutes?: number;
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

export const workCenterDowntimeApi = {
  list: (params?: { work_center_id?: string; from?: string; to?: string }) =>
    api.get<WorkCenterDowntime[]>('/api/v1/work-centers/downtime', { params }),
  start: (workCenterId: string, data: WorkCenterDowntimeCreate) =>
    api.post<WorkCenterDowntime>(`/api/v1/work-centers/${workCenterId}/downtime`, data),
  end: (id: string, data: WorkCenterDowntimeEnd) =>
    api.patch<WorkCenterDowntime>(`/api/v1/work-centers/downtime/${id}/end`, data),
};

// Centralized Feature Management & Platform Super Admin (snake_case matching backend Jackson)
export interface EffectiveFeatureItem {
  feature_key: string;
  name: string;
  description: string;
  parent_module: string;
  parent_feature_key?: string | null;
  category: string;
  is_module: boolean;
  globally_enabled: boolean;
  tenant_enabled: boolean;
  effective_enabled: boolean;
  availability_status: string;
  dependencies: string[];
  ui_navigation: string[];
  config: Record<string, unknown>;
  effective_from?: string | null;
  effective_until?: string | null;
}

export interface EffectiveFeatureSetResponse {
  tenant_id: string;
  config_version: number;
  is_demo: boolean;
  features: Record<string, boolean>;
  details: EffectiveFeatureItem[];
  company_capabilities: Record<string, unknown>;
}

export interface CompanySummary {
  id: string;
  slug: string;
  name: string;
  status: string;
  subscription_tier: string;
  is_demo: boolean;
  config_version: number;
  contact_email?: string | null;
  custom_domain?: string | null;
  deployment_url?: string | null;
  active_users: number;
  created_at: string;
  updated_at: string;
}

export interface PlatformDashboard {
  total_companies: number;
  active_companies: number;
  suspended_companies: number;
  deactivated_companies: number;
  demo_companies: number;
  total_users: number;
  registered_features: number;
  recent_audit_count: number;
}

export interface FeatureHistoryItem {
  id: string;
  tenant_id: string;
  config_version: number;
  feature_key: string;
  action: string;
  previous_enabled?: boolean | null;
  new_enabled?: boolean | null;
  changed_by_username?: string | null;
  reason?: string | null;
  created_at: string;
}

export const featuresApi = {
  getEffective: () => api.get<EffectiveFeatureSetResponse>('/api/v1/features/effective'),
  getEnabledMap: () => api.get<Record<string, boolean>>('/api/v1/features/enabled'),
};

export interface TenantLanguageResponse {
  language: 'en' | 'ar';
  direction: 'ltr' | 'rtl';
}

export const languageApi = {
  get: () => api.get<TenantLanguageResponse>('/api/v1/tenants/language'),
  set: (language: 'en' | 'ar') =>
    api.post<TenantLanguageResponse>('/api/v1/tenants/language', { language }),
};

export interface FeatureRegistryItem {
  feature_key: string;
  name: string;
  description: string;
  parent_module: string;
  parent_feature_key?: string | null;
  category: string;
  is_module: boolean;
  default_available: boolean;
  globally_enabled: boolean;
  dependencies: string[];
  api_permissions: string[];
  ui_navigation: string[];
  status: string;
  metadata?: Record<string, unknown>;
  sort_order: number;
}

export interface RegisterFeaturePayload {
  feature_key: string;
  name: string;
  description?: string;
  parent_module: string;
  parent_feature_key?: string | null;
  category: string;
  is_module: boolean;
  default_available: boolean;
  dependencies: string[];
  api_permissions: string[];
  ui_navigation: string[];
  status: string;
  metadata?: Record<string, unknown>;
  sort_order: number;
}

export interface CompanyHealthResponse {
  company_id: string;
  company_name: string;
  status: string;
  config_version: number;
  active_users: number;
  enabled_feature_count: number;
  healthy: boolean;
  checked_at: string;
}

export interface PlatformAdminUserItem {
  id: string;
  username: string;
  full_name: string;
  role?: string;
  active: boolean;
  created_at: string;
}

export interface PlatformAuditLogItem {
  id: number;
  user_id?: string;
  username?: string;
  actor_role?: string;
  company_id?: string;
  module_name?: string;
  feature_key?: string;
  previous_value?: string;
  new_value?: string;
  correlation_id?: string;
  reason?: string;
  action_source?: string;
  outcome?: string;
  event_type: string;
  ip_address?: string;
  details?: Record<string, unknown>;
  created_at: string;
}

export interface CrossCompanyGrantItem {
  id: string;
  admin_user_id?: string;
  admin_username: string;
  target_tenant_id: string;
  reason: string;
  granted_at: string;
  expires_at: string;
  revoked_at?: string | null;
}

export interface PlatformConfigItem {
  config_key: string;
  config_value: string | null;
  value_type?: string;
  category?: string;
  description?: string | null;
  is_secret?: boolean;
  updated_by?: string | null;
  updated_at?: string | null;
}

export interface PlatformSystemHealthResponse {
  status: string;
  checked_at: string;
  uptime_seconds?: number;
  version?: string;
  database?: {
    status: string;
    latency_ms?: number;
    active_connections?: number;
    idle_connections?: number;
    max_connections?: number;
    threads_awaiting?: number;
  };
  redis?: {
    status: string;
    latency_ms?: number;
    connected?: boolean;
    error?: string;
  };
  jvm?: {
    heap_used_mb?: number;
    heap_max_mb?: number;
    heap_usage_pct?: number;
    active_threads?: number;
    available_processors?: number;
    java_version?: string;
  };
  outbox?: {
    pending_count?: number;
    failed_count?: number;
    dlq_count?: number;
  };
}

export const platformApi = {
  getDashboard: () => api.get<PlatformDashboard>('/api/v1/platform/dashboard'),
  listCompanies: () => api.get<CompanySummary[]>('/api/v1/platform/companies'),
  getCompany: (companyId: string) => api.get<CompanySummary>(`/api/v1/platform/companies/${companyId}`),
  createCompany: (data: {
    slug: string;
    name: string;
    subscription_tier?: string;
    plan_code?: string;
    is_demo?: boolean;
    contact_email?: string;
    custom_domain?: string;
    deployment_url?: string;
    admin_username?: string;
    admin_full_name?: string;
    admin_password?: string;
  }) => api.post<CompanySummary>('/api/v1/platform/companies', data),
  updateCompanyStatus: (companyId: string, status: string, reason?: string, customDomain?: string, deploymentUrl?: string) =>
    api.patch<CompanySummary>(`/api/v1/platform/companies/${companyId}/status`, {
      status,
      reason,
      custom_domain: customDomain,
      deployment_url: deploymentUrl,
    }),
  getCompanyHealth: (companyId: string) =>
    api.get<CompanyHealthResponse>(`/api/v1/platform/companies/${companyId}/health`),
  listFeatureRegistry: () =>
    api.get<FeatureRegistryItem[]>('/api/v1/platform/features/registry'),
  registerFeature: (data: RegisterFeaturePayload) =>
    api.post<FeatureRegistryItem>('/api/v1/platform/features/registry', data),
  getCompanyFeatures: (companyId: string) =>
    api.get<EffectiveFeatureSetResponse>(`/api/v1/platform/companies/${companyId}/features`),
  updateCompanyFeatures: (
    companyId: string,
    data: {
      features: Array<{ feature_key: string; enabled: boolean; availability_status?: string }>;
      company_capabilities?: Record<string, unknown>;
      reason?: string;
    }
  ) => api.put<EffectiveFeatureSetResponse>(`/api/v1/platform/companies/${companyId}/features`, data),
  applyDemoPreset: (companyId: string, preset: string) =>
    api.post<EffectiveFeatureSetResponse>(`/api/v1/platform/companies/${companyId}/features/demo-preset?preset=${encodeURIComponent(preset)}`),
  getCompanyFeatureHistory: (companyId: string) =>
    api.get<FeatureHistoryItem[]>(`/api/v1/platform/companies/${companyId}/features/history`),
  toggleGlobalFeature: (featureKey: string, enabled: boolean, reason?: string) =>
    api.put<Record<string, boolean>>(`/api/v1/platform/features/${encodeURIComponent(featureKey)}`, { enabled, reason }),
  listPlatformAdmins: () =>
    api.get<PlatformAdminUserItem[]>('/api/v1/platform/admins'),
  createPlatformAdmin: (data: { username: string; full_name: string; password: string; role?: string }) =>
    api.post<PlatformAdminUserItem>('/api/v1/platform/admins', data),
  setPlatformAdminActive: (userId: string, active: boolean) =>
    api.patch<PlatformAdminUserItem>(`/api/v1/platform/admins/${userId}/status`, { active }),
  listAuditLogs: (params?: { companyId?: string; eventType?: string; outcome?: string; limit?: number } | number) => {
    const query = typeof params === 'number' ? { limit: params } : (params ?? { limit: 50 });
    return api.get<PlatformAuditLogItem[]>('/api/v1/platform/audit-logs', { params: query });
  },
  exportAuditLogsCsv: (params?: { companyId?: string; eventType?: string; outcome?: string; limit?: number }) =>
    api.get<string>('/api/v1/platform/audit-logs/export', {
      params,
      responseType: 'text',
    }),
  listCrossCompanyGrants: () =>
    api.get<CrossCompanyGrantItem[]>('/api/v1/platform/cross-company-access'),
  grantCrossCompanyAccess: (data: { target_tenant_id: string; reason: string; duration_minutes?: number }) =>
    api.post<CrossCompanyGrantItem>('/api/v1/platform/cross-company-access', data),
  revokeCrossCompanyGrant: (grantId: string) =>
    api.delete<void>(`/api/v1/platform/cross-company-access/${grantId}`),
  inspectTenantDiagnostic: (tenantId: string, endpoint: string) =>
    api.get<unknown>(endpoint, { headers: { 'X-Tenant-Id': tenantId } }),
  getPlatformConfig: () => api.get<PlatformConfigItem[]>('/api/v1/platform/config'),
  updatePlatformConfig: (configKey: string, data: { config_value: string; description?: string }) =>
    api.put<PlatformConfigItem>(`/api/v1/platform/config/${encodeURIComponent(configKey)}`, data),
  getSystemHealth: () => api.get<PlatformSystemHealthResponse>('/api/v1/platform/system-health'),
  listGlobalUsers: (params: {
    search?: string;
    companyId?: string;
    role?: string;
    department?: string;
    status?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    size?: number;
  }) => api.get<{ items: GlobalUserItem[]; total: number; page: number; size: number }>('/api/v1/platform/users', { params }),
  inspectGlobalUser: (userId: string) =>
    api.get<GlobalUserProfile>(`/api/v1/platform/users/${userId}`),
  updateGlobalUserStatus: (userId: string, data: { status?: string; mfa_enabled?: boolean }) =>
    api.patch<GlobalUserItem>(`/api/v1/platform/users/${userId}/status`, data),
  revokeUserSessions: (userId: string) =>
    api.post<{ user_id: string; revoked_sessions: number }>(`/api/v1/platform/users/${userId}/revoke-sessions`),
  listPlatformRoles: () =>
    api.get<RbacRoleItem[]>('/api/v1/platform/roles'),
  listCompanyRbacRolesForPlatform: (companyId: string) =>
    api.get<RbacRoleItem[]>(`/api/v1/platform/companies/${companyId}/roles`),
  createPlatformRole: (data: SaveRbacRolePayload) =>
    api.post<RbacRoleItem>('/api/v1/platform/roles', data),
  updatePlatformRole: (roleId: string, data: SaveRbacRolePayload) =>
    api.put<RbacRoleItem>(`/api/v1/platform/roles/${roleId}`, data),
  assignGlobalUserRole: (userId: string, data: { role_id: string; department_id?: string; reason?: string }) =>
    api.post<void>(`/api/v1/platform/users/${userId}/roles`, data),
  revokeGlobalUserRole: (userId: string, roleId: string, reason?: string) =>
    api.delete<void>(`/api/v1/platform/users/${userId}/roles/${roleId}`, { params: { reason } }),
  setGlobalUserOverride: (userId: string, data: { module_key: string; action: string; effect: string; data_scope?: string; reason?: string }) =>
    api.post(`/api/v1/platform/users/${userId}/overrides`, data),
  listGlobalRoleHistory: () =>
    api.get<RoleAssignmentHistoryItem[]>('/api/v1/platform/role-history'),
};

export interface GlobalUserItem {
  id: string;
  username: string;
  full_name: string;
  email?: string;
  phone?: string;
  tenant_id?: string | null;
  company_name: string;
  department?: string;
  branch?: string;
  primary_role: string;
  assigned_roles: string[];
  account_status: string;
  active: boolean;
  mfa_enabled: boolean;
  last_login_at?: string;
  created_at: string;
}

export interface EffectivePermissionItem {
  module_key: string;
  action: string;
  allowed: boolean;
  data_scope: string;
  explicitly_denied: boolean;
  source: string;
}

export interface RoleAssignmentHistoryItem {
  id: string;
  user_id: string;
  tenant_id?: string;
  role_id?: string;
  role_code: string;
  action_type: string;
  actor_user_id?: string;
  actor_username?: string;
  reason?: string;
  created_at: string;
}

export interface GlobalUserProfile {
  user: GlobalUserItem;
  effective_permissions: string[];
  module_matrix: Record<string, EffectivePermissionItem>;
  role_history: RoleAssignmentHistoryItem[];
  access_history: Array<{
    id: number;
    event_type: string;
    outcome?: string;
    ip_address?: string;
    created_at: string;
  }>;
}

export interface RolePermissionRule {
  module_key: string;
  action: string;
  effect: 'ALLOW' | 'DENY';
  data_scope: 'OWN' | 'ASSIGNED' | 'DEPARTMENT' | 'BRANCH' | 'COMPANY';
}

export interface RbacRoleItem {
  id: string;
  tenant_id?: string | null;
  code: string;
  name: string;
  description?: string;
  scope: 'PLATFORM' | 'COMPANY';
  hierarchy_level: number;
  is_system: boolean;
  active: boolean;
  permissions: RolePermissionRule[];
}

export interface SaveRbacRolePayload {
  code: string;
  name: string;
  description?: string;
  scope?: string;
  hierarchy_level?: number;
  permissions: RolePermissionRule[];
}

export interface DepartmentItem {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  branch?: string;
  manager_user_id?: string;
  active: boolean;
}

export const authzApi = {
  getCatalog: () =>
    api.get<{
      modules: Array<{ key: string; name: string; featureKey: string }>;
      actions: string[];
      dataScopes: string[];
    }>('/api/v1/authz/catalog'),
  getMyPermissions: (userId?: string) =>
    api.get<{
      userId: string;
      role: string;
      isPlatformRole: boolean;
      permissions: string[];
      moduleMatrix: Record<string, EffectivePermissionItem>;
    }>('/api/v1/authz/permissions', { params: userId ? { userId } : undefined }),
  refresh: () => api.post('/api/v1/authz/refresh'),
};

export const companyAdminApi = {
  listUsers: () => api.get<Array<{ id: string; tenant_id: string; username: string; full_name: string; role: string; active: boolean; created_at: string }>>('/api/v1/company/users'),
  createUser: (data: { username: string; full_name: string; password: string; role: string; custom_permissions?: string[] }) =>
    api.post('/api/v1/company/users', data),
  updateUser: (userId: string, data: { full_name?: string; role?: string; active?: boolean; custom_permissions?: string[] }) =>
    api.patch<{ id: string; active: boolean }>(`/api/v1/company/users/${userId}`, data),
  listRoles: () => api.get<Array<{ id: string; name: string; description?: string; permissions: string[] }>>('/api/v1/company/roles'),
  createRole: (data: { name: string; description?: string; permissions: string[] }) =>
    api.post('/api/v1/company/roles', data),
  listRbacRoles: () => api.get<RbacRoleItem[]>('/api/v1/company/rbac-roles'),
  createRbacRole: (data: SaveRbacRolePayload) => api.post<RbacRoleItem>('/api/v1/company/rbac-roles', data),
  updateRbacRole: (roleId: string, data: SaveRbacRolePayload) => api.put<RbacRoleItem>(`/api/v1/company/rbac-roles/${roleId}`, data),
  assignUserRole: (userId: string, data: { role_id: string; department_id?: string; reason?: string }) =>
    api.post<void>(`/api/v1/company/users/${userId}/roles`, data),
  revokeUserRole: (userId: string, roleId: string, reason?: string) =>
    api.delete<void>(`/api/v1/company/users/${userId}/roles/${roleId}`, { params: { reason } }),
  setUserOverride: (userId: string, data: { module_key: string; action: string; effect: string; data_scope?: string; reason?: string }) =>
    api.post(`/api/v1/company/users/${userId}/overrides`, data),
  listDepartments: () => api.get<DepartmentItem[]>('/api/v1/company/departments'),
  saveDepartment: (data: { code: string; name: string; branch?: string; manager_user_id?: string; active?: boolean }) =>
    api.post<DepartmentItem>('/api/v1/company/departments', data),
  listRoleHistory: () => api.get<RoleAssignmentHistoryItem[]>('/api/v1/company/role-history'),
  listAuditLogs: (limit = 50) => api.get<AuditLogRecord[]>('/api/v1/company/audit-logs', { params: { limit } }),
};

// 7.2 CRM
export const crmApi = {
  listCustomers: (search?: string) => api.get<CrmCustomerRecord[]>('/api/v1/crm/customers', { params: { search } }),
  updateCustomer: (id: string, data: ApiPayload) => api.put<CrmCustomerRecord>(`/api/v1/crm/customers/${id}`, data),
  getCustomerHistory: (id: string) => api.get<CrmCustomerHistoryRecord>(`/api/v1/crm/customers/${id}/history`),
  addContact: (customerId: string, data: ApiPayload) => api.post<Record<string, unknown>>(`/api/v1/crm/customers/${customerId}/contacts`, data),
  deleteContact: (contactId: string) => api.delete<void>(`/api/v1/crm/contacts/${contactId}`),
  addDocument: (customerId: string, data: ApiPayload) => api.post<Record<string, unknown>>(`/api/v1/crm/customers/${customerId}/documents`, data),
  listLeads: (status?: string) => api.get<CrmLeadRecord[]>('/api/v1/crm/leads', { params: { status } }),
  createLead: (data: ApiPayload) => api.post<CrmLeadRecord>('/api/v1/crm/leads', data),
  updateLeadStatus: (id: string, status: string) => api.patch<CrmLeadRecord>(`/api/v1/crm/leads/${id}/status`, { status }),
  convertLead: (id: string) => api.post<CrmCustomerRecord>(`/api/v1/crm/leads/${id}/convert`),
  listEnquiries: () => api.get<CrmEnquiryRecord[]>('/api/v1/crm/enquiries'),
  createEnquiry: (data: ApiPayload) => api.post<CrmEnquiryRecord>('/api/v1/crm/enquiries', data),
  updateEnquiryStatus: (id: string, status: string) => api.patch<CrmEnquiryRecord>(`/api/v1/crm/enquiries/${id}/status`, { status }),
  listFollowUps: () => api.get<CrmFollowUpRecord[]>('/api/v1/crm/follow-ups'),
  createFollowUp: (data: ApiPayload) => api.post<CrmFollowUpRecord>('/api/v1/crm/follow-ups', data),
  completeFollowUp: (id: string, outcome?: string) => api.patch<CrmFollowUpRecord>(`/api/v1/crm/follow-ups/${id}/complete`, { outcome }),
  listCommunications: (customerId?: string) => api.get<CrmCommunicationRecord[]>('/api/v1/crm/communications', { params: { customerId } }),
  logCommunication: (data: ApiPayload) => api.post<CrmCommunicationRecord>('/api/v1/crm/communications', data),
  scoreLead: (leadId: string) =>
    api.get<{
      leadId: string;
      score: number;
      grade: string;
      winProbability: number;
      signals: string[];
      recommendedAction: string;
    }>(`/api/v1/crm/leads/${leadId}/score`),
  listTickets: (status?: string) =>
    api.get<Array<{
      id: string;
      ticketNo: string;
      customerId?: string;
      customerName: string;
      subject: string;
      category: string;
      priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
      slaHours: number;
      assignedTo?: string;
      resolutionNotes?: string;
      createdAt: string;
      resolvedAt?: string | null;
    }>>('/api/v1/crm/tickets', status ? { params: { status } } : undefined),
  createTicket: (data: ApiPayload) => api.post<Record<string, unknown>>('/api/v1/crm/tickets', data),
  resolveTicket: (ticketId: string, resolutionNotes: string) =>
    api.post<Record<string, unknown>>(`/api/v1/crm/tickets/${ticketId}/resolve`, { resolutionNotes }),
  sendWhatsApp: (data: {
    customerId?: string;
    customerName?: string;
    phone: string;
    templateCode?: string;
    message: string;
  }) => api.post<Record<string, unknown>>('/api/v1/crm/communications/whatsapp', data),
  listEmailAutomations: () =>
    api.get<Array<{
      id: string;
      name: string;
      triggerEvent: string;
      templateSubject: string;
      delayHours: number;
      active: boolean;
      sentCount: number;
      openRatePct: number;
      lastRunAt?: string | null;
    }>>('/api/v1/crm/email-automations'),
  toggleEmailAutomation: (id: string, active: boolean) =>
    api.patch<Record<string, unknown>>(`/api/v1/crm/email-automations/${id}`, { active }),
  triggerEmailAutomation: (id: string) =>
    api.post<Record<string, unknown>>(`/api/v1/crm/email-automations/${id}/trigger`),
};

// 7.3 Sales Management
export const salesApi = {
  getPipeline: () => api.get<SalesPipelineRecord>('/api/v1/sales/pipeline'),
  listEnquiries: () => api.get<SalesEnquiryRecord[]>('/api/v1/sales/enquiries'),
  createEnquiry: (data: ApiPayload) => api.post<SalesEnquiryRecord>('/api/v1/sales/enquiries', data),
  listQuotations: () => api.get<SalesQuotationRecord[]>('/api/v1/sales/quotations'),
  getQuotation: (id: string) => api.get<SalesQuotationRecord>(`/api/v1/sales/quotations/${id}`),
  createQuotation: (data: ApiPayload) => api.post<SalesQuotationRecord>('/api/v1/sales/quotations', data),
  reviseQuotation: (id: string, data: ApiPayload) => api.post<SalesQuotationRecord>(`/api/v1/sales/quotations/${id}/revise`, data),
  submitQuotation: (id: string) => api.post<SalesQuotationRecord>(`/api/v1/sales/quotations/${id}/submit`),
  approveQuotation: (id: string) => api.post<SalesQuotationRecord>(`/api/v1/sales/quotations/${id}/approve`),
  sendQuotation: (id: string) => api.post<SalesQuotationRecord>(`/api/v1/sales/quotations/${id}/send`),
  acceptQuotation: (id: string, data?: ApiPayload) => api.post<SalesQuotationRecord>(`/api/v1/sales/quotations/${id}/accept`, data || {}),
  convertQuotationToOrder: (id: string) => api.post<SalesOrderRecord>(`/api/v1/sales/quotations/${id}/convert-to-order`),
  listSalesOrders: () => api.get<SalesOrderRecord[]>('/api/v1/sales/sales-orders'),
  getSalesOrder: (id: string) => api.get<SalesOrderRecord>(`/api/v1/sales/sales-orders/${id}`),
  amendSalesOrder: (id: string, data: ApiPayload) => api.post<SalesOrderRecord>(`/api/v1/sales/sales-orders/${id}/amend`, data),
  releaseToProduction: (id: string) => api.post<SalesOrderRecord>(`/api/v1/sales/sales-orders/${id}/release-to-production`),
  createRecurringOrder: (id: string) => api.post<SalesOrderRecord>(`/api/v1/sales/sales-orders/${id}/recurring`),
  getApprovalThresholds: () =>
    api.get<Array<{
      id: string;
      roleName: string;
      maxDiscountPct: number;
      maxQuoteValue: number;
      escalationTarget: string;
      autoApproveEnabled: boolean;
    }>>('/api/v1/sales/approval-thresholds'),
  updateApprovalThresholds: (thresholds: Array<{
    id: string;
    roleName: string;
    maxDiscountPct: number;
    maxQuoteValue: number;
    escalationTarget: string;
    autoApproveEnabled: boolean;
  }>) => api.put<Record<string, unknown>>('/api/v1/sales/approval-thresholds', { thresholds }),
  getForecast: () =>
    api.get<{
      totalPipelineValue: number;
      weightedPipelineValue: number;
      expectedWinRatePct: number;
      avgDealSize: number;
      monthlyForecast: Array<{ month: string; committed: number; weighted: number; bestCase: number }>;
      stageBreakdown: Array<{ stage: string; count: number; value: number; probabilityPct: number }>;
    }>('/api/v1/sales/forecast'),
  listContracts: () =>
    api.get<Array<{
      id: string;
      contractNo: string;
      title: string;
      customerId?: string;
      customerName: string;
      salesOrderId?: string;
      quotationId?: string;
      valueAmount: number;
      currency: string;
      startDate: string;
      endDate: string;
      status: 'DRAFT' | 'SENT_FOR_SIGNATURE' | 'SIGNED' | 'EXPIRED';
      signedBy?: string | null;
      signerTitle?: string | null;
      signedAt?: string | null;
      signatureHash?: string | null;
      signatureImage?: string | null;
      termsSummary?: string;
    }>>('/api/v1/sales/contracts'),
  createContract: (data: ApiPayload) => api.post<Record<string, unknown>>('/api/v1/sales/contracts', data),
  signContract: (
    id: string,
    data: { signedBy: string; signerTitle: string; signerEmail?: string; signatureImage?: string }
  ) => api.post<Record<string, unknown>>(`/api/v1/sales/contracts/${id}/sign`, data),
};

// 7.4 Site Survey & Measurement
export const siteSurveyApi = {
  list: () => api.get<SiteSurveyRecord[]>('/api/v1/surveys'),
  get: (id: string) => api.get<SiteSurveyDetailRecord>(`/api/v1/surveys/${id}`),
  create: (data: ApiPayload) => api.post<SiteSurveyRecord>('/api/v1/surveys', data),
  addOpening: (id: string, data: ApiPayload) => api.post<SiteSurveyRecord>(`/api/v1/surveys/${id}/openings`, data),
  addAttachment: (id: string, data: ApiPayload) => api.post<SiteSurveyRecord>(`/api/v1/surveys/${id}/attachments`, data),
  revise: (id: string) => api.post<SiteSurveyRecord>(`/api/v1/surveys/${id}/revise`),
  submit: (id: string) => api.post<SiteSurveyRecord>(`/api/v1/surveys/${id}/submit`),
  verify: (id: string) => api.post<SiteSurveyRecord>(`/api/v1/surveys/${id}/verify`),
  approve: (id: string) => api.post<SiteSurveyRecord>(`/api/v1/surveys/${id}/approve`),
};

// 7.5 Estimation & Costing
export const estimationApi = {
  getRateCards: () => api.get<Record<string, unknown>>('/api/v1/estimations/rate-cards'),
  listTaxConfigs: () => api.get<TaxConfigRecord[]>('/api/v1/estimations/tax-configs'),
  upsertTaxConfig: (data: ApiPayload) => api.post<TaxConfigRecord>('/api/v1/estimations/tax-configs', data),
  list: () => api.get<EstimationRecord[]>('/api/v1/estimations'),
  get: (id: string) => api.get<EstimationRecord>(`/api/v1/estimations/${id}`),
  create: (data: ApiPayload) => api.post<EstimationRecord>('/api/v1/estimations', data),
  createFromConfiguration: (
    configurationId: string,
    data?: { customerId?: string; projectId?: string; currencyCode?: string; quantity?: number }
  ) => api.post<EstimationRecord>(`/api/v1/estimations/from-configuration/${configurationId}`, data ?? {}),
  createFrom3dConfiguration: (
    config3dId: string,
    data?: { customerId?: string; projectId?: string; currencyCode?: string; quantity?: number }
  ) => api.post<EstimationRecord>(`/api/v1/estimations/from-3d-configuration/${config3dId}`, data ?? {}),
  approve: (id: string) => api.post<EstimationRecord>(`/api/v1/estimations/${id}/approve`),
  convertToQuotation: (id: string) => api.post<SalesQuotationRecord>(`/api/v1/estimations/${id}/convert-to-quotation`),
};

// 7.6 Procurement Extensions
export const procurementExtApi = {
  listRequisitions: () => api.get<Record<string, unknown>[]>('/api/v1/procurement/requisitions'),
  createRequisition: (data: Record<string, unknown>) => api.post<Record<string, unknown>>('/api/v1/procurement/requisitions', data),
  approveRequisition: (id: string) => api.post<Record<string, unknown>>(`/api/v1/procurement/requisitions/${id}/approve`),
  listQuotations: () => api.get<Record<string, unknown>[]>('/api/v1/procurement/quotations'),
  compareQuotations: (requisitionId: string) => api.get<Record<string, unknown>>(`/api/v1/procurement/requisitions/${requisitionId}/comparison`),
  awardQuotation: (id: string) => api.post<Record<string, unknown>>(`/api/v1/procurement/quotations/${id}/award`),
  listGrns: () => api.get<Record<string, unknown>[]>('/api/v1/procurement/grns'),
  createGrn: (data: Record<string, unknown>) => api.post<Record<string, unknown>>('/api/v1/procurement/grns', data),
  listInspections: () => api.get<Record<string, unknown>[]>('/api/v1/procurement/inspections'),
  createInspection: (data: Record<string, unknown>) => api.post<Record<string, unknown>>('/api/v1/procurement/inspections', data),
  listInvoices: () => api.get<Record<string, unknown>[]>('/api/v1/procurement/invoices'),
  createInvoice: (data: Record<string, unknown>) => api.post<Record<string, unknown>>('/api/v1/procurement/invoices', data),
  approveInvoice: (id: string) => api.post<Record<string, unknown>>(`/api/v1/procurement/invoices/${id}/approve`),
  listReturns: () => api.get<Record<string, unknown>[]>('/api/v1/procurement/returns'),
  listWarehouses: () => api.get<Record<string, unknown>[]>('/api/v1/procurement/warehouses'),
  createWarehouse: (data: Record<string, unknown>) => api.post<Record<string, unknown>>('/api/v1/procurement/warehouses', data),
  getSupplierScorecards: () =>
    api.get<Array<{
      supplierId: string;
      supplierName: string;
      tier: 'PREFERRED' | 'APPROVED' | 'WATCHLIST';
      onTimeDeliveryPct: number;
      qualityPassPct: number;
      avgLeadTimeDays: number;
      priceCompetitivenessScore: number;
      compositeScore: number;
      totalOrders: number;
      ytdSpend: number;
      currency: string;
    }>>('/api/v1/procurement/supplier-scorecards'),
  getLowStockTriggers: () =>
    api.get<Array<{
      materialId: string;
      materialCode: string;
      materialName: string;
      availableQty: number;
      reorderLevel: number;
      suggestedOrderQty: number;
      unit: string;
      preferredSupplierId: string;
      preferredSupplierName: string;
      estimatedCost: number;
      urgency: 'CRITICAL' | 'HIGH' | 'MEDIUM';
    }>>('/api/v1/procurement/auto-reorder-triggers'),
  createDraftPoFromTrigger: (data: {
    materialId: string;
    materialName: string;
    supplierId: string;
    quantity: number;
    estimatedCost: number;
  }) => api.post<Record<string, unknown>>('/api/v1/procurement/auto-reorder-triggers/create-po', data),
  getSupplierContracts: () =>
    api.get<Array<{
      id: string;
      contractNo: string;
      supplierName: string;
      category: string;
      annualCommitment: number;
      utilizedSpend: number;
      currency: string;
      renewalDate: string;
      status: 'ACTIVE' | 'RENEWAL_DUE' | 'EXPIRED';
      rebateTierPct: number;
    }>>('/api/v1/procurement/supplier-contracts'),
};

// 7.7 Inventory Extensions, Ledger Reconciliation & Glass Remnants
export const inventoryExtApi = {
  listRacks: () => api.get<InventoryRackRecord[]>('/api/v1/inventory/racks'),
  createRack: (data: ApiPayload) => api.post<Record<string, unknown>>('/api/v1/inventory/racks', data),
  getValuation: () => api.get<Record<string, unknown>>('/api/v1/inventory/valuation'),
  getReconciliation: () => api.get<InventoryReconciliationReportRecord>('/api/v1/inventory/reconciliation'),
  listAdjustmentRequests: (status?: string) =>
    api.get<StockAdjustmentRequestRecord[]>('/api/v1/inventory/adjustments/requests', status ? { params: { status } } : undefined),
  createAdjustmentRequest: (data: ApiPayload) => api.post<StockAdjustmentRequestRecord>('/api/v1/inventory/adjustments/requests', data),
  approveAdjustmentRequest: (id: string) => api.post<StockAdjustmentRequestRecord>(`/api/v1/inventory/adjustments/requests/${id}/approve`),
  rejectAdjustmentRequest: (id: string, reason: string) =>
    api.post<StockAdjustmentRequestRecord>(`/api/v1/inventory/adjustments/requests/${id}/reject`, { reason }),
};

export const glassRemnantsApi = {
  list: (params?: { status?: string; glassType?: string; rackCode?: string }) =>
    api.get<GlassRemnantRecord[]>('/api/v1/inventory/remnants', params ? { params } : undefined),
  get: (identifier: string) => api.get<GlassRemnantRecord>(`/api/v1/inventory/remnants/${identifier}`),
  getEvents: (id: string) => api.get<Record<string, unknown>[]>(`/api/v1/inventory/remnants/${id}/events`),
  create: (data: ApiPayload) => api.post<GlassRemnantRecord>('/api/v1/inventory/remnants', data),
  batchFromCutting: (data: ApiPayload) => api.post<GlassRemnantRecord[]>('/api/v1/inventory/remnants/from-cutting', data),
  register: (id: string, data: ApiPayload) => api.post<GlassRemnantRecord>(`/api/v1/inventory/remnants/${id}/register`, data),
  reserve: (id: string, data: ApiPayload) => api.post<GlassRemnantRecord>(`/api/v1/inventory/remnants/${id}/reserve`, data),
  release: (id: string, notes?: string) => api.post<GlassRemnantRecord>(`/api/v1/inventory/remnants/${id}/release`, { notes }),
  reuse: (id: string, data: ApiPayload) => api.post<GlassRemnantRecord>(`/api/v1/inventory/remnants/${id}/reuse`, data),
  scrap: (id: string, reason: string) => api.post<GlassRemnantRecord>(`/api/v1/inventory/remnants/${id}/scrap`, { reason }),
  match: (data: ApiPayload) => api.post<RemnantMatchRecord[]>('/api/v1/inventory/remnants/match', data),
  getYieldReport: () => api.get<RemnantYieldReportRecord>('/api/v1/inventory/remnants/yield-report'),
};

// 7.8 & 7.10 Production Planning & Terminals
export const planningApi = {
  listMachines: () => api.get<PlanningMachineRecord[]>('/api/v1/planning/machines'),
  createMachine: (data: ApiPayload) => api.post<PlanningMachineRecord>('/api/v1/planning/machines', data),
  listSchedules: () => api.get<PlanningScheduleRecord[]>('/api/v1/planning/schedules'),
  createSchedule: (data: ApiPayload) => api.post<PlanningScheduleRecord>('/api/v1/planning/schedules', data),
  getCapacity: () => api.get<PlanningCapacityRecord>('/api/v1/planning/capacity'),
  listTerminals: () => api.get<PlanningTerminalRecord[]>('/api/v1/planning/terminals'),
  registerTerminal: (data: ApiPayload) => api.post<PlanningTerminalRecord>('/api/v1/planning/terminals', data),
};

// 7.11 Quality Extensions
export const qcExtApi = {
  listTemplates: () => api.get<Record<string, unknown>[]>('/api/v1/qc/extensions/templates'),
  createTemplate: (data: Record<string, unknown>) => api.post<Record<string, unknown>>('/api/v1/qc/extensions/templates', data),
  listDefects: () => api.get<Record<string, unknown>[]>('/api/v1/qc/extensions/defect-categories'),
  createDefect: (data: Record<string, unknown>) => api.post<Record<string, unknown>>('/api/v1/qc/extensions/defect-categories', data),
  getSummary: () => api.get<Record<string, unknown>>('/api/v1/qc/extensions/summary'),
};

// 7.1 Subscription Persistence & Lifecycle
export interface SubscriptionPlanView {
  id: string;
  plan_code: string;
  name: string;
  description?: string | null;
  billing_cycle: string;
  currency: string;
  price: number;
  trial_eligible: boolean;
  trial_days: number;
  status: string;
  version: number;
}

export interface TenantSubscriptionStatus {
  tenant_id: string;
  plan_code: string;
  status: string;
  max_users: number;
  valid_until?: string | null;
  billing_cycle?: string | null;
  monthly_price: number;
  currency?: string | null;
  auto_renew: boolean;
  notes?: string | null;
  updated_at?: string | null;
}

export interface QuotaUsageItem {
  quota_code: string;
  limit?: number | null;
  used: number;
  remaining?: number | null;
  unlimited: boolean;
  configured: boolean;
}

export interface SubscriptionEntitlementSnapshot {
  tenant_id: string;
  plan_code: string;
  plan_name?: string;
  subscription_status: string;
  trial_end?: string | null;
  billing_period_end?: string | null;
  entitled_features: string[];
  quotas: QuotaUsageItem[];
}

export interface SubscriptionUsageSummary {
  tenant_id: string;
  plan_code: string;
  quotas: QuotaUsageItem[];
}

export interface SubscriptionHistoryItem {
  id: string;
  tenant_id: string;
  plan_id?: string | null;
  from_status?: string | null;
  to_status: string;
  from_plan_code?: string | null;
  to_plan_code?: string | null;
  changed_by?: string | null;
  changed_by_username?: string | null;
  reason?: string | null;
  created_at: string;
}

export type SubscriptionLifecycleAction =
  | 'PROVISION'
  | 'CHANGE_PLAN'
  | 'RENEW'
  | 'SUSPEND'
  | 'REACTIVATE'
  | 'MARK_PAST_DUE'
  | 'EXPIRE'
  | 'CANCEL';

export interface ProrationPreview {
  tenant_id: string;
  current_plan_code: string;
  target_plan_code: string;
  currency: string;
  current_plan_price: number;
  target_plan_price: number;
  total_period_days: number;
  remaining_days: number;
  unused_credit: number;
  prorated_charge: number;
  net_amount_due: number;
}

export interface BillingHistoryEntry {
  id: string;
  tenant_id: string;
  event_type: string;
  plan_code?: string | null;
  status: string;
  amount: number;
  currency: string;
  billing_cycle: string;
  reason?: string | null;
  recorded_at: string;
}

export interface SubscriptionPaymentItem {
  id: string;
  tenant_id: string;
  payment_ref: string;
  amount: number;
  refunded_amount: number;
  currency: string;
  gateway: string;
  status: string;
  failure_reason?: string | null;
  created_at: string;
}

export const subscriptionsApi = {
  getCurrent: () => api.get<TenantSubscriptionStatus>('/api/v1/subscriptions/current'),
  getEntitlements: () => api.get<SubscriptionEntitlementSnapshot>('/api/v1/subscriptions/entitlements'),
  getUsage: () => api.get<SubscriptionUsageSummary>('/api/v1/subscriptions/usage'),
  getHistory: () => api.get<SubscriptionHistoryItem[]>('/api/v1/subscriptions/history'),
  getBillingHistory: () => api.get<BillingHistoryEntry[]>('/api/v1/subscriptions/billing-history'),
  previewProration: (planCode: string) =>
    api.get<ProrationPreview>('/api/v1/subscriptions/proration', { params: { planCode } }),
  listPlans: () => api.get<SubscriptionPlanView[]>('/api/v1/subscriptions/plans'),
  listAll: () => api.get<TenantSubscriptionStatus[]>('/api/v1/subscriptions'),
  getForTenant: (tenantId: string) => api.get<TenantSubscriptionStatus>(`/api/v1/subscriptions/${tenantId}`),
  getEntitlementsForTenant: (tenantId: string) =>
    api.get<SubscriptionEntitlementSnapshot>(`/api/v1/subscriptions/${tenantId}/entitlements`),
  getUsageForTenant: (tenantId: string) =>
    api.get<SubscriptionUsageSummary>(`/api/v1/subscriptions/${tenantId}/usage`),
  getHistoryForTenant: (tenantId: string) =>
    api.get<SubscriptionHistoryItem[]>(`/api/v1/subscriptions/${tenantId}/history`),
  getBillingHistoryForTenant: (tenantId: string) =>
    api.get<BillingHistoryEntry[]>(`/api/v1/subscriptions/${tenantId}/billing-history`),
  previewProrationForTenant: (tenantId: string, planCode: string) =>
    api.get<ProrationPreview>(`/api/v1/subscriptions/${tenantId}/proration`, { params: { planCode } }),
  listPaymentsForTenant: (tenantId: string) =>
    api.get<SubscriptionPaymentItem[]>(`/api/v1/subscriptions/${tenantId}/payments`),
  capturePaymentForTenant: (
    tenantId: string,
    data: { amount: number; currency?: string; gateway?: string }
  ) => api.post<SubscriptionPaymentItem>(`/api/v1/subscriptions/${tenantId}/payments`, data),
  refundPaymentForTenant: (
    tenantId: string,
    paymentId: string,
    data?: { refund_amount?: number; reason?: string }
  ) => api.post<SubscriptionPaymentItem>(`/api/v1/subscriptions/${tenantId}/payments/${paymentId}/refund`, data ?? {}),
  upsertForTenant: (
    tenantId: string,
    data: {
      plan_code?: string;
      status?: string;
      max_users?: number;
      valid_until?: string;
      billing_cycle?: string;
      monthly_price?: number;
      currency?: string;
      auto_renew?: boolean;
      notes?: string;
    }
  ) => api.put<TenantSubscriptionStatus>(`/api/v1/subscriptions/${tenantId}`, data),
  lifecycle: (
    tenantId: string,
    data: { action: SubscriptionLifecycleAction; plan_code?: string; reason?: string }
  ) => api.post<Record<string, unknown>>(`/api/v1/subscriptions/${tenantId}/lifecycle`, data),
};

// 7.12 Packing & Dispatch Notes
export const dispatchApi = {
  list: (status?: string) => api.get<DispatchNoteRecord[]>('/api/v1/dispatch-notes', status ? { params: { status } } : undefined),
  get: (id: string) => api.get<DispatchNoteRecord>(`/api/v1/dispatch-notes/${id}`),
  create: (data: ApiPayload) => api.post<DispatchNoteRecord>('/api/v1/dispatch-notes', data),
  updateStatus: (id: string, data: ApiPayload) => api.patch<DispatchNoteRecord>(`/api/v1/dispatch-notes/${id}/status`, data),
};

// 7.13 Installation & Project Management
export const installationApi = {
  getDetails: (projectId: string) => api.get<ProjectDetailsRecord>(`/api/v1/projects/${projectId}/details`),
  updateDetails: (projectId: string, data: ApiPayload) => api.patch<ProjectDetailsRecord>(`/api/v1/projects/${projectId}/details`, data),
  listTeams: () => api.get<InstallationTeamRecord[]>('/api/v1/projects/teams'),
  createTeam: (data: ApiPayload) => api.post<InstallationTeamRecord>('/api/v1/projects/teams', data),
  listTasks: (projectId: string) => api.get<InstallationTaskRecord[]>(`/api/v1/projects/${projectId}/tasks`),
  createTask: (projectId: string, data: ApiPayload) => api.post<InstallationTaskRecord>(`/api/v1/projects/${projectId}/tasks`, data),
  updateTask: (taskId: string, data: ApiPayload) => api.patch<InstallationTaskRecord>(`/api/v1/projects/tasks/${taskId}`, data),
  listSnags: (projectId: string) => api.get<InstallationSnagRecord[]>(`/api/v1/projects/${projectId}/snags`),
  createSnag: (projectId: string, data: ApiPayload) => api.post<InstallationSnagRecord>(`/api/v1/projects/${projectId}/snags`, data),
  getSnag: (snagId: string) => api.get<InstallationSnagRecord>(`/api/v1/projects/snags/${snagId}`),
  updateSnag: (snagId: string, data: ApiPayload) => api.patch<InstallationSnagRecord>(`/api/v1/projects/snags/${snagId}`, data),
  transitionSnag: (snagId: string, action: string, actor?: string) =>
    api.post<InstallationSnagRecord>(`/api/v1/projects/snags/${snagId}/transition`, null, { params: { action, actor } }),
  addSnagPhoto: (snagId: string, data: ApiPayload) => api.post<InstallationSnagRecord>(`/api/v1/projects/snags/${snagId}/photos`, data),
  snagSignoff: (snagId: string, data: ApiPayload) => api.post<InstallationSnagRecord>(`/api/v1/projects/snags/${snagId}/signoff`, data),
  listTeamMembers: (teamId: string) => api.get<TeamMemberRecord[]>(`/api/v1/projects/teams/${teamId}/members`),
  listAllTeamMembers: () => api.get<TeamMemberRecord[]>('/api/v1/projects/team-members'),
  createTeamMember: (teamId: string, data: ApiPayload) => api.post<TeamMemberRecord>(`/api/v1/projects/teams/${teamId}/members`, data),
  updateTeamMember: (memberId: string, data: ApiPayload) => api.patch<TeamMemberRecord>(`/api/v1/projects/team-members/${memberId}`, data),
  listHandovers: (projectId: string) => api.get<HandoverChecklistRecord[]>(`/api/v1/projects/${projectId}/handovers`),
  createHandover: (projectId: string, data: ApiPayload) => api.post<HandoverChecklistRecord>(`/api/v1/projects/${projectId}/handovers`, data),
  getHandover: (checklistId: string) => api.get<HandoverDetailRecord>(`/api/v1/projects/handovers/${checklistId}`),
  updateHandover: (checklistId: string, data: ApiPayload) => api.patch<HandoverChecklistRecord>(`/api/v1/projects/handovers/${checklistId}`, data),
  addHandoverItem: (checklistId: string, data: ApiPayload) => api.post<HandoverDetailRecord>(`/api/v1/projects/handovers/${checklistId}/items`, data),
  updateHandoverItem: (itemId: string, data: ApiPayload) => api.patch<HandoverDetailRecord>(`/api/v1/projects/handover-items/${itemId}`, data),
  handoverSignoff: (checklistId: string, data: ApiPayload) => api.post<HandoverChecklistRecord>(`/api/v1/projects/handovers/${checklistId}/signoff`, data),
  listMaterialConsumptions: (projectId: string) => api.get<MaterialConsumptionRecord[]>(`/api/v1/projects/${projectId}/material-consumption`),
  materialConsumptionSummary: (projectId: string) => api.get<MaterialConsumptionSummaryRecord[]>(`/api/v1/projects/${projectId}/material-consumption/summary`),
  createMaterialConsumption: (projectId: string, data: ApiPayload) => api.post<MaterialConsumptionRecord>(`/api/v1/projects/${projectId}/material-consumption`, data),
  deleteMaterialConsumption: (consumptionId: string) => api.delete<void>(`/api/v1/projects/material-consumption/${consumptionId}`),
};

// 7.14 Finance & Accounts
export const financeApi = {
  getSummary: () => api.get<FinanceSummaryRecord>('/api/v1/finance/summary'),
  getSettings: () => api.get<FinanceSettingsRecord>('/api/v1/finance/settings'),
  updateSettings: (data: ApiPayload) => api.put<FinanceSettingsRecord>('/api/v1/finance/settings', data),
  listInvoices: (status?: string) => api.get<FinanceInvoiceRecord[]>('/api/v1/finance/invoices', status ? { params: { status } } : undefined),
  getInvoice: (id: string) => api.get<FinanceInvoiceRecord>(`/api/v1/finance/invoices/${id}`),
  createInvoice: (data: ApiPayload) => api.post<FinanceInvoiceRecord>('/api/v1/finance/invoices', data),
  createInvoiceFromSalesOrder: (salesOrderId: string) => api.post<FinanceInvoiceRecord>(`/api/v1/finance/invoices/from-sales-order/${salesOrderId}`),
  updateInvoiceStatus: (id: string, status: string) => api.patch<FinanceInvoiceRecord>(`/api/v1/finance/invoices/${id}/status`, { status }),
  listPayments: (invoiceId?: string) => api.get<Record<string, unknown>[]>('/api/v1/finance/payments', invoiceId ? { params: { invoiceId } } : undefined),
  recordPayment: (invoiceId: string, data: ApiPayload) => api.post<Record<string, unknown>>(`/api/v1/finance/invoices/${invoiceId}/payments`, data),
  getArAging: () => api.get<Record<string, unknown>[]>('/api/v1/finance/ar/aging'),
  listApInvoices: () => api.get<ApInvoiceRecord[]>('/api/v1/finance/ap/invoices'),
  recordApPayment: (supplierInvoiceId: string, data: ApiPayload) => api.post<Record<string, unknown>>(`/api/v1/finance/ap/invoices/${supplierInvoiceId}/payments`, data),
  listExpenses: () => api.get<FinanceExpenseRecord[]>('/api/v1/finance/expenses'),
  createExpense: (data: ApiPayload) => api.post<FinanceExpenseRecord>('/api/v1/finance/expenses', data),
  getVatReturn: (from?: string, to?: string) =>
    api.get<VatReturnRecord>('/api/v1/finance/vat-return', { params: { ...(from ? { from } : {}), ...(to ? { to } : {}) } }),
  listVatReturns: () => api.get<VatReturnRecord[]>('/api/v1/finance/vat-returns'),
  fileVatReturn: (from?: string, to?: string) =>
    api.post<VatReturnRecord>('/api/v1/finance/vat-returns/file', null, { params: { ...(from ? { from } : {}), ...(to ? { to } : {}) } }),
  listCoa: () => api.get<CoaAccountRecord[]>('/api/v1/finance/coa'),
  createCoa: (data: ApiPayload) => api.post<CoaAccountRecord>('/api/v1/finance/coa', data),
  listJournalEntries: () => api.get<JournalEntryRecord[]>('/api/v1/finance/journal-entries'),
  createJournalEntry: (data: ApiPayload) => api.post<JournalEntryRecord>('/api/v1/finance/journal-entries', data),
  reverseJournalEntry: (id: string) => api.post<JournalEntryRecord>(`/api/v1/finance/journal-entries/${id}/reverse`),
  getGeneralLedger: (accountId?: string) =>
    api.get<Record<string, unknown>[]>('/api/v1/finance/general-ledger', accountId ? { params: { accountId } } : undefined),
  getTrialBalance: () => api.get<TrialBalanceReportRecord>('/api/v1/finance/reports/trial-balance'),
  getProfitAndLoss: () => api.get<ProfitAndLossReportRecord>('/api/v1/finance/reports/profit-and-loss'),
  getBalanceSheet: () => api.get<BalanceSheetReportRecord>('/api/v1/finance/reports/balance-sheet'),
  getCashFlow: () => api.get<CashFlowReportRecord>('/api/v1/finance/reports/cash-flow'),
  listBankAccounts: () => api.get<BankAccountRecord[]>('/api/v1/finance/bank-accounts'),
  createBankAccount: (data: ApiPayload) => api.post<BankAccountRecord>('/api/v1/finance/bank-accounts', data),
  listBankStatements: (bankAccountId: string) => api.get<Record<string, unknown>[]>(`/api/v1/finance/bank-accounts/${bankAccountId}/statements`),
  addBankStatementLine: (bankAccountId: string, data: ApiPayload) => api.post<Record<string, unknown>>(`/api/v1/finance/bank-accounts/${bankAccountId}/statements`, data),
  reconcileBankStatementLine: (lineId: string, journalLineId?: string) =>
    api.post<Record<string, unknown>>(`/api/v1/finance/bank-statements/${lineId}/reconcile`, journalLineId ? { journalLineId } : {}),
  listCreditDebitNotes: () => api.get<CreditDebitNoteRecord[]>('/api/v1/finance/credit-debit-notes'),
  createCreditDebitNote: (data: ApiPayload) => api.post<CreditDebitNoteRecord>('/api/v1/finance/credit-debit-notes', data),
  getExchangeRates: () =>
    api.get<Array<{
      currency: string;
      name: string;
      rateToBase: number;
      baseCurrency: string;
      updatedAt: string;
    }>>('/api/v1/finance/exchange-rates'),
  updateExchangeRates: (rates: Array<{ currency: string; rateToBase: number }>) =>
    api.put<Record<string, unknown>>('/api/v1/finance/exchange-rates', { rates }),
  getBudgetVsActual: () =>
    api.get<{
      fiscalYear: string;
      currency: string;
      rows: Array<{
        department: string;
        category: string;
        budgetAmount: number;
        actualAmount: number;
        varianceAmount: number;
        utilizationPct: number;
        status: 'ON_TRACK' | 'WARNING' | 'OVER_BUDGET';
      }>;
    }>('/api/v1/finance/budgets'),
  sendPaymentReminder: (invoiceId: string) =>
    api.post<{ sent: boolean; message: string; sentAt: string }>(`/api/v1/finance/invoices/${invoiceId}/remind`),
};

// 7.15 Executive Reporting & Analytics
export const analyticsApi = {
  getExecutiveAnalytics: () => api.get<ExecutiveAnalyticsRecord>('/api/v1/reports/executive-analytics'),
};

// 7.16 Glass Engineering — Configurations & Cutting Optimizations
export type GlassGlazingType = 'SINGLE' | 'DOUBLE' | 'TRIPLE' | 'LAMINATED' | 'CUSTOM';
export type GlassLayerType =
  | 'GLASS_PANE'
  | 'SPACER_CAVITY'
  | 'PVB_INTERLAYER'
  | 'SGP_INTERLAYER'
  | 'COATING';

export interface GlassLayerPayload {
  layer_sequence: number;
  layer_type: GlassLayerType;
  material_id?: string | null;
  glass_type?: string | null;
  thickness_mm: number;
  tint?: string | null;
  coating?: string | null;
  spacer_material?: string | null;
  gas_fill?: string | null;
  interlayer_type?: string | null;
  properties_json?: string | null;
}

export interface GlassLayerRecord extends GlassLayerPayload {
  id: string;
}

export interface GlassValidationIssueRecord {
  code: string;
  severity: string;
  field?: string | null;
  message: string;
}

export interface GlassValidationResult {
  valid: boolean;
  validation_status: string;
  total_thickness_mm: number;
  estimated_u_value_wm2k: number;
  estimated_acoustic_db: number;
  light_transmission_pct: number;
  shgc: number;
  tempering_required: boolean;
  heat_soak_required: boolean;
  issues: GlassValidationIssueRecord[];
}

export interface GlassBomComponentRecord {
  line_no: number;
  component_type: string;
  material_code: string;
  description: string;
  quantity: number;
  unit: string;
  notes?: string | null;
}

export interface GlassRoutingStepRecord {
  sequence: number;
  stage: string;
  operation_code: string;
  operation_name: string;
  work_center_code?: string | null;
  qty_type: string;
  setup_minutes: number;
  run_minutes_per_unit: number;
  estimated_minutes: number;
  rate_per_unit: number;
}

export interface GlassBomAndRoutingResult {
  configuration_id: string;
  glazing_type: GlassGlazingType | string;
  bom: GlassBomComponentRecord[];
  routing: GlassRoutingStepRecord[];
}

export interface GlassConfigurationCreatePayload {
  code: string;
  name: string;
  description?: string;
  glazing_type: GlassGlazingType;
  shape?: string;
  width_mm: number;
  height_mm: number;
  tempering_required?: boolean;
  heat_soak_required?: boolean;
  edge_process_type?: string;
  drilling_count?: number;
  cutout_count?: number;
  custom_properties_json?: string;
  layers: GlassLayerPayload[];
}

export interface GlassConfigurationUpdatePayload {
  name?: string;
  description?: string;
  glazing_type?: GlassGlazingType;
  shape?: string;
  width_mm?: number;
  height_mm?: number;
  tempering_required?: boolean;
  heat_soak_required?: boolean;
  edge_process_type?: string;
  drilling_count?: number;
  cutout_count?: number;
  custom_properties_json?: string;
  layers?: GlassLayerPayload[];
  expected_version?: number;
}

export interface GlassConfigurationRecord {
  id: string;
  tenant_id: string;
  code: string;
  name: string;
  description?: string | null;
  glazing_type: GlassGlazingType;
  shape: string;
  width_mm: number;
  height_mm: number;
  total_thickness_mm: number;
  u_value_wm2k?: number | null;
  acoustic_db?: number | null;
  light_transmission_pct?: number | null;
  shgc?: number | null;
  tempering_required: boolean;
  heat_soak_required: boolean;
  edge_process_type?: string | null;
  drilling_count: number;
  cutout_count: number;
  custom_properties_json?: string | null;
  validation_status: string;
  validation_issues: GlassValidationIssueRecord[];
  bom: GlassBomComponentRecord[];
  routing: GlassRoutingStepRecord[];
  status: string;
  approved_by?: string | null;
  approved_at?: string | null;
  version: number;
  created_at: string;
  updated_at: string;
  layers: GlassLayerRecord[];
}

export const glassConfigurationApi = {
  list: () => api.get<GlassConfigurationRecord[]>('/api/v1/glass-configurations'),
  get: (id: string) => api.get<GlassConfigurationRecord>(`/api/v1/glass-configurations/${id}`),
  create: (data: GlassConfigurationCreatePayload) =>
    api.post<GlassConfigurationRecord>('/api/v1/glass-configurations', data),
  update: (id: string, data: GlassConfigurationUpdatePayload) =>
    api.put<GlassConfigurationRecord>(`/api/v1/glass-configurations/${id}`, data),
  validate: (id: string) =>
    api.post<GlassValidationResult>(`/api/v1/glass-configurations/${id}/validate`),
  generateBomAndRouting: (id: string) =>
    api.post<GlassBomAndRoutingResult>(`/api/v1/glass-configurations/${id}/generate-bom-routing`),
  approve: (id: string, expectedVersion?: number) =>
    api.post<GlassConfigurationRecord>(
      `/api/v1/glass-configurations/${id}/approve`,
      expectedVersion !== undefined ? { expected_version: expectedVersion } : {}
    ),
};

export interface CuttingOrderPartDemandPayload {
  order_ref?: string;
  production_order_id?: string;
  part_name: string;
  width_mm: number;
  height_mm: number;
  quantity: number;
  allow_rotation?: boolean;
}

export interface CuttingOptimizationRunCreatePayload {
  name: string;
  description?: string;
  estimation_id?: string;
  material_id?: string;
  glass_type?: string;
  glass_spec: string;
  sheet_width_mm: number;
  sheet_height_mm: number;
  sheet_thickness_mm: number;
  kerf_mm?: number;
  trim_margin_mm?: number;
  allow_rotation?: boolean;
  engine_code?: string;
  use_remnants?: boolean;
  apply_remnants?: boolean;
  create_offcut_remnants?: boolean;
  min_remnant_width_mm?: number;
  min_remnant_height_mm?: number;
  parts: CuttingOrderPartDemandPayload[];
}

export interface CuttingOptimizationRunRecord {
  id: string;
  tenant_id: string;
  estimation_id?: string | null;
  name: string;
  description?: string | null;
  engine_code: string;
  algorithm_version: string;
  sheet_width_mm: number;
  sheet_height_mm: number;
  sheet_thickness_mm: number;
  glass_spec: string;
  pattern_count: number;
  total_sheets_used: number;
  total_waste_qty: number;
  waste_percent: number;
  optimization_score: number;
  remnants_used_count: number;
  remnants_created_count: number;
  status: string;
  generated_at: string;
  completed_at?: string | null;
  notes?: string | null;
  sheets: Record<string, unknown>[];
  unplaced_parts: CuttingOrderPartDemandPayload[];
  created_remnant_ids: string[];
  version: number;
  created_at: string;
  updated_at: string;
}

export interface CuttingRemnantMatchPayload {
  apply?: boolean;
  glass_type?: string;
}

export interface CuttingMatchedRemnantRecord {
  remnant_id: string;
  remnant_code: string;
  width_mm: number;
  height_mm: number;
  area_sqm: number;
  status: string;
  version: number;
}

export interface CuttingRemnantMatchResponse {
  run_id: string;
  applied: boolean;
  matched_remnants: CuttingMatchedRemnantRecord[];
  total_matched_area_sqm: number;
}

export interface CuttingMachineExportResponse {
  export_id: string;
  run_id: string;
  format: string;
  file_name: string;
  content_type: string;
  checksum_sha256: string;
  payload: string;
  exported_at: string;
}

export const cuttingOptimizationApi = {
  listRuns: () => api.get<CuttingOptimizationRunRecord[]>('/api/v1/cutting-optimizations/runs'),
  getRun: (id: string) =>
    api.get<CuttingOptimizationRunRecord>(`/api/v1/cutting-optimizations/runs/${id}`),
  createRun: (data: CuttingOptimizationRunCreatePayload) =>
    api.post<CuttingOptimizationRunRecord>('/api/v1/cutting-optimizations/runs', data),
  matchRemnants: (id: string, data?: CuttingRemnantMatchPayload) =>
    api.post<CuttingRemnantMatchResponse>(
      `/api/v1/cutting-optimizations/runs/${id}/match-remnants`,
      data ?? {}
    ),
  exportRun: (id: string, format: 'DXF' | 'CSV' | 'GCODE' = 'DXF') =>
    api.get<CuttingMachineExportResponse>(`/api/v1/cutting-optimizations/runs/${id}/export`, {
      params: { format },
    }),
};

// 8. AI Intelligence Suite (AI-001 through AI-020)
export interface AiAuditDecisionRecord {
  id: string;
  aiModule: string;
  modelName: string;
  entityType: string;
  entityId?: string | null;
  confidence: number;
  summary: string;
  recommendation: string;
  humanOverridden: boolean;
  overrideReason?: string | null;
  overriddenBy?: string | null;
  overriddenAt?: string | null;
  createdAt: string;
}

export const aiApi = {
  // AI-001 Quotation Assist
  assistQuotation: (data: {
    customerId?: string;
    customerName?: string;
    glassType: string;
    totalAreaSqm: number;
    thicknessMm?: number;
    urgency?: string;
  }) =>
    api.post<{
      recommendedUnitPriceSqm: number;
      recommendedSubtotal: number;
      suggestedMarginPct: number;
      winProbabilityPct: number;
      leadTimeDays: number;
      confidence: number;
      rationale: string[];
      auditDecisionId: string;
    }>('/api/v1/ai/quotation-assist', data),

  // AI-002 Document Extraction
  extractDocument: (data: { documentType: string; fileName: string; rawText: string }) =>
    api.post<{
      documentType: string;
      extractedFields: Record<string, string | number>;
      lineItems: Array<{ description: string; qty: number; unitPrice: number; total: number }>;
      confidence: number;
      warnings: string[];
      auditDecisionId: string;
    }>('/api/v1/ai/document-extract', data),

  // AI-003 Demand Forecasting
  forecastDemand: (horizonMonths = 6) =>
    api.get<{
      horizonMonths: number;
      projectedAreaSqm: number;
      projectedRevenue: number;
      growthTrendPct: number;
      confidence: number;
      series: Array<{ month: string; historicalSqm: number; forecastSqm: number; lowerBound: number; upperBound: number }>;
      drivers: string[];
    }>('/api/v1/ai/demand-forecast', { params: { horizonMonths } }),

  // AI-004 Production Scheduling Optimizer
  optimizeProduction: (data?: { shiftHours?: number; priorityMode?: string }) =>
    api.post<{
      currentBottleneck: string;
      throughputGainPct: number;
      setupTimeSavedMins: number;
      schedule: Array<{
        sequence: number;
        orderNo: string;
        workCenter: string;
        glassSpec: string;
        estimatedHours: number;
        priority: string;
        reason: string;
      }>;
      confidence: number;
      auditDecisionId: string;
    }>('/api/v1/ai/production-optimize', data ?? {}),

  // AI-005 Material & Remnant Optimization
  optimizeMaterial: (data: { sheetWidthMm?: number; sheetHeightMm?: number; requiredPartsCount?: number; glassType?: string }) =>
    api.post<{
      estimatedYieldPct: number;
      wasteReductionPct: number;
      remnantsMatched: number;
      estimatedSavingsAmount: number;
      currency: string;
      recommendations: string[];
      confidence: number;
      auditDecisionId: string;
    }>('/api/v1/ai/material-optimize', data),

  // AI-006 Anomaly Detection
  detectAnomalies: () =>
    api.get<{
      scannedModules: number;
      anomalies: Array<{
        id: string;
        module: string;
        severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
        metric: string;
        deviationPct: number;
        description: string;
        recommendedAction: string;
        detectedAt: string;
      }>;
    }>('/api/v1/ai/anomalies'),

  // AI-007 Executive Insights
  getExecutiveInsights: () =>
    api.get<{
      healthScore: number;
      headline: string;
      kpis: Array<{ label: string; value: string; trend: string; sentiment: 'positive' | 'warning' | 'critical' }>;
      insights: Array<{ category: string; title: string; impact: string; action: string; route: string }>;
      generatedAt: string;
    }>('/api/v1/ai/executive-insights'),

  // AI-008 Module Recommendations
  recommendForModule: (moduleKey: string) =>
    api.get<{
      moduleKey: string;
      recommendations: Array<{ title: string; impact: string; priority: string; actionLabel: string; route: string }>;
    }>('/api/v1/ai/recommendations', { params: { module: moduleKey } }),

  // AI-009 Lead Scoring
  scoreLead: (data: {
    leadId?: string;
    companyName?: string;
    estimatedValue?: number;
    source?: string;
    engagementCount?: number;
  }) =>
    api.post<{
      score: number;
      grade: string;
      winProbability: number;
      signals: string[];
      recommendedNextStep: string;
      auditDecisionId: string;
    }>('/api/v1/ai/lead-score', data),

  // AI-010 & AI-011 Governance Audit & Human Override
  listAuditDecisions: () => api.get<AiAuditDecisionRecord[]>('/api/v1/ai/audit-decisions'),
  overrideDecision: (decisionId: string, data: { overrideReason: string; newAction?: string }) =>
    api.post<AiAuditDecisionRecord>(`/api/v1/ai/audit-decisions/${decisionId}/override`, data),

  // AI-012 Delivery Delay Forecast
  forecastDelay: (data?: { orderId?: string }) =>
    api.post<{
      atRiskOrders: Array<{
        orderId: string;
        orderNo: string;
        customerName: string;
        delayProbabilityPct: number;
        expectedSlipDays: number;
        bottleneckStage: string;
        mitigation: string;
      }>;
      overallOnTimeForecastPct: number;
      confidence: number;
    }>('/api/v1/ai/delay-forecast', data ?? {}),

  // AI-013 Quality Defect Prediction
  predictDefects: (data?: { glassType?: string; thicknessMm?: number; workCenterCode?: string }) =>
    api.post<{
      predictedDefectRatePct: number;
      riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
      topDefectModes: Array<{ defectType: string; probabilityPct: number; preventiveCheck: string }>;
      confidence: number;
    }>('/api/v1/ai/defect-predict', data ?? {}),

  // AI-014 Customer Churn Risk
  scoreChurn: () =>
    api.post<{
      portfolioRetentionPct: number;
      accounts: Array<{
        customerId: string;
        customerName: string;
        churnRiskScore: number;
        riskTier: 'LOW' | 'MEDIUM' | 'HIGH';
        daysSinceLastOrder: number;
        openTickets: number;
        retentionAction: string;
      }>;
    }>('/api/v1/ai/churn-risk', {}),

  // AI-015 Optimal Pricing Engine
  optimizePricing: (data: { baseCost: number; targetMarginPct?: number; customerTier?: string; orderVolumeSqm?: number }) =>
    api.post<{
      recommendedPrice: number;
      floorPrice: number;
      ceilingPrice: number;
      projectedMarginPct: number;
      elasticityNote: string;
      confidence: number;
    }>('/api/v1/ai/optimal-pricing', data),

  // AI-016 AI Assistant / Operations Copilot
  askAssistant: (data: { prompt: string; contextModule?: string }) =>
    api.post<{
      answer: string;
      highlights: Array<{ label: string; value: string }>;
      suggestedActions: Array<{ label: string; route: string }>;
      confidence: number;
      auditDecisionId: string;
    }>('/api/v1/ai/assistant', data),

  // AI-017 Cross-Sell & Up-Sell Recommendations
  recommendCrossSell: (data?: { customerId?: string }) =>
    api.post<{
      opportunities: Array<{
        customerName: string;
        currentProduct: string;
        recommendedUpsell: string;
        estimatedIncrementalValue: number;
        currency: string;
        confidencePct: number;
        pitch: string;
      }>;
    }>('/api/v1/ai/cross-sell', data ?? {}),

  // AI-018 Natural Language ERP Query
  runNaturalLanguageQuery: (data: { query: string }) =>
    api.post<{
      interpretedIntent: string;
      sqlEquivalent: string;
      summary: string;
      columns: string[];
      rows: Array<Record<string, string | number>>;
      executionMs: number;
    }>('/api/v1/ai/nl-query', data),

  // AI-019 Resource & Crew Scheduling
  optimizeResources: () =>
    api.post<{
      utilizationImprovementPct: number;
      overtimeReductionHours: number;
      assignments: Array<{
        teamOrMachine: string;
        shift: string;
        assignedOrders: number;
        utilizationPct: number;
        recommendation: string;
      }>;
    }>('/api/v1/ai/resource-schedule', {}),

  // AI-020 Supply Chain Risk Intelligence
  predictSupplyChainRisk: () =>
    api.post<{
      overallRiskIndex: number;
      riskLevel: 'LOW' | 'MODERATE' | 'ELEVATED';
      suppliers: Array<{
        supplierName: string;
        materialCategory: string;
        riskScore: number;
        leadTimeVarianceDays: number;
        riskDrivers: string[];
        contingencyPlan: string;
      }>;
    }>('/api/v1/ai/supply-chain-risk', {}),
};

export const documentTemplatesApi = {
  list: (params?: { category?: string; format?: string }) =>
    api.get<import('../templates/types').DocumentTemplate[]>('/api/v1/document-templates', { params }),
  create: (payload: import('../templates/types').DocumentTemplate) =>
    api.post<import('../templates/types').DocumentTemplate>('/api/v1/document-templates', payload),
  update: (id: string, payload: Partial<import('../templates/types').DocumentTemplate>) =>
    api.put<import('../templates/types').DocumentTemplate>(`/api/v1/document-templates/${encodeURIComponent(id)}`, payload),
  remove: (id: string) =>
    api.delete<{ deleted: boolean; id: string }>(`/api/v1/document-templates/${encodeURIComponent(id)}`),
};



