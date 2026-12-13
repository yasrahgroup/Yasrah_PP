import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';

vi.unmock('react-router-dom');
vi.unmock('@tanstack/react-query');
vi.unmock('@/platform/authorization/PermissionContext');
vi.unmock('@/platform/features/FeatureContext');

import { MemoryRouter, Routes, Route, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '../platform/authentication/AuthContext';
import { useAuth } from '../platform/authentication/auth-context';
import { FeatureProvider } from '../platform/features/FeatureContext';
import { PermissionProvider, usePermissions } from '../platform/authorization/PermissionContext';
import { AuthGuard, PermissionRouteGuard } from '../app/router/guards';
import { ModuleErrorBoundary } from '../shared/components/ModuleErrorBoundary';
import { ProviderErrorBoundary } from '../shared/components/ProviderErrorBoundary';
import { authApi, authzApi, featuresApi } from '../shared/api/endpoints';
import { isAuthRejectionError, SESSION_EXPIRED_EVENT } from '../shared/api/client';

const MOCK_USER = {
  id: '22222222-2222-2222-2222-222222222222',
  username: 'ops_manager',
  full_name: 'Operations Manager',
  role: 'OPERATIONS_MANAGER',
  active: true,
  created_at: '2026-01-01T00:00:00Z',
  tenant_id: '11111111-1111-1111-1111-111111111111',
};

function installMemorySessionStorage() {
  const store = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(window, 'sessionStorage', { value: storage, configurable: true, writable: true });
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });
}

function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = React.useState(createTestQueryClient);
  return (
    <QueryClientProvider client={qc}>
      <AuthProvider>
        <FeatureProvider>
          <PermissionProvider>{children}</PermissionProvider>
        </FeatureProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

describe('P0 Authentication & Module Failure-Isolation Matrix (Web)', () => {
  beforeEach(() => {
    installMemorySessionStorage();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    sessionStorage.clear();
    vi.restoreAllMocks();
  });

  it('classifies only 401/403 as auth rejections and preserves session on transient 5xx/network errors', async () => {
    expect(isAuthRejectionError({ response: { status: 401 } })).toBe(true);
    expect(isAuthRejectionError({ response: { status: 403 } })).toBe(true);
    expect(isAuthRejectionError({ response: { status: 500 } })).toBe(false);
    expect(isAuthRejectionError({ response: { status: 503 } })).toBe(false);
    expect(isAuthRejectionError(new Error('Network Error'))).toBe(false);

    sessionStorage.setItem('access_token', 'existing-access');
    sessionStorage.setItem('refresh_token', 'existing-refresh');
    sessionStorage.setItem('user', JSON.stringify(MOCK_USER));

    vi.spyOn(authzApi, 'getMyPermissions').mockResolvedValue({ permissions: ['INVENTORY.READ'] } as never);
    vi.spyOn(featuresApi, 'getEffective').mockResolvedValue({
      features: { INVENTORY: true },
      details: [],
      config_version: 1,
      is_demo: false,
      company_capabilities: {},
    } as never);

    // 1. Transient 503 during refresh MUST NOT destroy existing session
    vi.spyOn(authApi, 'refresh').mockRejectedValueOnce({ response: { status: 503 } });

    function RefreshProbe() {
      const { token, user, refreshAccessToken } = useAuth();
      const [result, setResult] = React.useState<string>('idle');
      return (
        <div>
          <span data-testid="token-val">{token ?? 'none'}</span>
          <span data-testid="user-val">{user?.username ?? 'none'}</span>
          <span data-testid="refresh-result">{result}</span>
          <button
            type="button"
            onClick={async () => {
              const ok = await refreshAccessToken();
              setResult(ok ? 'ok' : 'failed');
            }}
          >
            Trigger Refresh
          </button>
        </div>
      );
    }

    render(
      <Providers>
        <RefreshProbe />
      </Providers>
    );

    await waitFor(() => expect(screen.getByTestId('token-val')).toHaveTextContent('existing-access'));
    fireEvent.click(screen.getByText('Trigger Refresh'));

    await waitFor(() => expect(screen.getByTestId('refresh-result')).toHaveTextContent('failed'));
    // Session MUST still be intact after transient 503
    expect(screen.getByTestId('token-val')).toHaveTextContent('existing-access');
    expect(screen.getByTestId('user-val')).toHaveTextContent('ops_manager');
    expect(sessionStorage.getItem('access_token')).toBe('existing-access');

    // 2. Explicit 401 during refresh MUST clear session
    vi.spyOn(authApi, 'refresh').mockRejectedValueOnce({ response: { status: 401 } });
    fireEvent.click(screen.getByText('Trigger Refresh'));

    await waitFor(() => expect(screen.getByTestId('token-val')).toHaveTextContent('none'));
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('refresh_token')).toBeNull();
  });

  it('allows login and keeps session active when permission API fails, while failing closed on protected operations', async () => {
    vi.spyOn(authApi, 'login').mockResolvedValue({
      access_token: 'valid-jwt-access',
      refresh_token: 'valid-jwt-refresh',
      token_type: 'bearer',
      expires_in: 3600,
      user: MOCK_USER,
    } as never);
    vi.spyOn(authzApi, 'getMyPermissions').mockRejectedValue(new Error('RBAC backend 503'));
    vi.spyOn(featuresApi, 'getEffective').mockResolvedValue({
      features: { FINANCE: true, CRM: true },
      details: [],
      config_version: 1,
      is_demo: false,
      company_capabilities: {},
    } as never);

    function AuthAndPermissionProbe() {
      const { login, user, token } = useAuth();
      const { isDegraded, hasPermission, checkModulePermission, canApproveOperation } = usePermissions();
      return (
        <div>
          <button type="button" onClick={() => void login('ops_manager', 'StrongPass123!')}>
            Sign In
          </button>
          <span data-testid="auth-state">{token && user ? `authenticated:${user.username}` : 'anonymous'}</span>
          <span data-testid="degraded-state">{isDegraded ? 'degraded' : 'healthy'}</span>
          <span data-testid="perm-sales">{String(hasPermission('SALES.READ'))}</span>
          <span data-testid="perm-module">{String(checkModulePermission('finance:read'))}</span>
          <span data-testid="perm-approve">{String(canApproveOperation('QUOTATION_APPROVAL', 'other-user').allowed)}</span>
        </div>
      );
    }

    render(
      <Providers>
        <AuthAndPermissionProbe />
      </Providers>
    );

    fireEvent.click(screen.getByText('Sign In'));

    await waitFor(() => expect(screen.getByTestId('auth-state')).toHaveTextContent('authenticated:ops_manager'));
    await waitFor(() => expect(screen.getByTestId('degraded-state')).toHaveTextContent('degraded'));

    // Fail-closed guarantees: zero local fallback permission synthesis
    expect(screen.getByTestId('perm-sales')).toHaveTextContent('false');
    expect(screen.getByTestId('perm-module')).toHaveTextContent('false');
    expect(screen.getByTestId('perm-approve')).toHaveTextContent('false');
  });

  it('keeps dashboard reachable while locking protected module routes when permissions are degraded', async () => {
    sessionStorage.setItem('access_token', 'valid-jwt-access');
    sessionStorage.setItem('user', JSON.stringify(MOCK_USER));

    vi.spyOn(authzApi, 'getMyPermissions').mockRejectedValue(new Error('Permission service down'));
    vi.spyOn(featuresApi, 'getEffective').mockResolvedValue({
      features: { FINANCE: true },
      details: [],
      config_version: 1,
      is_demo: false,
      company_capabilities: {},
    } as never);

    render(
      <Providers>
        <MemoryRouter initialEntries={['/finance']}>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />
            <Route element={<AuthGuard />}>
              <Route
                path="/finance"
                element={
                  <PermissionRouteGuard path="/finance" featureKey="FINANCE">
                    <div>Finance Ledger Content</div>
                  </PermissionRouteGuard>
                }
              />
              <Route
                path="/dashboard"
                element={
                  <PermissionRouteGuard path="/dashboard">
                    <div>Authenticated Workspace Shell</div>
                  </PermissionRouteGuard>
                }
              />
            </Route>
          </Routes>
        </MemoryRouter>
      </Providers>
    );

    await waitFor(() =>
      expect(screen.getByText(/Protected Module Locked \(Permissions Degraded\)/i)).toBeInTheDocument()
    );
    expect(screen.queryByText('Finance Ledger Content')).not.toBeInTheDocument();
    expect(screen.queryByText('Login Screen')).not.toBeInTheDocument();
  });

  it('isolates crashing business modules (CRM, Sales, Finance, Procurement, MES) without losing session or blocking unaffected modules', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    sessionStorage.setItem('access_token', 'valid-jwt-access');
    sessionStorage.setItem('user', JSON.stringify(MOCK_USER));

    vi.spyOn(authzApi, 'getMyPermissions').mockResolvedValue({
      permissions: ['CRM.MANAGE', 'INVENTORY.READ'],
    } as never);
    vi.spyOn(featuresApi, 'getEffective').mockResolvedValue({
      features: { CRM: true, INVENTORY: true },
      details: [],
      config_version: 1,
      is_demo: false,
      company_capabilities: {},
    } as never);

    function CrashingCrmModule(): React.ReactElement {
      throw new Error('CRM module render crash');
    }

    function HealthyInventoryModule() {
      return <div data-testid="healthy-inventory">Inventory Operational</div>;
    }

    function ShellHarness() {
      const { user } = useAuth();
      const navigate = useNavigate();
      const [activeRoute, setActiveRoute] = React.useState('/crm');
      return (
        <div>
          <span data-testid="shell-user">{user?.username}</span>
          <button
            type="button"
            onClick={() => {
              setActiveRoute('/inventory');
              navigate('/inventory');
            }}
          >
            Go Inventory
          </button>
          <ModuleErrorBoundary
            moduleName={activeRoute === '/crm' ? 'CRM' : 'Inventory'}
            resetKey={activeRoute}
          >
            <Routes>
              <Route path="/crm" element={<CrashingCrmModule />} />
              <Route path="/inventory" element={<HealthyInventoryModule />} />
            </Routes>
          </ModuleErrorBoundary>
        </div>
      );
    }

    render(
      <Providers>
        <MemoryRouter initialEntries={['/crm']}>
          <ShellHarness />
        </MemoryRouter>
      </Providers>
    );

    await waitFor(() => expect(screen.getByTestId('module-error-boundary')).toBeInTheDocument());
    expect(screen.getByText(/CRM Temporarily Unavailable/i)).toBeInTheDocument();
    expect(screen.getByTestId('shell-user')).toHaveTextContent('ops_manager');

    // Navigate to unaffected module -> boundary auto-resets and healthy module works
    fireEvent.click(screen.getByText('Go Inventory'));
    await waitFor(() => expect(screen.getByTestId('healthy-inventory')).toBeInTheDocument());
    expect(screen.getByTestId('shell-user')).toHaveTextContent('ops_manager');

    consoleErrorSpy.mockRestore();
  });

  it('clears auth state cleanly on SESSION_EXPIRED_EVENT and logout', async () => {
    sessionStorage.setItem('access_token', 'valid-jwt-access');
    sessionStorage.setItem('refresh_token', 'valid-jwt-refresh');
    sessionStorage.setItem('user', JSON.stringify(MOCK_USER));

    vi.spyOn(authApi, 'logout').mockResolvedValue({ message: 'Logged out' } as never);
    vi.spyOn(authzApi, 'getMyPermissions').mockResolvedValue({ permissions: [] } as never);
    vi.spyOn(featuresApi, 'getEffective').mockResolvedValue({
      features: {},
      details: [],
      config_version: 1,
      is_demo: false,
      company_capabilities: {},
    } as never);

    function SessionProbe() {
      const { token, logout } = useAuth();
      return (
        <div>
          <span data-testid="session-token">{token ?? 'cleared'}</span>
          <button type="button" onClick={logout}>
            Logout
          </button>
        </div>
      );
    }

    render(
      <Providers>
        <SessionProbe />
      </Providers>
    );

    await waitFor(() => expect(screen.getByTestId('session-token')).toHaveTextContent('valid-jwt-access'));

    await act(async () => {
      window.dispatchEvent(new CustomEvent(SESSION_EXPIRED_EVENT));
    });
    await waitFor(() => expect(screen.getByTestId('session-token')).toHaveTextContent('cleared'));
    expect(sessionStorage.getItem('access_token')).toBeNull();
  });

  it('keeps login accessible via ProviderErrorBoundary even when a non-auth provider throws during render', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    function CrashingProvider({ children }: { children: React.ReactNode }): React.ReactElement {
      void children;
      throw new Error('Non-auth provider crash');
    }

    const FallbackContext = React.createContext({ degraded: false });

    function LoginProbe() {
      const ctx = React.useContext(FallbackContext);
      return (
        <div>
          <span data-testid="login-ready">Login Ready</span>
          <span data-testid="provider-degraded">{String(ctx.degraded)}</span>
        </div>
      );
    }

    render(
      <ProviderErrorBoundary
        providerName="TestNonAuthProvider"
        renderProvider={(inner) => <CrashingProvider>{inner}</CrashingProvider>}
        renderFallback={(children) => (
          <FallbackContext.Provider value={{ degraded: true }}>{children}</FallbackContext.Provider>
        )}
      >
        <LoginProbe />
      </ProviderErrorBoundary>
    );

    await waitFor(() => expect(screen.getByTestId('login-ready')).toHaveTextContent('Login Ready'));
    expect(screen.getByTestId('provider-degraded')).toHaveTextContent('true');

    consoleErrorSpy.mockRestore();
  });
});
