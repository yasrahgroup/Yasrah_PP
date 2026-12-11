import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useEffect, type ReactNode } from 'react';
import { Loading } from '../../shared/components/Loading';
import { useAuth } from '../../platform/authentication/auth-context';
import { useFeatures } from '../../platform/features/FeatureContext';
import { canAccessPath } from '../../platform/authorization/path-permissions';
import { isPlatformRoleName } from '../../platform/authorization/permissions';
import { usePermissions } from '../../platform/authorization/PermissionContext';

export function AuthGuard() {
  const { token, isLoading } = useAuth();

  useEffect(() => {
    if (!isLoading && !token) {
      window.location.href = '/login';
    }
  }, [isLoading, token]);

  if (isLoading || !token) {
    return <Loading />;
  }

  return <Outlet />;
}

export function FeatureRouteGuard({ featureKey, children }: { featureKey: string; children: ReactNode }) {
  const { isFeatureEnabled } = useFeatures();
  if (!isFeatureEnabled(featureKey)) {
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
  const location = useLocation();
  if (!isPlatformRoleName(user?.role)) {
    return <Navigate to="/dashboard" replace />;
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
  const { checkModulePermission, isLoading: permissionsLoading } = usePermissions();
  const location = useLocation();

  if (featureKey && !isFeatureEnabled(featureKey)) {
    return <FeatureRouteGuard featureKey={featureKey}>{children}</FeatureRouteGuard>;
  }

  // Wait for the effective permission set before deciding; fail closed while loading
  if (permissionsLoading) {
    return <Loading />;
  }

  const effectivePath = location.search ? `${location.pathname}${location.search}` : (path || location.pathname);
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
