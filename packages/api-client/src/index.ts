import axios, { type AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import type {
  CustomerResponse,
  CuttingPatternResponse,
  DashboardResponse,
  DeviceRegisterRequest,
  DeviceResponse,
  JobCardCloseResponse,
  JobCardDetailResponse,
  JobCardResponse,
  LoginRequest,
  NotificationListResponse,
  NotificationResponse,
  PackingBalanceResponse,
  PackingBatchCreate,
  PackingBatchResponse,
  ProductionOrderCreate,
  ProductionOrderListResponse,
  ProductionOrderResponse,
  ProductionOrderUpdate,
  ProductionSummaryResponse,
  ProductResponse,
  ProjectResponse,
  QcInspectionCreate,
  QcInspectionResponse,
  QrResponse,
  RawMaterialMovementCreate,
  RawMaterialResponse,
  RefreshTokenRequest,
  ReworkItemResponse,
  ReworkResolution,
  ScanEventResponse,
  ScanLookupResponse,
  ScanRequest,
  ScanResponse,
  ShiftHandoverCreate,
  ShiftHandoverResponse,
  StockAvailabilityItem,
  SyncPullResponse,
  SyncPushRequest,
  SyncPushResponse,
  SyncResolveRequest,
  SyncOperationResult,
  SyncStatusResponse,
  TokenResponse,
  UserResponse,
  WorkCenterDowntimeCreate,
  WorkCenterDowntimeEnd,
  WorkCenterDowntimeResponse,
  WorkCenterResponse,
  WorkflowActionRequest,
  WorkflowDetailResponse,
  WorkflowSummaryItem,
} from './types';

export * from './types';

export interface ApiClientConfig {
  baseURL: string;
  timeoutMs?: number;
  getAccessToken: () => Promise<string | null> | string | null;
  getRefreshToken?: () => Promise<string | null> | string | null;
  onTokensRefreshed?: (tokens: TokenResponse) => Promise<void> | void;
  onUnauthorized?: () => Promise<void> | void;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

const PUBLIC_AUTH_PATHS = ['/auth/login', '/auth/refresh', '/auth/health', '/auth/mfa/verify', '/auth/password-reset'];

function isPublicAuthPath(url?: string): boolean {
  if (!url) return false;
  return PUBLIC_AUTH_PATHS.some((path) => url.includes(path));
}

export function isAuthRejectionError(err: unknown): boolean {
  const status = (err as AxiosError | undefined)?.response?.status;
  return status === 401 || status === 403;
}

export function createApiClient(config: ApiClientConfig): AxiosInstance {
  const client = axios.create({
    baseURL: config.baseURL,
    timeout: config.timeoutMs ?? 20000,
    headers: {
      'Content-Type': 'application/json',
    },
  });

  let refreshPromise: Promise<TokenResponse | null> | null = null;

  client.interceptors.request.use(async (reqConfig) => {
    if (!isPublicAuthPath(reqConfig.url)) {
      const token = await config.getAccessToken();
      if (token) {
        reqConfig.headers.Authorization = `Bearer ${token}`;
      }
    }
    return reqConfig;
  });

  client.interceptors.response.use(
    (res) => res,
    async (err: AxiosError) => {
      const original = err.config as RetryableRequestConfig | undefined;
      const status = err.response?.status;
      const isAuthEndpoint =
        isPublicAuthPath(original?.url) ||
        Boolean(original?.url?.includes('/auth/logout'));

      let shouldTriggerUnauthorized = status === 401 && !isPublicAuthPath(original?.url);

      if (status === 401 && original && !original._retry && !isAuthEndpoint && config.getRefreshToken) {
        original._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = (async () => {
              const refreshToken = await config.getRefreshToken?.();
              if (!refreshToken) return null;
              const resp = await axios.post<TokenResponse>(`${config.baseURL}/api/v1/auth/refresh`, {
                refresh_token: refreshToken,
              });
              await config.onTokensRefreshed?.(resp.data);
              return resp.data;
            })().finally(() => {
              refreshPromise = null;
            });
          }
          const tokens = await refreshPromise;
          if (tokens?.access_token) {
            original.headers.Authorization = `Bearer ${tokens.access_token}`;
            return client(original);
          }
          // No refresh token available -> session cannot be renewed
          shouldTriggerUnauthorized = true;
        } catch (refreshErr) {
          // Only clear session on explicit 401/403 auth rejection from refresh endpoint.
          // Preserve session on transient 5xx / network errors so outages do not log users out.
          shouldTriggerUnauthorized = isAuthRejectionError(refreshErr);
        }
      }

      if (shouldTriggerUnauthorized) {
        await config.onUnauthorized?.();
      }
      return Promise.reject(err);
    }
  );

  return client;
}

export function createMesApi(client: AxiosInstance) {
  return {
    auth: {
      login: (body: LoginRequest) => client.post<TokenResponse>('/api/v1/auth/login', body),
      refresh: (body: RefreshTokenRequest) => client.post<TokenResponse>('/api/v1/auth/refresh', body),
      logout: (refreshToken?: string | null) =>
        client.post<{ message: string }>('/api/v1/auth/logout', refreshToken ? { refresh_token: refreshToken } : {}),
      me: () => client.get<UserResponse>('/api/v1/auth/me'),
    },
    language: {
      get: () => client.get<{ language: 'en' | 'ar'; direction: 'ltr' | 'rtl' }>('/api/v1/tenants/language'),
      set: (language: 'en' | 'ar') =>
        client.post<{ language: 'en' | 'ar'; direction: 'ltr' | 'rtl' }>('/api/v1/tenants/language', { language }),
    },
    dashboard: {
      get: () => client.get<DashboardResponse>('/api/v1/dashboard'),
    },
    customers: {
      list: (search?: string) => client.get<CustomerResponse[]>('/api/v1/customers', { params: { search } }),
      get: (id: string) => client.get<CustomerResponse>(`/api/v1/customers/${id}`),
      create: (data: { name: string; code?: string }) => client.post<CustomerResponse>('/api/v1/customers', data),
    },
    projects: {
      list: (params?: { customer_id?: string; search?: string }) =>
        client.get<ProjectResponse[]>('/api/v1/projects', { params }),
      get: (id: string) => client.get<ProjectResponse>(`/api/v1/projects/${id}`),
      create: (data: { customer_id: string; name: string; code?: string }) =>
        client.post<ProjectResponse>('/api/v1/projects', data),
      // Installation & project management (snags, handovers, team members, material consumption)
      getDetails: (projectId: string) => client.get<any>(`/api/v1/projects/${projectId}/details`),
      listTasks: (projectId: string) => client.get<any[]>(`/api/v1/projects/${projectId}/tasks`),
      createTask: (projectId: string, data: any) => client.post<any>(`/api/v1/projects/${projectId}/tasks`, data),
      updateTask: (taskId: string, data: any) => client.patch<any>(`/api/v1/projects/tasks/${taskId}`, data),
      listSnags: (projectId: string) => client.get<any[]>(`/api/v1/projects/${projectId}/snags`),
      createSnag: (projectId: string, data: any) => client.post<any>(`/api/v1/projects/${projectId}/snags`, data),
      getSnag: (snagId: string) => client.get<any>(`/api/v1/projects/snags/${snagId}`),
      updateSnag: (snagId: string, data: any) => client.patch<any>(`/api/v1/projects/snags/${snagId}`, data),
      transitionSnag: (snagId: string, action: string, actor?: string) =>
        client.post<any>(`/api/v1/projects/snags/${snagId}/transition`, null, { params: { action, actor } }),
      addSnagPhoto: (snagId: string, data: any) => client.post<any>(`/api/v1/projects/snags/${snagId}/photos`, data),
      snagSignoff: (snagId: string, data: any) => client.post<any>(`/api/v1/projects/snags/${snagId}/signoff`, data),
      listTeams: () => client.get<any[]>('/api/v1/projects/teams'),
      listTeamMembers: (teamId: string) => client.get<any[]>(`/api/v1/projects/teams/${teamId}/members`),
      listAllTeamMembers: () => client.get<any[]>('/api/v1/projects/team-members'),
      listHandovers: (projectId: string) => client.get<any[]>(`/api/v1/projects/${projectId}/handovers`),
      createHandover: (projectId: string, data: any) => client.post<any>(`/api/v1/projects/${projectId}/handovers`, data),
      getHandover: (checklistId: string) => client.get<any>(`/api/v1/projects/handovers/${checklistId}`),
      updateHandoverItem: (itemId: string, data: any) => client.patch<any>(`/api/v1/projects/handover-items/${itemId}`, data),
      handoverSignoff: (checklistId: string, data: any) => client.post<any>(`/api/v1/projects/handovers/${checklistId}/signoff`, data),
      listMaterialConsumptions: (projectId: string) => client.get<any[]>(`/api/v1/projects/${projectId}/material-consumption`),
      materialConsumptionSummary: (projectId: string) => client.get<any[]>(`/api/v1/projects/${projectId}/material-consumption/summary`),
      createMaterialConsumption: (projectId: string, data: any) => client.post<any>(`/api/v1/projects/${projectId}/material-consumption`, data),
    },
    products: {
      list: (search?: string) => client.get<ProductResponse[]>('/api/v1/products', { params: { search } }),
      get: (id: string) => client.get<ProductResponse>(`/api/v1/products/${id}`),
      create: (data: { code: string; name: string; product_type: string; lites_per_unit?: number }) =>
        client.post<ProductResponse>('/api/v1/products', data),
    },
    workCenters: {
      list: (active = true) => client.get<WorkCenterResponse[]>('/api/v1/work-centers', { params: { active } }),
      get: (id: string) => client.get<WorkCenterResponse>(`/api/v1/work-centers/${id}`),
      create: (data: { code: string; name: string; stage: string; active?: boolean }) =>
        client.post<WorkCenterResponse>('/api/v1/work-centers', data),
    },
    records: {
      list: (params?: { status?: string; search?: string; page?: number; page_size?: number }) =>
        client.get<ProductionOrderListResponse>('/api/v1/records', { params }),
      get: (id: string) => client.get<ProductionOrderResponse>(`/api/v1/records/${id}`),
      create: (data: ProductionOrderCreate) => client.post<ProductionOrderResponse>('/api/v1/records', data),
      update: (id: string, data: ProductionOrderUpdate) =>
        client.put<ProductionOrderResponse>(`/api/v1/records/${id}`, data),
      remove: (id: string) => client.delete(`/api/v1/records/${id}`),
    },
    orders: {
      list: (params?: { status?: string; search?: string; page?: number; page_size?: number }) =>
        client.get<ProductionOrderListResponse>('/api/v1/orders', { params }),
      get: (id: string) => client.get<ProductionOrderResponse>(`/api/v1/orders/${id}`),
      create: (data: ProductionOrderCreate) => client.post<ProductionOrderResponse>('/api/v1/orders', data),
      update: (id: string, data: ProductionOrderUpdate) =>
        client.put<ProductionOrderResponse>(`/api/v1/orders/${id}`, data),
      remove: (id: string) => client.delete(`/api/v1/orders/${id}`),
      generateJobCard: (id: string) => client.post<JobCardResponse>(`/api/v1/orders/${id}/job-card`),
      getJobCardQr: (id: string) => client.get<QrResponse>(`/api/v1/orders/${id}/job-card/qr`),
    },
    jobCards: {
      list: (status?: string) => client.get<JobCardResponse[]>('/api/v1/job-cards', { params: { status } }),
      get: (id: string) => client.get<JobCardDetailResponse>(`/api/v1/job-cards/${id}`),
      getQr: (id: string) => client.get<QrResponse>(`/api/v1/job-cards/${id}/qr`),
      rotateQr: (id: string) => client.post<QrResponse>(`/api/v1/job-cards/${id}/qr/rotate`),
      close: (id: string) => client.post<JobCardCloseResponse>(`/api/v1/job-cards/${id}/close`),
      auditEvents: (id: string) => client.get<ScanEventResponse[]>(`/api/v1/job-cards/${id}/audit-events`),
    },
    scans: {
      lookup: (qrToken: string, stationCode?: string) =>
        client.get<ScanLookupResponse>(`/api/v1/scans/lookup/${qrToken}`, {
          params: stationCode ? { station_code: stationCode } : undefined,
        }),
      submit: (data: ScanRequest) => client.post<ScanResponse>('/api/v1/scans', data),
      audit: (params?: {
        job_card_no?: string;
        station_code?: string;
        action?: string;
        accepted?: boolean;
        limit?: number;
      }) => client.get<ScanEventResponse[]>('/api/v1/scans/audit', { params }),
    },
    qc: {
      listInspections: (jobCardId: string) =>
        client.get<QcInspectionResponse[]>(`/api/v1/qc/${jobCardId}/inspections`),
      createInspection: (data: QcInspectionCreate) =>
        client.post<QcInspectionResponse>('/api/v1/qc/inspections', data),
      listAllRework: (disposition?: string) =>
        client.get<ReworkItemResponse[]>('/api/v1/qc/rework', {
          params: disposition ? { disposition } : undefined,
        }),
      listRework: (jobCardId: string) => client.get<ReworkItemResponse[]>(`/api/v1/qc/${jobCardId}/rework`),
      resolveRework: (reworkId: string, data: ReworkResolution) =>
        client.post<ReworkItemResponse>(`/api/v1/qc/rework/${reworkId}/resolve`, data),
      getPackableBalance: (jobCardId: string) =>
        client.get<PackingBalanceResponse>(`/api/v1/qc/${jobCardId}/packable-balance`),
    },
    packing: {
      createBatch: (data: PackingBatchCreate) => client.post<PackingBatchResponse>('/api/v1/packing/batches', data),
      listBatches: (jobCardId: string) =>
        client.get<PackingBatchResponse[]>(`/api/v1/packing/${jobCardId}/batches`),
      getBalance: (jobCardId: string) => client.get<PackingBalanceResponse>(`/api/v1/packing/${jobCardId}/balance`),
    },
    reports: {
      getProductionSummary: (params?: {
        customer_id?: string;
        status?: string;
        date_from?: string;
        date_to?: string;
      }) => client.get<ProductionSummaryResponse>('/api/v1/reports/production-summary', { params }),
      getAuditEvents: (jobCardId: string) =>
        client.get<ScanEventResponse[]>(`/api/v1/reports/job-card/${jobCardId}/audit`),
    },
    workflows: {
      list: (status?: string) => client.get<WorkflowSummaryItem[]>('/api/v1/workflows', { params: { status } }),
      get: (id: string) => client.get<WorkflowDetailResponse>(`/api/v1/workflows/${id}`),
      executeAction: (id: string, body: WorkflowActionRequest) =>
        client.post<Record<string, unknown>>(`/api/v1/workflows/${id}/actions`, body),
    },
    notifications: {
      list: (page = 1, pageSize = 30) =>
        client.get<NotificationListResponse>('/api/v1/notifications', {
          params: { page, page_size: pageSize },
        }),
      markRead: (id: string) => client.post<NotificationResponse>(`/api/v1/notifications/${id}/read`),
    },
    devices: {
      register: (body: DeviceRegisterRequest) => client.post<DeviceResponse>('/api/v1/devices/register', body),
      unregister: (deviceId: string) =>
        client.delete<{ message: string }>(`/api/v1/devices/${encodeURIComponent(deviceId)}`),
    },
    sync: {
      push: (body: SyncPushRequest) => client.post<SyncPushResponse>('/api/v1/sync/push', body),
      pull: (cursor = 0, limit = 100) =>
        client.get<SyncPullResponse>('/api/v1/sync/pull', { params: { cursor, limit } }),
      status: () => client.get<SyncStatusResponse>('/api/v1/sync/status'),
      resolve: (body: SyncResolveRequest) => client.post<SyncOperationResult>('/api/v1/sync/resolve', body),
    },
    rawMaterials: {
      list: (params?: { material_type?: string; active?: boolean; search?: string }) =>
        client.get<RawMaterialResponse[]>('/api/v1/raw-materials', { params }),
      getAvailability: (params?: { material_type?: string; low_stock_only?: boolean }) =>
        client.get<StockAvailabilityItem[]>('/api/v1/raw-materials/availability', { params }),
      createMovement: (data: RawMaterialMovementCreate) =>
        client.post('/api/v1/raw-materials/movements', data),
      listCuttingPatterns: (search?: string) =>
        client.get<CuttingPatternResponse[]>('/api/v1/raw-materials/cutting-patterns', { params: { search } }),
    },
    shiftHandovers: {
      list: () => client.get<ShiftHandoverResponse[]>('/api/v1/shift-handovers'),
      create: (data: ShiftHandoverCreate) => client.post<ShiftHandoverResponse>('/api/v1/shift-handovers', data),
    },
    workCenterDowntime: {
      list: (workCenterId?: string) =>
        client.get<WorkCenterDowntimeResponse[]>('/api/v1/work-centers/downtime', {
          params: workCenterId ? { work_center_id: workCenterId } : undefined,
        }),
      start: (workCenterId: string, data: WorkCenterDowntimeCreate) =>
        client.post<WorkCenterDowntimeResponse>(`/api/v1/work-centers/${workCenterId}/downtime`, data),
      end: (id: string, data: WorkCenterDowntimeEnd) =>
        client.patch<WorkCenterDowntimeResponse>(`/api/v1/work-centers/downtime/${id}/end`, data),
    },
    siteSurveys: {
      list: () => client.get<any[]>('/api/v1/surveys'),
      get: (id: string) => client.get<any>(`/api/v1/surveys/${id}`),
      create: (data: any) => client.post<any>('/api/v1/surveys', data),
      addOpening: (id: string, data: any) => client.post<any>(`/api/v1/surveys/${id}/openings`, data),
    },
    dispatchNotes: {
      list: (status?: string) =>
        client.get<any[]>('/api/v1/dispatch-notes', { params: status ? { status } : undefined }),
      get: (id: string) => client.get<any>(`/api/v1/dispatch-notes/${id}`),
      create: (data: any) => client.post<any>('/api/v1/dispatch-notes', data),
      updateStatus: (id: string, data: any) => client.patch<any>(`/api/v1/dispatch-notes/${id}/status`, data),
    },
  };
}
