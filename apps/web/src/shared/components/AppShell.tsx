import { useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { AiCopilotDrawer } from './AiCopilotDrawer';
import { ModuleErrorBoundary } from './ModuleErrorBoundary';
import { useAuth } from '../../platform/authentication/auth-context';
import { usePermissions } from '../../platform/authorization/PermissionContext';

function deriveModuleLabel(pathname: string): string {
  const segment = pathname.split('/').filter(Boolean)[0] || 'workspace';
  return segment
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function AppShell() {
  const { user, logout } = useAuth();
  const { isDegraded: permissionsDegraded, refreshPermissions } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-[var(--color-bg-primary)]">
      <a
        href="#main-content"
        className="skip-link sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[var(--z-tooltip)] focus:px-4 focus:py-2 focus:bg-[var(--color-brand-primary)] focus:text-white focus:rounded-md focus:shadow-lg"
      >
        Skip to main content
      </a>
      <ModuleErrorBoundary
        moduleName="Navigation"
        resetKey={location.pathname}
        onNavigateHome={() => navigate('/dashboard')}
      >
        <Sidebar
          user={user}
          onLogout={handleLogout}
          mobileOpen={mobileNavOpen}
          onMobileClose={() => setMobileNavOpen(false)}
        />
      </ModuleErrorBoundary>
      <div className="flex-1 flex flex-col min-w-0 relative">
        <ModuleErrorBoundary
          moduleName="Header"
          resetKey={location.pathname}
          onNavigateHome={() => navigate('/dashboard')}
        >
          <Topbar
            user={user}
            onLogout={handleLogout}
            onOpenMobileMenu={() => setMobileNavOpen(true)}
            mobileMenuOpen={mobileNavOpen}
            onOpenCopilot={() => setCopilotOpen(true)}
          />
        </ModuleErrorBoundary>
        <main id="main-content" tabIndex={-1} className="flex-1 sm:p-[var(--space-6)] outline-none relative z-[var(--z-base)]">
          {permissionsDegraded && (
            <div
              role="status"
              data-testid="permissions-degraded-banner"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950"
            >
              <div className="flex items-center gap-2.5 text-sm">
                <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  Authorization service is temporarily degraded. Protected operations are locked (fail-closed) while your session remains active.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void refreshPermissions()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry Permissions
              </button>
            </div>
          )}
          <ModuleErrorBoundary
            moduleName={deriveModuleLabel(location.pathname)}
            resetKey={location.pathname}
            onNavigateHome={() => navigate('/dashboard')}
          >
            <Outlet />
          </ModuleErrorBoundary>
        </main>
      </div>
      <AiCopilotDrawer
        isOpen={copilotOpen}
        onClose={() => setCopilotOpen(false)}
        contextModule={deriveModuleLabel(location.pathname)}
      />
    </div>
  );
}
