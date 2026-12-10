import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Sidebar } from './Sidebar';
import { Topbar } from './Topbar';
import { useAuth } from '../../platform/authentication/auth-context';

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
      <Sidebar
        user={user}
        onLogout={handleLogout}
        mobileOpen={mobileNavOpen}
        onMobileClose={() => setMobileNavOpen(false)}
      />
      <div className="flex-1 flex flex-col min-w-0 relative">
        <Topbar
          user={user}
          onLogout={handleLogout}
          onOpenMobileMenu={() => setMobileNavOpen(true)}
          mobileMenuOpen={mobileNavOpen}
        />
        <main id="main-content" tabIndex={-1} className="flex-1 sm:p-[var(--space-6)] outline-none relative z-[var(--z-base)]">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
