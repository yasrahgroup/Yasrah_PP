import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { type ReactNode } from 'react';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { Loading } from '../../shared/components/Loading';
import { useAuth } from '../../platform/authentication/auth-context';
import { useFeatures } from '../../platform/features/FeatureContext';
import { canAccessPath } from '../../platform/authorization/path-permissions';
import { isPlatformRoleName } from '../../platform/authorization/permissions';
import { usePermissions } from '../../platform/authorization/PermissionContext';

export function AuthGuard() {
  const { token, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <Loading />;
  }

  if (!token) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function FeatureRouteGuard({ featureKey, children }: { featureKey: string; children: ReactNode }) {
  const { getFeatureStatus, refreshFeatures } = useFeatures();
  const status = getFeatureStatus(featureKey);

  if (status === 'LOADING') {
    return <Loading />;
  }

  if (status === 'ERROR') {
    return (
      <div className="bg-white border border-amber-200 rounded-xl p-8 text-center max-w-lg mx-auto mt-12 space-y-3">
        <h2 className="text-lg font-semibold text-slate-900">Module Availability Could Not Be Verified</h2>
        <p className="text-sm text-slate-600">
          Feature entitlements for <span className="font-mono text-xs">{featureKey}</span> are temporarily unavailable.
          Your session remains active and unaffected modules remain accessible.
        </p>
        <button
          type="button"
          onClick={() => void refreshFeatures()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800"
        >
          <RefreshCw className="w-4 h-4" />
          Retry Feature Check
        </button>
      </div>
    );
  }

  if (status !== 'ENABLED') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto mt-12">
        <h2 className="text-lg font-semibold text-slate-900">Feature Not Enabled</h2>
        <p className="text-sm text-slate-500 mt-2">
          The <span className="font-mono text-xs">{featureKey}</span> capability is not enabled for your company.
          Contact your Platform Administrator if you need access.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

export function PlatformAdminGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { isDegraded, refreshPermissions } = usePermissions();
  const location = useLocation();

  if (!isPlatformRoleName(user?.role)) {
    return <Navigate to="/dashboard" replace />;
  }
  if (isDegraded) {
    return (
      <div className="bg-white border border-amber-200 rounded-xl p-8 text-center max-w-lg mx-auto mt-12 space-y-3">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-900">Permissions Temporarily Unavailable</h2>
        <p className="text-sm text-slate-600">
          Platform administration actions are fail-closed while the authorization service is degraded. Your session remains active.
        </p>
        <button
          type="button"
          onClick={() => void refreshPermissions()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800"
        >
          <RefreshCw className="w-4 h-4" />
          Retry Permissions
        </button>
      </div>
    );
  }
  const effectivePath = location.search ? `${location.pathname}${location.search}` : location.pathname;
  if (!canAccessPath(effectivePath, user?.role, user?.username)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto mt-12">
        <h2 className="text-lg font-semibold text-slate-900">Access Denied</h2>
        <p className="text-sm text-slate-500 mt-2">
          Your platform role does not have permission to access <span className="font-mono text-xs">{effectivePath}</span>.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}

export function PermissionRouteGuard({ path, featureKey, children }: { path: string; featureKey?: string; children: ReactNode }) {
  const { user } = useAuth();
  const { isFeatureEnabled } = useFeatures();
  const { checkModulePermission, isLoading: permissionsLoading, isDegraded, refreshPermissions } = usePermissions();
  const location = useLocation();

  // Wait for the effective permission set before deciding; fail closed while loading
  if (permissionsLoading) {
    return <Loading />;
  }

  const effectivePath = location.search ? `${location.pathname}${location.search}` : (path || location.pathname);

  // When permissions are degraded, keep the authenticated shell (/dashboard) reachable
  // while failing closed for all protected business module routes.
  if (isDegraded) {
    if (path === '/dashboard' || path === '/notifications') {
      return <>{children}</>;
    }
    return (
      <div className="bg-white border border-amber-200 rounded-xl p-8 text-center max-w-lg mx-auto mt-12 space-y-3">
        <ShieldAlert className="w-8 h-8 text-amber-600 mx-auto" />
        <h2 className="text-lg font-semibold text-slate-900">Protected Module Locked (Permissions Degraded)</h2>
        <p className="text-sm text-slate-600">
          Authorization permissions could not be loaded for <span className="font-mono text-xs">{effectivePath}</span>.
          Protected operations fail closed until permissions recover. Your session remains active.
        </p>
        <button
          type="button"
          onClick={() => void refreshPermissions()}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-slate-900 text-white hover:bg-slate-800"
        >
          <RefreshCw className="w-4 h-4" />
          Retry Permissions
        </button>
      </div>
    );
  }

  if (featureKey && !isFeatureEnabled(featureKey)) {
    return <FeatureRouteGuard featureKey={featureKey}>{children}</FeatureRouteGuard>;
  }

  if (!canAccessPath(effectivePath, user?.role, user?.username, (p) => checkModulePermission(p))) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-lg mx-auto mt-12">
        <h2 className="text-lg font-semibold text-slate-900">Access Denied</h2>
        <p className="text-sm text-slate-500 mt-2">
          Your role does not have permission to access <span className="font-mono text-xs">{effectivePath}</span>.
        </p>
      </div>
    );
  }
  return <>{children}</>;
}
