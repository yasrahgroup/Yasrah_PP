import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { usePermissions } from './PermissionContext';
import { canAccessPath } from './path-permissions';
import { useFeatures } from '../features/FeatureContext';

interface RouteGuardProps {
  children: ReactNode;
  requiredFeature?: string;
}

export function RouteGuard({ children, requiredFeature }: RouteGuardProps) {
  const { isLoading, isPlatformRole, userRole } = usePermissions();
  const { isFeatureEnabled } = useFeatures();
  const location = useLocation();

  if (isLoading) {
    return null;
  }

  const path = location.pathname + location.search;

  // Platform roles bypass all checks
  if (isPlatformRole) {
    return <>{children}</>;
  }

  // Check path permission
  if (!canAccessPath(path, userRole)) {
    return <Navigate to="/dashboard" replace state={{ from: path }} />;
  }

  // Check feature enablement
  if (requiredFeature && !isFeatureEnabled(requiredFeature)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
}

/**
 * Hook for programmatic route access checks
 */
export function useRouteGuard() {
  const { isLoading, isPlatformRole, userRole } = usePermissions();
  const { isFeatureEnabled } = useFeatures();

  return {
    canAccess: (path: string, featureKey?: string) => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
      if (!canAccessPath(path, userRole)) return false;
      if (featureKey && !isFeatureEnabled(featureKey)) return false;
      return true;
    },
    isLoading,
  };
}

export default RouteGuard;