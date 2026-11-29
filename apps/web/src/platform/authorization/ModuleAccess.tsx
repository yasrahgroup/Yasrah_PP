import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useRBAC } from './RBACProvider';

export interface ModuleAccessContextValue {
  canAccessModule: (moduleKey: string) => boolean;
  canAccessModuleAction: (moduleKey: string, action: string) => boolean;
  accessibleModules: string[];
  isLoading: boolean;
}

const ModuleAccessContext = createContext<ModuleAccessContextValue | null>(null);

export function ModuleAccessProvider({ children }: { children: ReactNode }) {
  const { permissions, isLoading, isPlatformRole } = useRBAC();

  const canAccessModule = useMemo(() => {
    return (moduleKey: string): boolean => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
      // Check if user has any permission for this module
      for (const perm of permissions) {
        if (perm.startsWith(moduleKey.toUpperCase() + '.')) {
          return true;
        }
      }
      return false;
    };
  }, [permissions, isLoading, isPlatformRole]);

  const canAccessModuleAction = useMemo(() => {
    return (moduleKey: string, action: string): boolean => {
      if (isLoading) return false;
      if (isPlatformRole) return true;
      const permKey = `${moduleKey.toUpperCase()}.${action.toUpperCase()}`;
      return permissions.has(permKey);
    };
  }, [permissions, isLoading, isPlatformRole]);

  const accessibleModules = useMemo(() => {
    if (isLoading || isPlatformRole) return [];
    const modules = new Set<string>();
    for (const perm of permissions) {
      const moduleKey = perm.split('.')[0];
      modules.add(moduleKey);
    }
    return Array.from(modules);
  }, [permissions, isLoading, isPlatformRole]);

  const value: ModuleAccessContextValue = {
    canAccessModule,
    canAccessModuleAction,
    accessibleModules,
    isLoading,
  };

  return (
    <ModuleAccessContext.Provider value={value}>
      {children}
    </ModuleAccessContext.Provider>
  );
}

export function useModuleAccess(): ModuleAccessContextValue {
  const context = useContext(ModuleAccessContext);
  if (!context) {
    throw new Error('useModuleAccess must be used within a ModuleAccessProvider');
  }
  return context;
}

/**
 * Component to conditionally render content based on module access
 */
export function ModuleGate({
  moduleKey,
  action,
  children,
  fallback = null,
}: {
  moduleKey: string;
  action?: string;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { canAccessModule, canAccessModuleAction, isLoading } = useModuleAccess();

  if (isLoading) return null;

  const hasAccess = action ? canAccessModuleAction(moduleKey, action) : canAccessModule(moduleKey);

  if (hasAccess) {
    return <>{children}</>;
  }

  return <>{fallback}</>;
}

/**
 * Hook for checking multiple module accesses at once
 */
export function useMultiModuleAccess() {
  const { canAccessModule, canAccessModuleAction } = useModuleAccess();

  return {
    checkModules: (moduleKeys: string[]) => {
      const results: Record<string, boolean> = {};
      for (const key of moduleKeys) {
        results[key] = canAccessModule(key);
      }
      return results;
    },
    checkModuleActions: (checks: Array<{ moduleKey: string; actions: string[] }>) => {
      const results: Record<string, Record<string, boolean>> = {};
      for (const check of checks) {
        results[check.moduleKey] = {};
        for (const action of check.actions) {
          results[check.moduleKey][action] = canAccessModuleAction(check.moduleKey, action);
        }
      }
      return results;
    },
  };
}

export default ModuleAccessContext;