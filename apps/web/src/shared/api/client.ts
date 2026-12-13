import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';

function resolveApiBaseUrl(): string {
  const raw = (import.meta.env.VITE_API_URL || '').trim();
  if (!raw || !/^https?:\/\//i.test(raw)) {
    return '';
  }
  try {
    const parsed = new URL(raw);
    if (typeof window !== 'undefined') {
      const pageHost = window.location.hostname;
      const isPageLocal = pageHost === 'localhost' || pageHost === '127.0.0.1';
      const isTargetLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (!isPageLocal && isTargetLocal) {
        return '';
      }
    }
    return raw.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const baseURL = resolveApiBaseUrl();

export const SESSION_EXPIRED_EVENT = 'auth:session-expired';

/**
 * Returns true only when the server explicitly rejected authentication/refresh credentials
 * (HTTP 401 or 403). Network errors, timeouts, and 5xx server outages return false so
 * transient failures never destroy a potentially valid user session.
 */
export function isAuthRejectionError(error: unknown): boolean {
  const status = (error as { response?: { status?: number } } | null | undefined)?.response?.status;
  return status === 401 || status === 403;
}

const instance = axios.create({
  baseURL,
  headers: {
    'Content-Type': 'application/json',
  },
});

instance.interceptors.request.use((config) => {
  const url = config.url ?? '';
  const isPublicAuthRequest =
    url.includes('/auth/login') ||
    url.includes('/auth/mfa/verify') ||
    url.includes('/auth/password-reset');

  const token = sessionStorage.getItem('access_token');
  if (token && !isPublicAuthRequest) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // Never attach stale X-Tenant-Id for platform-scoped calls unless an explicit
  // diagnostic target tenant header was provided by the caller.
  const isPlatformScopedCall =
    url.includes('/api/v1/platform/') ||
    url.includes('/api/v1/auth/') ||
    url.includes('/api/v1/authz/') ||
    url.includes('/api/v1/subscriptions');
  if (isPlatformScopedCall && config.headers && !config.headers['X-Tenant-Id'] && !config.headers['x-tenant-id']) {
    delete config.headers['X-Tenant-Id'];
    delete config.headers['x-tenant-id'];
  }

  return config;
});

type RefreshOutcome =
  | { status: 'REFRESHED'; accessToken: string }
  | { status: 'REJECTED' }
  | { status: 'TRANSIENT_FAILURE' };

let refreshPromise: Promise<RefreshOutcome> | null = null;

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let lastSeenFeatureVersion: string | null = null;

function clearSessionAndNotify(): void {
  sessionStorage.removeItem('access_token');
  sessionStorage.removeItem('refresh_token');
  sessionStorage.removeItem('user');
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
  }
}

instance.interceptors.response.use(
  (response) => {
    const versionHeader = response.headers?.['x-feature-config-version'];
    if (versionHeader && lastSeenFeatureVersion && versionHeader !== lastSeenFeatureVersion) {
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('feature-config-version-changed', { detail: Number(versionHeader) }));
      }
    }
    if (versionHeader) {
      lastSeenFeatureVersion = String(versionHeader);
    }
    return response.data;
  },
  async (error) => {
    const original = error.config as RetryableConfig | undefined;
    const url = original?.url ?? '';
    const isAuthPath =
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/logout') ||
      url.includes('/auth/mfa/verify') ||
      url.includes('/auth/password-reset');

    // Never invalidate authentication on 403 Forbidden (authorization failure) or 5xx/network errors
    if (error.response?.status === 401 && original && !original._retry && !isAuthPath) {
      const refreshToken = sessionStorage.getItem('refresh_token');
      if (refreshToken) {
        original._retry = true;
        if (!refreshPromise) {
          refreshPromise = axios
            .post<{ access_token: string; refresh_token?: string }>(
              `${baseURL}/api/v1/auth/refresh`,
              { refresh_token: refreshToken }
            )
            .then((res): RefreshOutcome => {
              const nextAccess = res.data?.access_token;
              if (nextAccess) {
                sessionStorage.setItem('access_token', nextAccess);
              }
              if (res.data?.refresh_token) {
                sessionStorage.setItem('refresh_token', res.data.refresh_token);
              }
              return nextAccess
                ? { status: 'REFRESHED', accessToken: nextAccess }
                : { status: 'REJECTED' };
            })
            .catch((refreshError): RefreshOutcome => {
              if (isAuthRejectionError(refreshError)) {
                return { status: 'REJECTED' };
              }
              // Preserve existing session on transient network/5xx refresh failures
              return { status: 'TRANSIENT_FAILURE' };
            })
            .finally(() => {
              refreshPromise = null;
            });
        }

        const outcome = await refreshPromise;
        if (outcome.status === 'REFRESHED') {
          original.headers.Authorization = `Bearer ${outcome.accessToken}`;
          return instance(original);
        }
        if (outcome.status === 'TRANSIENT_FAILURE') {
          // Do not destroy the user's session during a temporary refresh API outage
          return Promise.reject(error);
        }
        clearSessionAndNotify();
        return Promise.reject(error);
      }

      // No refresh token available and access token rejected with 401
      clearSessionAndNotify();
    }

    return Promise.reject(error);
  }
);

export interface ApiClient {
  get: <T = unknown>(url: string, config?: AxiosRequestConfig) => Promise<T>;
  post: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) => Promise<T>;
  put: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) => Promise<T>;
  patch: <T = unknown>(url: string, data?: unknown, config?: AxiosRequestConfig) => Promise<T>;
  delete: <T = unknown>(url: string, config?: AxiosRequestConfig) => Promise<T>;
}

const api = instance as unknown as ApiClient;

export default api;
