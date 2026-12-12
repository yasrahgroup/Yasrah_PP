import axios, { type AxiosRequestConfig, type InternalAxiosRequestConfig } from 'axios';

const baseURL = import.meta.env.VITE_API_URL || '';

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

let refreshPromise: Promise<string | null> | null = null;

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

let lastSeenFeatureVersion: string | null = null;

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

    if (error.response?.status === 401 && original && !original._retry && !isAuthPath) {
      const refreshToken = sessionStorage.getItem('refresh_token');
      if (refreshToken) {
        original._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post<{ access_token: string; refresh_token?: string }>(
                `${baseURL}/api/v1/auth/refresh`,
                { refresh_token: refreshToken }
              )
              .then((res) => {
                const nextAccess = res.data?.access_token;
                if (nextAccess) {
                  sessionStorage.setItem('access_token', nextAccess);
                }
                if (res.data?.refresh_token) {
                  sessionStorage.setItem('refresh_token', res.data.refresh_token);
                }
                return nextAccess || null;
              })
              .catch(() => null)
              .finally(() => {
                refreshPromise = null;
              });
          }
          const newToken = await refreshPromise;
          if (newToken) {
            original.headers.Authorization = `Bearer ${newToken}`;
            return instance(original);
          }
        } catch {
          // Fall through to logout redirect
        }
      }
    }

    if (error.response?.status === 401 && !isAuthPath) {
      sessionStorage.removeItem('access_token');
      sessionStorage.removeItem('refresh_token');
      sessionStorage.removeItem('user');
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.href = '/login';
      }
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
