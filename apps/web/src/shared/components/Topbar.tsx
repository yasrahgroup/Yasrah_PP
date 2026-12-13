import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Bell, Menu, LogOut, Check, ArrowRight, Sparkles, Sun, Moon } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import {
  NAVIGATION_CATEGORIES,
  filterNavigationCategories,
  findActiveNavTrail,
  type NavItem,
} from '../../platform/navigation/navigation';
import { notificationsApi, ordersApi } from '../api/endpoints';
import { useFeatures } from '../../platform/features/FeatureContext';
import { usePermissions } from '../../platform/authorization/PermissionContext';
import { canAccessPath } from '../../platform/authorization/path-permissions';

interface TopbarProps {
  user: { full_name: string; role: string; username?: string | null } | null;
  onLogout: () => void;
  onOpenMobileMenu?: () => void;
  mobileMenuOpen?: boolean;
  onOpenCopilot?: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Admin',
  MANAGER: 'Manager',
  COMPANY_OWNER: 'Company Owner',
  COMPANY_ADMIN: 'Company Admin',
  GENERAL_MANAGER: 'General Manager',
  OPERATIONS_MANAGER: 'Operations Manager',
  PRODUCTION_MANAGER: 'Production Manager',
  PRODUCTION_SUPERVISOR: 'Production Supervisor',
  OPERATOR: 'Operator',
  MACHINE_OPERATOR: 'Machine Operator',
  QC: 'Quality Control',
  QC_INSPECTOR: 'Quality Inspector',
  QUALITY_MANAGER: 'Quality Manager',
  PACKING: 'Packing',
  PACKING_OPERATOR: 'Packing Operator',
  WAREHOUSE_MANAGER: 'Warehouse Manager',
  WAREHOUSE_OPERATOR: 'Warehouse Operator',
  DISPATCH_MANAGER: 'Dispatch Manager',
  DISPATCH_OPERATOR: 'Dispatch Operator',
  SALES_MANAGER: 'Sales Manager',
  SALES_EXECUTIVE: 'Sales Executive',
  ESTIMATION_ENGINEER: 'Estimation Engineer',
  PROCUREMENT_MANAGER: 'Procurement Manager',
  PROCUREMENT_EXECUTIVE: 'Procurement Executive',
  PROJECT_MANAGER: 'Project Manager',
  SITE_ENGINEER: 'Site Engineer',
  FINANCE_MANAGER: 'Finance Manager',
  ACCOUNTANT: 'Accountant',
  FINANCE_VIEWER: 'Finance Viewer',
  HR_MANAGER: 'HR Manager',
  AUDITOR: 'Auditor',
  CUSTOMER: 'Customer',
  SUPPLIER: 'Supplier',
  PLATFORM_SUPER_ADMIN: 'Platform Super Admin',
  PLATFORM_ADMIN: 'Platform Admin',
  PLATFORM_SUPPORT: 'Platform Support',
  PLATFORM_SUPPORT_ADMIN: 'Platform Support Admin',
  PLATFORM_FINANCE_ADMIN: 'Platform Finance Admin',
  PLATFORM_AUDITOR: 'Platform Auditor',
};

export function Topbar({ user, onLogout, onOpenMobileMenu, mobileMenuOpen = false, onOpenCopilot }: TopbarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedSearchIdx, setSelectedSearchIdx] = useState(0);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [isDarkTheme, setIsDarkTheme] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem('yasrah-theme');
    return saved === 'dark';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkTheme) {
      root.dataset.theme = 'dark';
      root.classList.add('dark');
      window.localStorage.setItem('yasrah-theme', 'dark');
    } else {
      root.dataset.theme = 'light';
      root.classList.remove('dark');
      window.localStorage.setItem('yasrah-theme', 'light');
    }
  }, [isDarkTheme]);

  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  const activeTrail = useMemo(
    () => findActiveNavTrail(location.pathname, location.search),
    [location.pathname, location.search]
  );

  // Live notifications
  const { data: notificationsData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list({ page: 1, page_size: 15 }),
    enabled: Boolean(user),
    retry: false,
    staleTime: 30_000,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const unreadCount = notificationsData?.unread_count ?? 0;
  const notifications = notificationsData?.items ?? [];

  // Global search results: matching nav items + matching orders (only for roles authorized to view orders)
  const trimmedQuery = searchQuery.trim();
  const { features: enabledFeatures } = useFeatures();
  const canSearchOrders = useMemo(
    () =>
      Boolean(user) &&
      canAccessPath('/orders', user?.role, user?.username) &&
      enabledFeatures.PRODUCTION !== false,
    [user, enabledFeatures]
  );

  const { data: orderSearchData } = useQuery({
    queryKey: ['topbar-order-search', trimmedQuery, user?.role],
    queryFn: () => ordersApi.list({ search: trimmedQuery, page: 1, page_size: 5 }),
    enabled: canSearchOrders && trimmedQuery.length >= 2 && searchOpen,
    staleTime: 15_000,
    retry: false,
  });

  const { checkModulePermission } = usePermissions();
  const searchResults = useMemo(() => {
    if (!trimmedQuery) return [];
    const items: Array<{ id: string; label: string; sublabel: string; path: string }> = [];

    const filteredCats = filterNavigationCategories(
      NAVIGATION_CATEGORIES,
      trimmedQuery,
      user?.role,
      enabledFeatures,
      user?.username,
      checkModulePermission
    );
    const pushNavItem = (item: NavItem, context: string) => {
      items.push({
        id: `nav-${item.id}`,
        label: item.label,
        sublabel: context,
        path: item.path,
      });
    };

    for (const cat of filteredCats) {
      if (cat.items) {
        cat.items.forEach((item) => pushNavItem(item, cat.label));
      }
      if (cat.subgroups) {
        cat.subgroups.forEach((sg) =>
          sg.items.forEach((item) => pushNavItem(item, `${cat.label} · ${sg.label}`))
        );
      }
    }

    const orders = canSearchOrders ? (orderSearchData?.items ?? []) : [];
    for (const order of orders) {
      items.push({
        id: `order-${order.id}`,
        label: order.job_card_no ? `${order.order_no} (${order.job_card_no})` : order.order_no,
        sublabel: `${order.customer_name || 'Order'} · ${order.status}`,
        path: `/job-cards/${order.id}`,
      });
    }

    return items.slice(0, 10);
  }, [trimmedQuery, user?.role, user?.username, enabledFeatures, canSearchOrders, orderSearchData, checkModulePermission]);

  useEffect(() => {
    setSelectedSearchIdx(0);
  }, [searchResults.length, trimmedQuery]);

  // Close popovers on outside click
  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifContainerRef.current && !notifContainerRef.current.contains(target)) {
        setNotificationsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setSearchOpen(false);
        setNotificationsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const initials = useMemo(() => {
    const name = user?.full_name?.trim();
    if (!name) return 'U';
    const parts = name.split(/\s+/);
    return parts.length >= 2
      ? `${parts[0][0]}${parts[1][0]}`.toUpperCase()
      : name.slice(0, 2).toUpperCase();
  }, [user?.full_name]);

  const roleLabel = user?.role ? (ROLE_LABELS[user.role.toUpperCase()] || user.role) : 'Operator';

  const handleSelectResult = (path: string) => {
    navigate(path);
    setSearchOpen(false);
    setSearchQuery('');
  };

  return (
    <header className="h-[var(--topbar-height)] bg-[var(--color-bg-surface)] border-b border-[var(--color-border-subtle)] flex items-center justify-between px-4 sm:px-6 flex-shrink-0 sticky top-0 z-[var(--z-sticky)]" role="banner">
      <div className="flex items-center gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            className="md:hidden p-2 -ml-1 min-w-[var(--touch-target-min)] min-h-[var(--touch-target-min)] flex items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-primary)] hover:text-[var(--color-text-primary)] transition-colors duration-[var(--transition-fast)] focus-ring"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-navigation"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
        )}

        <nav className="hidden md:flex items-center gap-2 text-sm min-w-0" aria-label="Breadcrumb">
          <span className="font-semibold text-[var(--color-text-primary)] truncate">
            {activeTrail.categoryLabel}
          </span>
          {activeTrail.subgroupLabel && (
            <>
              <span className="text-[var(--color-text-muted)]" aria-hidden="true">/</span>
              <span className="text-[var(--color-text-secondary)] truncate">{activeTrail.subgroupLabel}</span>
            </>
          )}
          <span className="text-[var(--color-text-muted)]" aria-hidden="true">/</span>
          <span className="text-[var(--color-text-muted)] truncate" aria-current="page">{activeTrail.itemLabel}</span>
        </nav>
      </div>

      <div className="flex items-center gap-3 ml-auto">
        <div ref={searchContainerRef} className="relative hidden sm:block">
          <div className="flex items-center w-[var(--topbar-search-width)] h-input rounded-md px-3 bg-[var(--color-bg-primary)] border border-[var(--color-border-default)] focus-within:border-[var(--color-border-focus)]">
            <Search className="w-4 h-4 text-[var(--color-text-muted)] flex-shrink-0" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={(e) => {
                if (!searchOpen || searchResults.length === 0) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setSelectedSearchIdx((i) => Math.min(i + 1, searchResults.length - 1));
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setSelectedSearchIdx((i) => Math.max(i - 1, 0));
                } else if (e.key === 'Enter' && searchResults[selectedSearchIdx]) {
                  e.preventDefault();
                  handleSelectResult(searchResults[selectedSearchIdx].path);
                }
              }}
              className="ml-2 w-full text-body-sm text-[var(--color-text-primary)] outline-none bg-transparent placeholder-[var(--color-text-muted)]"
              placeholder="Search"
              aria-label="Global search"
              aria-expanded={searchOpen && trimmedQuery.length > 0}
              aria-autocomplete="list"
            />
          </div>

          {searchOpen && trimmedQuery.length > 0 && (
            <div
              className="absolute right-0 mt-1.5 w-[var(--topbar-dropdown-width-sm)] bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] rounded-lg shadow-xl overflow-hidden z-[var(--z-dropdown)]"
              role="listbox"
              aria-label="Search results"
            >
              {searchResults.length > 0 ? (
                <ul className="max-h-80 overflow-y-auto divide-y divide-[var(--color-border-subtle)]">
                  {searchResults.map((res, idx) => (
                    <li key={res.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectResult(res.path)}
                        onMouseEnter={() => setSelectedSearchIdx(idx)}
                        className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                          idx === selectedSearchIdx
                            ? 'bg-[var(--color-bg-primary)] text-[var(--color-brand-primary-text)]'
                            : 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)]'
                        }`}
                        role="option"
                        aria-selected={idx === selectedSearchIdx}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{res.label}</div>
                          <div className="text-caption text-[var(--color-text-muted)] truncate">{res.sublabel}</div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 flex-shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="px-4 py-6 text-center text-caption text-[var(--color-text-muted)]">
                  No modules or orders match "{trimmedQuery}"
                </div>
              )}
            </div>
          )}
        </div>

        {onOpenCopilot && (
          <button
            type="button"
            onClick={onOpenCopilot}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)] hover:opacity-90 text-xs font-semibold transition-opacity focus-ring"
            aria-label="Open Yasrah AI Copilot"
            title="Yasrah AI Copilot (AI-016)"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span className="hidden lg:inline">AI Copilot</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setIsDarkTheme((prev) => !prev)}
          className="p-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] rounded-lg transition-colors duration-[var(--transition-fast)] focus-ring"
          aria-label={isDarkTheme ? 'Switch to light theme' : 'Switch to dark theme'}
          title={isDarkTheme ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          {isDarkTheme ? <Sun className="w-5 h-5" aria-hidden="true" /> : <Moon className="w-5 h-5" aria-hidden="true" />}
        </button>

        <div ref={notifContainerRef} className="relative">
          <button
            type="button"
            onClick={() => setNotificationsOpen((prev) => !prev)}
            className="relative p-2 text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] rounded-lg transition-colors duration-[var(--transition-fast)] focus-ring"
            aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : 'Notifications'}
            aria-haspopup="dialog"
            aria-expanded={notificationsOpen}
          >
            <Bell className="w-5 h-5" aria-hidden="true" />
            {unreadCount > 0 && (
              <span
                className="absolute right-0.5 top-0.5 min-w-[var(--badge-height-sm)] h-[var(--badge-height-sm)] px-1 rounded-full bg-[var(--color-status-danger-text)] text-white text-caption leading-4 font-bold"
                aria-label={`${unreadCount} unread notifications`}
                aria-hidden="true"
              >
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {notificationsOpen && (
            <div
              role="dialog"
              aria-label="Notifications"
              className="absolute right-0 mt-1.5 w-[var(--topbar-dropdown-width-md)] bg-[var(--color-bg-surface)] border border-[var(--color-border-default)] rounded-lg shadow-xl overflow-hidden z-[var(--z-dropdown)]"
            >
              <div className="px-4 py-3 border-b border-[var(--color-border-subtle)] flex items-center justify-between">
                <span className="text-body-sm font-semibold text-[var(--color-text-primary)]">Notifications</span>
                {unreadCount > 0 && (
                  <span className="text-caption font-medium text-[var(--color-brand-primary-text)]">
                    {unreadCount} unread
                  </span>
                )}
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-[var(--color-border-subtle)]">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center text-caption text-[var(--color-text-muted)]">
                    No notifications yet
                  </div>
                ) : (
                  notifications.map((n) => (
                    <div
                      key={n.id}
                      className={`px-4 py-3 flex items-start justify-between gap-2 ${
                        n.is_read ? 'opacity-75' : 'bg-[var(--color-bg-primary)]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!n.is_read) markReadMutation.mutate(n.id);
                          if (n.deep_link) {
                            navigate(n.deep_link);
                            setNotificationsOpen(false);
                          }
                        }}
                        className="text-left flex-1 min-w-0"
                      >
                        <div className="text-body-sm font-semibold text-[var(--color-text-primary)] truncate">
                          {n.title}
                        </div>
                        <div className="text-body-sm text-[var(--color-text-secondary)] mt-0.5 line-clamp-2">
                          {n.body}
                        </div>
                        <div className="text-caption text-[var(--color-text-muted)] mt-1">
                          {formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}
                        </div>
                      </button>
                      {!n.is_read && (
                        <button
                          type="button"
                          onClick={() => markReadMutation.mutate(n.id)}
                          className="p-1 rounded text-[var(--color-text-muted)] hover:text-[var(--color-brand-primary-text)] transition-colors duration-[var(--transition-fast)]"
                          title="Mark as read"
                          aria-label="Mark notification as read"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="hidden sm:flex sm:items-center gap-3">
          <div className="w-[var(--topbar-avatar-size)] h-[var(--topbar-avatar-size)] rounded-full bg-[var(--color-brand-primary-light)] flex items-center justify-center text-[var(--color-brand-primary-text)] text-caption font-bold flex-shrink-0" aria-hidden="true">
            {initials}
          </div>
          <div className="leading-tight text-right">
            <div className="text-body-sm font-semibold text-[var(--color-text-primary)]">
              {user?.full_name || 'User'}
            </div>
            <div className="text-caption text-[var(--color-text-muted)] capitalize">{roleLabel.toLowerCase()}</div>
          </div>
        </div>

        <div className="w-8 h-8 flex items-center justify-center">
          <button
            type="button"
            onClick={onLogout}
            className="w-full h-full flex items-center justify-center rounded-lg text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-primary)] transition-colors duration-[var(--transition-fast)] focus-ring"
            aria-label={`Sign out ${user?.full_name || 'User'}`}
            title="Sign out"
          >
            <LogOut className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}