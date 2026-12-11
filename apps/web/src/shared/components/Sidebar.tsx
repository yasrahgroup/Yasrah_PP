import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ChevronDown,
  LogOut,
  Menu,
  PanelLeftClose,
  Search,
  X,
} from 'lucide-react';
import { reportsApi } from '../api/endpoints';
import {
  NAVIGATION_CATEGORIES,
  NavCategory,
  NavItem,
  NavSubgroup,
  filterNavigationCategories,
  findActiveNavTrail,
  isNavItemActive,
} from '../../platform/navigation/navigation';
import { useFeatures } from '../../platform/features/FeatureContext';
import { usePermissions } from '../../platform/authorization/PermissionContext';

export interface SidebarProps {
  user: { full_name: string; role: string; tenant_id?: string | null; username?: string | null } | null;
  onLogout: () => void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

interface FloatingTooltipState {
  label: string;
  sublabel?: string;
  badge?: string | number;
  top: number;
  left: number;
}

type BadgeCounts = Record<NonNullable<NavItem['badgeKey']>, number>;

export function Sidebar({
  user,
  onLogout,
  mobileOpen = false,
  onMobileClose,
}: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { features: enabledFeatures } = useFeatures();
  const { checkModulePermission } = usePermissions();

  // Responsive collapse state: compact icon rail on tablet (<1024px), expanded on desktop (>=1024px)
  const [collapsed, setCollapsed] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1024 : false
  );
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [tooltip, setTooltip] = useState<FloatingTooltipState | null>(null);

  const activeTrail = useMemo(
    () => findActiveNavTrail(location.pathname, location.search),
    [location.pathname, location.search]
  );

  const isPlatformUser = Boolean(
    user?.role && ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'].includes(user.role.toUpperCase())
  );

  // Expand Workspace and Manufacturing Operations by default (or Platform Admin for platform roles), plus active parent category
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>(() => ({
    workspace: !isPlatformUser,
    'manufacturing-operations': !isPlatformUser,
    'platform-admin': isPlatformUser,
    ...(activeTrail.categoryId ? { [activeTrail.categoryId]: true } : {}),
  }));

  // Expand all Manufacturing subgroups initially, or keep active subgroup open
  const [expandedSubgroups, setExpandedSubgroups] = useState<Record<string, boolean>>(() => ({
    'mfg-planning': true,
    'mfg-production-ops': true,
    'mfg-quality-rework': true,
    'mfg-packing-completion': true,
    ...(activeTrail.subgroupId ? { [activeTrail.subgroupId]: true } : {}),
  }));

  // Handle responsive viewport transitions cleanly
  useEffect(() => {
    const handleResize = () => {
      const width = window.innerWidth;
      const mobile = width < 768;
      setIsMobileViewport(mobile);
      if (!mobile && width < 1024) {
        setCollapsed(true);
      } else if (width >= 1024) {
        setCollapsed(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Automatically expand the parent category & subgroup when navigating to a new route
  useEffect(() => {
    if (activeTrail.categoryId) {
      setExpandedCategories((prev) =>
        prev[activeTrail.categoryId!] ? prev : { ...prev, [activeTrail.categoryId!]: true }
      );
    }
    if (activeTrail.subgroupId) {
      setExpandedSubgroups((prev) =>
        prev[activeTrail.subgroupId!] ? prev : { ...prev, [activeTrail.subgroupId!]: true }
      );
    }
  }, [activeTrail.categoryId, activeTrail.subgroupId]);

  // Close mobile drawer when route changes
  useEffect(() => {
    if (mobileOpen && onMobileClose) {
      onMobileClose();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname, location.search]);

  // Keyboard shortcut: '/' focuses sidebar navigation search when not typing elsewhere
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (e.key === '/' && !isEditable && !collapsed) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [collapsed]);

  // Fetch live production summary for pending task badges (Manager/Admin roles only to avoid 403)
  const canReadSummary = Boolean(
    user?.role && ['ADMIN', 'MANAGER'].includes(user.role.toUpperCase())
  );

  const { data: summary } = useQuery({
    queryKey: ['production-summary'],
    queryFn: () => reportsApi.getProductionSummary(),
    enabled: canReadSummary,
    retry: false,
    staleTime: 30_000,
  });

  const badgeCounts: BadgeCounts = useMemo(() => {
    const orders = summary?.orders || [];
    const pendingOrders = orders.filter(
      (o) => o.status === 'DRAFT' || o.status === 'READY_FOR_JOB_CARD'
    ).length;
    const activeJobCards = orders.filter(
      (o) => Boolean(o.job_card_no) && o.status !== 'COMPLETED'
    ).length;

    return {
      pendingOrders,
      activeJobCards,
      inProduction: summary?.in_production || 0,
      completedOrders: summary?.completed || 0,
      overdueOrders: summary?.overdue || 0,
    };
  }, [summary]);

  const filteredCategories = useMemo(
    () => filterNavigationCategories(NAVIGATION_CATEGORIES, searchQuery, user?.role, enabledFeatures, user?.username, checkModulePermission),
    [searchQuery, user?.role, user?.username, enabledFeatures, checkModulePermission]
  );

  const isSearching = searchQuery.trim().length > 0;
  const effectiveCollapsed = isMobileViewport ? false : collapsed;

  const toggleCategory = (categoryId: string) => {
    setExpandedCategories((prev) => ({
      ...prev,
      [categoryId]: !prev[categoryId],
    }));
  };

  const toggleSubgroup = (subgroupId: string) => {
    setExpandedSubgroups((prev) => ({
      ...prev,
      [subgroupId]: !prev[subgroupId],
    }));
  };

  const handleCollapsedSearchClick = () => {
    setCollapsed(false);
    setTooltip(null);
    setTimeout(() => searchInputRef.current?.focus(), 180);
  };

  const handleCollapsedCategoryClick = (category: NavCategory) => {
    setTooltip(null);
    if (category.items && category.items.length === 1) {
      navigate(category.items[0].path);
      return;
    }
    setCollapsed(false);
    setExpandedCategories((prev) => ({ ...prev, [category.id]: true }));
  };

  const showFloatingTooltip = (
    e: React.MouseEvent<HTMLElement>,
    data: Omit<FloatingTooltipState, 'top' | 'left'>
  ) => {
    if (!effectiveCollapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      ...data,
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  };

  const hideFloatingTooltip = () => setTooltip(null);

  const getBadgeValue = (badgeKey?: NavItem['badgeKey']): number => {
    if (!badgeKey) return 0;
    return badgeCounts[badgeKey] || 0;
  };

  const renderBadge = (item: NavItem) => {
    if (item.staticBadge) {
      return (
        <span className="text-caption bg-[var(--sidebar-accent-light)] text-[var(--sidebar-accent)] font-semibold px-1.5 py-0.5 rounded border border-[var(--sidebar-accent)]/30 flex-shrink-0">
          {item.staticBadge}
        </span>
      );
    }
    const count = getBadgeValue(item.badgeKey);
    if (!count || count <= 0) return null;

    const badgeTone =
      item.badgeKey === 'overdueOrders'
        ? 'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)] border-[var(--color-status-danger-border)]'
        : item.badgeKey === 'completedOrders'
          ? 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)] border-[var(--color-status-success-border)]'
          : 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)] border-[var(--color-status-info-border)]';

    return (
      <span
        className={`min-w-[var(--badge-height)] h-[var(--badge-height)] px-1.5 rounded-full text-caption font-semibold inline-flex items-center justify-center border flex-shrink-0 ${badgeTone}`}
      >
        {count}
      </span>
    );
  };

  const renderNavItem = (item: NavItem, indented = false) => {
    const active = isNavItemActive(item, location.pathname, location.search);
    const Icon = item.icon;

    return (
      <NavLink
        key={item.id}
        to={item.path}
        onClick={() => onMobileClose?.()}
        className={`group relative flex items-center justify-between min-h-[var(--sidebar-item-height)] px-2.5 rounded-md text-body-sm transition-all duration-[var(--transition-base)] ${indented ? 'pl-[var(--sidebar-indent)]' : ''
          } ${active
            ? 'bg-sidebar-bg-active text-sidebar-text-primary font-semibold shadow-sm'
            : 'text-sidebar-text-secondary hover:text-sidebar-text-primary hover:bg-sidebar-bg-hover'
          }`}
        aria-current={active ? 'page' : undefined}
      >
        {active && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r bg-[var(--sidebar-accent)]"
          />
        )}
        <div className="flex items-center gap-2.5 min-w-0">
          <Icon
            className={`w-icon-sm h-icon-sm flex-shrink-0 transition-colors duration-[var(--transition-fast)] ${active ? 'text-sidebar-accent-light' : 'text-sidebar-text-secondary group-hover:text-sidebar-accent-light'
              }`}
            aria-hidden="true"
          />
          <span className="truncate">{item.label}</span>
        </div>
        <div className="flex items-center gap-1.5 ml-1.5 flex-shrink-0">
          {renderBadge(item)}
        </div>
      </NavLink>
    );
  };

  const renderSubgroup = (subgroup: NavSubgroup) => {
    const isSubgroupExpanded = isSearching || Boolean(expandedSubgroups[subgroup.id]);
    const isSubgroupActive = activeTrail.subgroupId === subgroup.id;
    const SubIcon = subgroup.icon;
    const subgroupContentId = `subgroup-content-${subgroup.id}`;

    return (
      <div key={subgroup.id} className="pt-1">
        <button
          type="button"
          onClick={() => toggleSubgroup(subgroup.id)}
          aria-expanded={isSubgroupExpanded}
          aria-controls={subgroupContentId}
          className={`w-full flex items-center justify-between h-7 px-2 rounded text-overline transition-colors duration-[var(--transition-fast)] ${isSubgroupActive
            ? 'text-sidebar-accent-light bg-white/[0.05]'
            : 'text-sidebar-text-secondary hover:text-sidebar-accent-light hover:bg-sidebar-bg-hover'
            }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <SubIcon className="w-3 h-3 flex-shrink-0 opacity-85" aria-hidden="true" />
            <span className="truncate">{subgroup.label}</span>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            <ChevronDown
              className={`w-3 h-3 transition-transform duration-[var(--transition-base)] ${isSubgroupExpanded ? '' : '-rotate-90'
                }`}
              aria-hidden="true"
            />
          </div>
        </button>

        <div
          id={subgroupContentId}
          className={`grid transition-[grid-template-rows,opacity] duration-[var(--transition-base)] ease-out ${isSubgroupExpanded ? 'grid-rows-[1fr] opacity-100 mt-0.5' : 'grid-rows-[0fr] opacity-0'
            }`}
        >
          <div className="overflow-hidden">
            <div className="pl-2 pr-0.5 py-0.5 space-y-0.5 border-l border-white/[0.08] ml-2.5">
              {subgroup.items.map((item) => renderNavItem(item))}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderCategory = (category: NavCategory) => {
    const CatIcon = category.icon;
    const isCategoryActive = activeTrail.categoryId === category.id;
    const isExpanded = isSearching || Boolean(expandedCategories[category.id]);
    const isPrimary = category.variant === 'primary';
    const categoryBadgeCount = category.badgeKey ? getBadgeValue(category.badgeKey) : 0;
    const categoryContentId = `category-content-${category.id}`;

    if (effectiveCollapsed) {
      const targetPath =
        category.items?.[0]?.path || category.subgroups?.[0]?.items[0]?.path || '/dashboard';
      const itemCount =
        (category.items?.length || 0) +
        (category.subgroups?.reduce((acc, sg) => acc + sg.items.length, 0) || 0);

      return (
        <div key={category.id} className="relative flex justify-center">
          <button
            type="button"
            onClick={() => handleCollapsedCategoryClick(category)}
            onMouseEnter={(e) =>
              showFloatingTooltip(e, {
                label: category.label,
                sublabel:
                  category.items && category.items.length === 1
                    ? category.items[0].label
                    : `${itemCount} modules`,
                badge: categoryBadgeCount > 0 ? categoryBadgeCount : undefined,
              })
            }
            onMouseLeave={hideFloatingTooltip}
            aria-label={category.label}
            aria-expanded={isExpanded}
            aria-controls={categoryContentId}
            data-target={targetPath}
            className={`relative w-11 h-11 flex items-center justify-center rounded-lg transition-all duration-[var(--transition-base)] ${isPrimary
              ? isCategoryActive
                ? 'bg-sidebar-brand-primary text-sidebar-text-primary shadow-sm ring-2 ring-sidebar-accent/50'
                : 'bg-sidebar-brand-primary/85 text-sidebar-text-primary hover:bg-sidebar-brand-primary'
              : isCategoryActive
                ? 'bg-sidebar-bg-active text-sidebar-text-primary shadow-sm'
                : 'text-sidebar-text-secondary hover:text-sidebar-text-primary hover:bg-sidebar-bg-hover'
              }`}
          >
            <CatIcon className="w-[18px] h-[18px]" />
            {categoryBadgeCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-amber-400 ring-2 ring-sidebar-bg" aria-hidden="true" />
            )}
          </button>
        </div>
      );
    }

    return (
      <div key={category.id} className={isPrimary ? 'pt-1' : ''}>
        <button
          type="button"
          onClick={() => toggleCategory(category.id)}
          aria-expanded={isExpanded}
          aria-controls={categoryContentId}
          className={`w-full flex items-center justify-between px-3 rounded-lg text-body-sm font-semibold transition-all duration-[var(--transition-base)] ${isPrimary
            ? `h-10 shadow-sm ${isCategoryActive
              ? 'bg-sidebar-brand-primary text-sidebar-text-primary ring-1 ring-sidebar-accent/50'
              : 'bg-sidebar-brand-hover text-sidebar-text-primary hover:bg-sidebar-brand-primary'
            }`
            : `h-9 ${isCategoryActive
              ? 'bg-white/[0.08] text-sidebar-text-primary'
              : 'text-sidebar-text-secondary hover:text-sidebar-text-primary hover:bg-sidebar-bg-hover'
            }`
            }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <CatIcon
              className={`w-[16px] h-[16px] flex-shrink-0 ${isPrimary
                ? 'text-white'
                : isCategoryActive
                  ? 'text-sidebar-accent-light'
                  : 'text-sidebar-text-secondary'
                }`}
              aria-hidden="true"
            />
            <span className="truncate">{category.label}</span>
          </div>
          <div className="flex items-center gap-1.5 flex-shrink-0">
            {categoryBadgeCount > 0 && (
              <span
                className={`min-w-[var(--badge-height)] h-[var(--badge-height)] px-1.5 rounded-full text-caption font-bold inline-flex items-center justify-center ${isPrimary
                  ? 'bg-white/20 text-white'
                  : 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)] border border-[var(--color-status-info-border)]'
                  }`}
                aria-label={`${categoryBadgeCount} items in ${category.label}`}
              >
                {categoryBadgeCount}
              </span>
            )}
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform duration-[var(--transition-base)] ${isPrimary ? 'text-white/90' : 'text-sidebar-text-secondary'
                } ${isExpanded ? '' : '-rotate-90'}`}
              aria-hidden="true"
            />
          </div>
        </button>

        <div
          id={categoryContentId}
          className={`grid transition-[grid-template-rows,opacity] duration-[var(--transition-base)] ease-out ${isExpanded ? 'grid-rows-[1fr] opacity-100 mt-1' : 'grid-rows-[0fr] opacity-0'
            }`}
        >
          <div className="overflow-hidden">
            {category.items && (
              <div className="pl-2 pr-0.5 pb-1 space-y-0.5">
                {category.items.map((item) => renderNavItem(item))}
              </div>
            )}
            {category.subgroups && (
              <div className="pl-1.5 pr-0.5 pb-1.5 space-y-1">
                {category.subgroups.map((sg) => renderSubgroup(sg))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const sidebarContent = (
    <aside
      aria-label="Primary ERP Navigation"
      className={`sticky top-0 z-50 h-screen bg-sidebar-bg text-sidebar-text-primary transition-[width] duration-300 ease-in-out flex flex-col flex-shrink-0 select-none border-r border-sidebar-border ${effectiveCollapsed ? 'w-[var(--sidebar-width-collapsed)]' : 'w-[var(--sidebar-width-expanded)]'
        }`}
    >
      {/* Brand Header */}
      <div
        className={`h-[var(--sidebar-header-height)] flex items-center border-b border-white/[0.08] flex-shrink-0 ${effectiveCollapsed ? 'justify-center' : 'justify-between px-4'
          }`}
      >
        {!effectiveCollapsed && (
          <div className="flex items-center gap-3 min-w-0">
            <svg
              className="w-8 h-8 flex-shrink-0"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <polygon points="4,26 10,6 15,6 9,26" fill="var(--sidebar-accent)" />
              <polygon points="12,26 18,6 23,6 17,26" fill="var(--sidebar-brand-primary)" />
              <polygon points="20,26 26,6 31,6 25,26" fill="var(--sidebar-accent-light)" />
            </svg>
            <div className="min-w-0">
              <div className="text-[14px] font-bold tracking-[0.06em] leading-tight text-white">
                YASRAH
              </div>
              <div className="text-[7.5px] font-semibold tracking-[0.2em] text-sidebar-text-secondary uppercase truncate">
                Glass Manufacturing
              </div>
            </div>
          </div>
        )}

        {isMobileViewport ? (
          <button
            type="button"
            onClick={onMobileClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-sidebar-text-secondary hover:bg-sidebar-bg-hover hover:text-sidebar-text-primary transition-colors duration-[var(--transition-fast)]"
            title="Close navigation"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCollapsed(!collapsed);
              setTooltip(null);
            }}
            className="w-8 h-8 flex items-center justify-center rounded-lg text-sidebar-text-secondary hover:bg-sidebar-bg-hover hover:text-sidebar-text-primary transition-colors duration-[var(--transition-fast)]"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <Menu className="w-5 h-5" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      {/* Navigation Search */}
      <div className="px-2.5 pt-2.5 pb-1.5 border-b border-white/[0.06] flex-shrink-0">
        {!effectiveCollapsed ? (
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-sidebar-text-muted absolute left-2.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('');
                  searchInputRef.current?.blur();
                }
              }}
              placeholder="Search"
              aria-label="Search navigation modules"
              className="w-full h-input pl-8 pr-7 rounded-md bg-white/[0.06] border border-white/[0.08] text-caption text-sidebar-text-primary placeholder:text-sidebar-text-muted focus:outline-none focus:bg-white/[0.1] focus:border-sidebar-accent/60 transition-colors duration-[var(--transition-fast)]"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2 text-sidebar-text-secondary hover:text-sidebar-text-primary"
                title="Clear search"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="absolute right-2 text-caption text-sidebar-text-muted border border-white/[0.1] rounded px-1 py-0.2 pointer-events-none">
                /
              </span>
            )}
          </div>
        ) : (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={handleCollapsedSearchClick}
              onMouseEnter={(e) =>
                showFloatingTooltip(e, {
                  label: 'Search Navigation',
                  sublabel: 'Expand and filter modules',
                })
              }
              onMouseLeave={hideFloatingTooltip}
              className="w-11 h-8 flex items-center justify-center rounded-md bg-white/[0.06] text-sidebar-text-secondary hover:text-sidebar-text-primary hover:bg-white/[0.12] transition-colors duration-[var(--transition-fast)]"
              aria-label="Search navigation"
            >
              <Search className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Navigation Scroll Area */}
      <nav className="flex-1 px-2.5 py-2.5 space-y-1.5 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
        {filteredCategories.length > 0 ? (
          filteredCategories.map((category) => renderCategory(category))
        ) : (
          !effectiveCollapsed && (
            <div className="px-3 py-6 text-center">
              <p className="text-caption text-sidebar-text-secondary">
                No modules match <span className="text-white font-medium">"{searchQuery}"</span>
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="mt-2 text-caption text-sidebar-accent hover:text-sidebar-accent-light font-medium"
              >
                Reset search
              </button>
            </div>
          )
        )}
      </nav>

      {/* User Info & Footer */}
      <div className="p-3 border-t border-white/[0.08] space-y-2 bg-sidebar-bg flex-shrink-0">
        {!effectiveCollapsed && user && (
          <div className="flex items-center gap-2.5 px-2 py-1.5 rounded-lg bg-white/[0.04]">
            <div className="w-8 h-8 rounded-full bg-sidebar-brand-primary text-sidebar-text-primary flex items-center justify-center text-caption font-bold flex-shrink-0">
              {user.full_name?.charAt(0) || 'U'}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-body-sm font-semibold text-white truncate">
                {user.full_name}
              </div>
              <div className="text-caption text-sidebar-text-muted truncate capitalize">
                {user.role?.replace(/_/g, ' ')}
              </div>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="p-1 text-sidebar-text-secondary hover:text-red-400 hover:bg-sidebar-bg-hover rounded transition-colors duration-[var(--transition-fast)]"
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Server & Environment Indicator */}
        {!effectiveCollapsed ? (
          <div className="flex items-center justify-between px-2 pt-0.5 text-caption text-sidebar-text-muted">
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>ERP Production Server</span>
            </div>
            <span className="text-overline bg-white/[0.08] px-1.5 py-0.5 rounded text-sidebar-accent-light">
              (GST)
            </span>
          </div>
        ) : (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onLogout}
              onMouseEnter={(e) =>
                showFloatingTooltip(e, {
                  label: 'Sign Out',
                  sublabel: user ? `${user.full_name} (${user.role})` : undefined,
                })
              }
              onMouseLeave={hideFloatingTooltip}
              className="p-2 text-sidebar-text-secondary hover:text-red-400 hover:bg-sidebar-bg-hover rounded-lg transition-colors duration-[var(--transition-fast)]"
              aria-label="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Floating Tooltip for Collapsed Sidebar with collision detection */}
      {effectiveCollapsed && tooltip && (
        <div
          role="tooltip"
          style={{
            top: Math.min(Math.max(tooltip.top, 16), window.innerHeight - 16),
            left: Math.min(Math.max(tooltip.left, 16), window.innerWidth - 156),
          }}
          className="fixed -translate-y-1/2 z-[var(--z-tooltip)] pointer-events-none px-3 py-2 rounded-lg bg-sidebar-bg border border-sidebar-border shadow-xl text-sidebar-text-primary min-w-[var(--tooltip-max-width)]"
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-caption font-semibold whitespace-nowrap">{tooltip.label}</span>
            {tooltip.badge !== undefined && (
              <span className="px-1.5 py-0.5 rounded-full text-caption font-bold bg-sidebar-brand-primary text-sidebar-text-primary">
                {tooltip.badge}
              </span>
            )}
          </div>
          {tooltip.sublabel && (
            <div className="text-caption text-sidebar-text-secondary mt-0.5 whitespace-nowrap">
              {tooltip.sublabel}
            </div>
          )}
        </div>
      )}
    </aside>
  );

  // Mobile (<768px): render as an off-canvas drawer when open
  if (isMobileViewport) {
    if (!mobileOpen) return null;
    return (
      <div id="mobile-navigation" className="fixed inset-0 z-50 flex md:hidden">
        <div
          className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
          onClick={onMobileClose}
          aria-hidden="true"
        />
        <div className="relative z-10 h-full">{sidebarContent}</div>
      </div>
    );
  }

  // Tablet & Desktop: render docked sidebar (or overlay if expanded on tablet)
  return sidebarContent;
}
