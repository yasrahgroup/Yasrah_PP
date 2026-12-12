import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import type { ProductionOrderSummary } from '@yasrah/api-client';
import { reportsApi, rawMaterialsApi } from '../../../shared/api/endpoints';
import { StatusBadge } from '../../../shared/components/ui/StatusBadge';
import { Button } from '../../../shared/components/ui/Button';
import { Card } from '../../../shared/components/ui/Card';
import { DataTable } from '../../../shared/components/DataTable';
import { CardGridSkeleton, TableSkeleton } from '../../../shared/components/Loading';
import {
  TrendingUp,
  Package,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  ArrowRight,
  Activity,
  Layers,
  BarChart3,
  PieChart,
  Users,
  ShieldAlert,
  QrCode,
  FileText,
  Scissors,
  ShoppingCart,
  ShieldCheck,
  Sparkles,
  Inbox,
  Warehouse,
  Factory,
  Truck,
  CreditCard,
  Wrench,
  Ruler,
  Zap,
  ExternalLink,
  Disc,
  Flame,
  Boxes,
} from 'lucide-react';
import { format, subDays } from 'date-fns';
import { useAuth } from '../../../platform/authentication/auth-context';
import { useFeatures } from '../../../platform/features/FeatureContext';
import { canAccessPath } from '../../../platform/authorization/path-permissions';
import { usePermissions } from '../../../platform/authorization/PermissionContext';
import { getRoleDashboardConfig } from '../roleDashboardRegistry';
import {
  BarChart,
  Bar,
  PieChart as RechartsPieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Area,
  AreaChart,
} from 'recharts';

const STAT_ICON_STYLES = {
  info: 'bg-[var(--color-status-info-bg)] text-[var(--color-status-info-text)]',
  warning: 'bg-[var(--color-status-warning-bg)] text-[var(--color-status-warning-text)]',
  success: 'bg-[var(--color-status-success-bg)] text-[var(--color-status-success-text)]',
  danger: 'bg-[var(--color-status-danger-bg)] text-[var(--color-status-danger-text)]',
  accent: 'bg-[var(--color-brand-accent-light)] text-[var(--color-brand-accent-text)]',
  secondary: 'bg-[var(--color-brand-secondary-light)] text-[var(--color-brand-secondary-text)]',
} as const;

const MODULE_CARD_STYLES = {
  production: { bg: 'bg-blue-50', border: 'border-blue-100', text: 'text-blue-700', icon: Factory, color: 'info' },
  inventory: { bg: 'bg-emerald-50', border: 'border-emerald-100', text: 'text-emerald-700', icon: Warehouse, color: 'success' },
  quality: { bg: 'bg-amber-50', border: 'border-amber-100', text: 'text-amber-700', icon: ShieldCheck, color: 'warning' },
  sales: { bg: 'bg-purple-50', border: 'border-purple-100', text: 'text-purple-700', icon: TrendingUp, color: 'accent' },
  crm: { bg: 'bg-indigo-50', border: 'border-indigo-100', text: 'text-indigo-700', icon: Users, color: 'info' },
  estimation: { bg: 'bg-teal-50', border: 'border-teal-100', text: 'text-teal-700', icon: Ruler, color: 'secondary' },
  finance: { bg: 'bg-violet-50', border: 'border-violet-100', text: 'text-violet-700', icon: CreditCard, color: 'accent' },
  procurement: { bg: 'bg-orange-50', border: 'border-orange-100', text: 'text-orange-700', icon: ShoppingCart, color: 'warning' },
  maintenance: { bg: 'bg-slate-50', border: 'border-slate-100', text: 'text-slate-700', icon: Wrench, color: 'secondary' },
  packing: { bg: 'bg-cyan-50', border: 'border-cyan-100', text: 'text-cyan-700', icon: Truck, color: 'info' },
  glassEngineering: { bg: 'bg-rose-50', border: 'border-rose-100', text: 'text-rose-700', icon: Scissors, color: 'danger' },
  reports: { bg: 'bg-pink-50', border: 'border-pink-100', text: 'text-pink-700', icon: BarChart3, color: 'accent' },
} as const;

const CHART_COLORS = {
  primary: '#1d68b8',
  success: '#0d9488',
  warning: '#d97706',
  danger: '#ef4444',
  info: '#6366f1',
  purple: '#8b5cf6',
  pink: '#ec4899',
  cyan: '#06b6d4',
};

interface ModuleCard {
  id: string;
  label: string;
  icon: React.ReactNode;
  path: string;
  description: string;
  badge?: string;
  color: keyof typeof STAT_ICON_STYLES;
  variant: 'primary' | 'secondary';
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isFeatureEnabled, isDemo, configVersion } = useFeatures();
  const { checkModulePermission } = usePermissions();

  // Dynamic feature authorization checks
  const hasProduction = isFeatureEnabled('PRODUCTION');
  const hasInventory = isFeatureEnabled('INVENTORY');
  const hasQuality = isFeatureEnabled('QUALITY');
  const hasSales = isFeatureEnabled('SALES');
  const hasCrm = isFeatureEnabled('CRM');
  const hasFinance = isFeatureEnabled('FINANCE');
  const hasEstimation = isFeatureEnabled('ESTIMATION');
  const hasProcurement = isFeatureEnabled('PROCUREMENT');
  const hasPacking = isFeatureEnabled('PACKING');
  const hasGlassEngineering = isFeatureEnabled('GLASS_ENGINEERING');
  const hasReports = isFeatureEnabled('REPORTS');
  const hasMaintenance = isFeatureEnabled('MAINTENANCE');

  const canReadSummary = Boolean(
    canAccessPath('/orders', user?.role, user?.username, checkModulePermission)
  );

  // Production summary queried only if company has PRODUCTION authorized
  const { data: summary, isLoading: summaryLoading, error: summaryError, refetch: refetchSummary } = useQuery({
    queryKey: ['production-summary'],
    queryFn: () => reportsApi.getProductionSummary(),
    enabled: canReadSummary && hasProduction,
    retry: false,
  });

  // Inventory availability queried only if company has INVENTORY authorized
  const { data: inventory, isLoading: inventoryLoading, refetch: refetchInventory } = useQuery({
    queryKey: ['inventory-availability'],
    queryFn: () => rawMaterialsApi.getAvailability(),
    enabled: canReadSummary && hasInventory,
    retry: false,
  });

  const isLoading = (hasProduction && summaryLoading) || (hasInventory && inventoryLoading);

  // Build module cards dynamically from enabled features
  const moduleCards = useMemo((): ModuleCard[] => {
    const cards: ModuleCard[] = [];

    if (hasProduction) {
      cards.push({
        id: 'scan',
        label: 'Shop-Floor Terminal',
        icon: <QrCode className="w-5 h-5" />,
        path: '/scan',
        description: 'QR scan at work centers',
        color: 'info',
        variant: 'secondary',
      });
      cards.push({
        id: 'job-cards',
        label: 'Job Cards & QR',
        icon: <FileText className="w-5 h-5" />,
        path: '/job-cards',
        description: 'Production travelers & tracking',
        color: 'info',
        variant: 'secondary',
      });
      cards.push({
        id: 'cutting',
        label: 'Cutting Optimizer',
        icon: <Scissors className="w-5 h-5" />,
        path: '/cutting-optimization',
        description: 'Sheet nesting & yield optimization',
        color: 'secondary',
        variant: 'secondary',
      });
      // Specific MES Station Scanners (Steps 3 to 6)
      cards.push({
        id: 'cutting-station',
        label: 'Glass Cutting Station',
        icon: <Scissors className="w-5 h-5" />,
        path: '/scan?station=WC-CUT-01',
        description: 'WC-CUT-01 · CNC glass cutting & lites',
        badge: 'Step 3',
        color: 'info',
        variant: 'secondary',
      });
      cards.push({
        id: 'grinding-station',
        label: 'Edge Grinding Station',
        icon: <Disc className="w-5 h-5" />,
        path: '/scan?station=WC-EDG-01',
        description: 'WC-EDG-01 · Double edger & arris processing',
        badge: 'Step 4',
        color: 'info',
        variant: 'primary',
      });
      cards.push({
        id: 'tempering-station',
        label: 'Tempering Furnace Station',
        icon: <Flame className="w-5 h-5" />,
        path: '/scan?station=WC-TMP-01',
        description: 'WC-TMP-01 · Heating, quenching & roller bed',
        badge: 'Step 5',
        color: 'warning',
        variant: 'secondary',
      });
      cards.push({
        id: 'igu-station',
        label: 'IGU Assembly Station',
        icon: <Boxes className="w-5 h-5" />,
        path: '/scan?station=WC-IGU-01',
        description: 'WC-IGU-01 · Insulated glass unit & seal',
        badge: 'Step 6',
        color: 'info',
        variant: 'secondary',
      });
    }

    if (hasInventory) {
      cards.push({
        id: 'inventory',
        label: 'Inventory Management',
        icon: <Warehouse className="w-5 h-5" />,
        path: '/inventory',
        description: 'Stock levels, transfers, valuation',
        color: 'success',
        variant: 'primary',
      });
      cards.push({
        id: 'materials',
        label: 'Material Issue',
        icon: <Package className="w-5 h-5" />,
        path: '/materials',
        description: 'Raw material issuance to production',
        color: 'success',
        variant: 'secondary',
      });
      if (hasPacking) {
        cards.push({
          id: 'packing',
          label: 'Packing & Dispatch',
          icon: <Truck className="w-5 h-5" />,
          path: '/packing',
          description: 'Rack management & shipping',
          color: 'info',
          variant: 'secondary',
        });
      }
    }

    if (hasQuality) {
      cards.push({
        id: 'quality',
        label: 'Quality Control',
        icon: <ShieldCheck className="w-5 h-5" />,
        path: '/qc',
        description: 'Inspections, NCRs, rework management',
        color: 'warning',
        variant: 'primary',
      });
    }

    if (hasSales || hasCrm) {
      cards.push({
        id: 'sales',
        label: 'Sales & CRM',
        icon: <TrendingUp className="w-5 h-5" />,
        path: '/sales',
        description: 'Quotations, orders, site surveys',
        color: 'accent',
        variant: 'primary',
      });
    }

    if (hasEstimation) {
      cards.push({
        id: 'estimation',
        label: 'Glass Estimation',
        icon: <Ruler className="w-5 h-5" />,
        path: '/estimations',
        description: 'Area calc, costing, VAT, margins',
        color: 'secondary',
        variant: 'secondary',
      });
    }

    if (hasFinance) {
      cards.push({
        id: 'finance',
        label: 'Finance & VAT',
        icon: <CreditCard className="w-5 h-5" />,
        path: '/finance',
        description: 'Invoices, payments, expenses',
        color: 'accent',
        variant: 'secondary',
      });
    }

    if (hasProcurement) {
      cards.push({
        id: 'procurement',
        label: 'Procurement',
        icon: <ShoppingCart className="w-5 h-5" />,
        path: '/purchasing',
        description: 'Purchase orders, suppliers',
        color: 'warning',
        variant: 'secondary',
      });
    }

    if (hasMaintenance) {
      cards.push({
        id: 'maintenance',
        label: 'Maintenance',
        icon: <Wrench className="w-5 h-5" />,
        path: '/maintenance',
        description: 'Preventive, downtime, equipment',
        color: 'secondary',
        variant: 'secondary',
      });
    }

    if (hasGlassEngineering) {
      cards.push({
        id: 'glass-engineering',
        label: 'Glass Engineering',
        icon: <Scissors className="w-5 h-5" />,
        path: '/cutting-optimization',
        description: 'Cutting optimization & BOM',
        color: 'danger',
        variant: 'secondary',
      });
    }

    if (hasReports) {
      cards.push({
        id: 'reports',
        label: 'Reports & Analytics',
        icon: <BarChart3 className="w-5 h-5" />,
        path: '/reports',
        description: 'Production, inventory, financial',
        color: 'accent',
        variant: 'secondary',
      });
    }

    return cards.filter((card) => canAccessPath(card.path, user?.role, user?.username, checkModulePermission));
  }, [
    hasProduction, hasInventory, hasQuality, hasSales, hasCrm,
    hasEstimation, hasFinance, hasProcurement, hasMaintenance,
    hasPacking, hasGlassEngineering, hasReports, user, checkModulePermission
  ]);

  // Process data for charts
  const productionTrendData = useMemo(() => {
    if (!summary?.orders) return [];
    const ordersByDate = new Map<string, { created: number; completed: number }>();
    const today = new Date();

    for (let i = 6; i >= 0; i--) {
      const date = format(subDays(today, i), 'MMM dd');
      ordersByDate.set(date, { created: 0, completed: 0 });
    }

    summary.orders.forEach((order) => {
      const orderDate = format(new Date(order.delivery_date), 'MMM dd');
      if (ordersByDate.has(orderDate)) {
        const entry = ordersByDate.get(orderDate)!;
        entry.created++;
      }
      if (order.status === 'COMPLETED') {
        if (ordersByDate.has(orderDate)) {
          const entry = ordersByDate.get(orderDate)!;
          entry.completed++;
        }
      }
    });

    return Array.from(ordersByDate.entries()).map(([date, counts]) => ({
      date,
      created: counts.created,
      completed: counts.completed,
    }));
  }, [summary]);

  const statusDistributionData = useMemo(() => {
    if (!summary?.orders) return [];
    const statusCounts = new Map<string, number>();
    summary.orders.forEach((order) => {
      statusCounts.set(order.status, (statusCounts.get(order.status) || 0) + 1);
    });
    return Array.from(statusCounts.entries()).map(([status, count]) => ({
      name: status.replace(/_/g, ' '),
      value: count,
    }));
  }, [summary]);

  const inventoryData = useMemo(() => {
    if (!inventory) return [];
    return inventory.slice(0, 8).map((item) => ({
      name: item.material_code,
      onHand: item.total_on_hand,
      available: item.total_available,
      reserved: item.total_reserved,
    }));
  }, [inventory]);

  const customerData = useMemo(() => {
    if (!summary?.orders) return [];
    const customerCounts = new Map<string, number>();
    summary.orders.forEach((order) => {
      customerCounts.set(order.customer_name, (customerCounts.get(order.customer_name) || 0) + 1);
    });
    return Array.from(customerCounts.entries())
      .map(([name, count]) => ({ name, orders: count }))
      .sort((a, b) => b.orders - a.orders)
      .slice(0, 6);
  }, [summary]);

  // Production KPIs (only populated if PRODUCTION authorized)
  const stats = [
    { label: 'Total Orders', value: summary?.total_orders || 0, icon: Package, variant: 'info' as const, destination: '/orders' },
    { label: 'In Production', value: summary?.in_production || 0, icon: TrendingUp, variant: 'warning' as const, destination: '/orders?status=IN_PRODUCTION' },
    { label: 'Completed', value: summary?.completed || 0, icon: CheckCircle, variant: 'success' as const, destination: '/orders?status=COMPLETED' },
    { label: 'Overdue', value: summary?.overdue || 0, icon: AlertTriangle, variant: 'danger' as const, destination: '/orders?overdue=true' },
  ];

  const secondaryStats = [
    { label: 'Avg Progress', value: `${(((summary?.orders?.reduce((acc, o) => acc + o.progress_pct, 0) ?? 0) / (summary?.orders?.length || 1)) || 0).toFixed(1)}%`, icon: Activity, variant: 'info' as const },
    { label: 'Total Area', value: `${(summary?.orders?.reduce((acc, o) => acc + (Number(o.area_m2) || 0), 0) || 0).toFixed(0)} m²`, icon: Layers, variant: 'success' as const },
    ...(hasInventory
      ? [
          { label: 'Low Stock Items', value: inventory?.filter((i) => i.low_stock).length || 0, icon: AlertTriangle, variant: 'warning' as const, destination: '/inventory' },
          { label: 'Active Materials', value: inventory?.length || 0, icon: BarChart3, variant: 'info' as const, destination: '/inventory' },
        ]
      : []),
  ];

  const columns = [
    {
      key: 'order_no',
      header: 'Order Number',
      render: (row: ProductionOrderSummary) => <span className="font-mono font-medium">{row.order_no}</span>,
      sortable: true,
    },
    { key: 'customer_name', header: 'Customer', sortable: true },
    { key: 'project_name', header: 'Project', sortable: true },
    { key: 'product_name', header: 'Product', sortable: true },
    { key: 'quantity', header: 'Quantity', className: 'text-right', sortable: true },
    {
      key: 'area_m2',
      header: 'Area (sq m)',
      className: 'text-right',
      sortable: true,
      render: (row: ProductionOrderSummary) => {
        const val = Number(row.area_m2);
        return Number.isNaN(val) ? 'None' : val.toFixed(2);
      },
    },
    {
      key: 'delivery_date',
      header: 'Delivery Date',
      sortable: true,
      render: (row: ProductionOrderSummary) => format(new Date(row.delivery_date), 'MMM d, yyyy'),
    },
    {
      key: 'status',
      header: 'Status',
      sortable: true,
      render: (row: ProductionOrderSummary) => <StatusBadge status={row.status} size="sm" />,
    },
    {
      key: 'progress_pct',
      header: 'Progress',
      className: 'text-right',
      render: (row: ProductionOrderSummary) => (
        <div className="w-32">
          <div
            className="h-2 bg-[var(--color-neutral-200)] rounded-full overflow-hidden"
            role="progressbar"
            aria-valuenow={row.progress_pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progress: ${row.progress_pct.toFixed(1)}%`}
          >
            <div
              className="h-full bg-[var(--color-brand-primary)] rounded-full transition-all"
              style={{ width: `${row.progress_pct}%` }}
            />
          </div>
          <span className="text-caption text-[var(--color-text-muted)] mt-1 block text-right">
            {row.progress_pct.toFixed(1)}%
          </span>
        </div>
      ),
    },
    {
      key: 'job_card_no',
      header: 'Job Card',
      sortable: true,
      render: (row: ProductionOrderSummary) =>
        row.job_card_no ? (
          <span className="font-mono text-body-sm text-blue-600 font-semibold">{row.job_card_no}</span>
        ) : (
          <span className="text-[var(--color-text-muted)]">None</span>
        ),
    },
  ];

  if (isLoading) {
    return (
      <div className="space-y-6">
        <CardGridSkeleton count={4} />
        <CardGridSkeleton count={4} />
        <TableSkeleton rows={6} columns={6} />
      </div>
    );
  }

  // Redirect or guard platform admins
  const isPlatformRole = Boolean(
    user?.role &&
      ['PLATFORM_SUPER_ADMIN', 'PLATFORM_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_SUPPORT_ADMIN'].includes(
        user.role.toUpperCase()
      )
  );

  if (isPlatformRole) {
    return (
      <div
        className="card max-w-xl mx-auto my-12 text-center py-10 px-8 space-y-4 border border-blue-200 bg-gradient-to-b from-blue-50/50 to-white shadow-sm rounded-2xl"
        role="status"
      >
        <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl bg-blue-600 text-white mx-auto shadow-md">
          <ShieldAlert className="w-8 h-8" aria-hidden="true" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900">Platform Administration Portal</h2>
        <p className="text-sm text-slate-600">
          You are authenticated with the global platform role{' '}
          <span className="font-semibold text-blue-700">{user?.role}</span>. Company business dashboards are isolated
          to tenant manufacturing organizations.
        </p>
        <div className="pt-2">
          <Button type="button" variant="primary" onClick={() => navigate('/platform-admin')}>
            Open Platform Administration
          </Button>
        </div>
      </div>
    );
  }

  if (!canReadSummary) {
    const roleConfig = getRoleDashboardConfig(user?.role);
    return (
      <div className="space-y-6 pb-12 max-w-5xl mx-auto">
        {/* Dedicated Role Workspace Header */}
        <Card className="p-6 bg-slate-900 text-white rounded-2xl shadow-sm border border-slate-800">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-xs font-mono font-bold uppercase tracking-wider border border-blue-400/30">
                  {user?.role || 'Operator Terminal'}
                </span>
                <span className="text-xs text-slate-300 font-medium">Logged in as {user?.full_name || user?.username}</span>
              </div>
              <h1 className="text-2xl font-bold mt-1 text-white">{roleConfig.workspaceTitle}</h1>
              <p className="text-xs text-slate-300 mt-1">{roleConfig.subtitle}</p>
              <div className="flex flex-wrap items-center gap-1.5 mt-3">
                {roleConfig.workflowSteps.map((step, idx) => (
                  <span key={step} className="inline-flex items-center gap-1 text-[11px] bg-slate-800 text-slate-200 px-2 py-0.5 rounded-md border border-slate-700">
                    <span className="text-blue-400 font-semibold">{idx + 1}.</span> {step}
                  </span>
                ))}
              </div>
            </div>
            {moduleCards.length > 0 && (
              <Button
                type="button"
                variant="primary"
                onClick={() => navigate(moduleCards[0].path)}
                className="bg-blue-600 hover:bg-blue-500 text-white shadow-md shrink-0"
              >
                <Zap className="w-4 h-4 mr-1.5" />
                Launch {moduleCards[0].label}
              </Button>
            )}
          </div>
        </Card>

        {/* Authorized Modules Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Authorized Modules & Work Stations ({moduleCards.length})
            </span>
            <span className="text-xs text-slate-400">{roleConfig.restrictionNote}</span>
          </div>

          {moduleCards.length === 0 ? (
            <Card className="p-8 text-center text-slate-500">
              No authorized modules assigned to this user profile. Please contact your Platform or Company Administrator.
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" role="list" aria-label="Authorized modules">
              {moduleCards.map((m) => (
                <div
                  key={m.id}
                  onClick={() => navigate(m.path)}
                  className="p-5 rounded-2xl border-2 border-slate-200 bg-white hover:border-blue-500 hover:shadow-md cursor-pointer transition-all flex flex-col justify-between min-h-[140px] group"
                  role="listitem"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      navigate(m.path);
                    }
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <div className="p-2.5 rounded-xl bg-blue-50 text-blue-700 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                        {m.icon}
                      </div>
                      {m.badge && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                          {m.badge}
                        </span>
                      )}
                    </div>
                    <h3 className="font-bold text-base text-slate-900 mt-3 group-hover:text-blue-600 transition-colors">
                      {m.label}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1 leading-snug">{m.description}</p>
                  </div>
                  <div className="mt-4 flex items-center justify-between text-xs font-semibold text-blue-600">
                    <span>Open Module Terminal</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (summaryError && hasProduction) {
    return (
      <div className="card text-center py-12 space-y-3" role="alert">
        <p className="text-[var(--color-status-danger-text)]">Could not load dashboard data</p>
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void refetchSummary();
            if (hasInventory) void refetchInventory();
          }}
        >
          <RefreshCw className="w-4 h-4 mr-1" />
          Retry
        </Button>
      </div>
    );
  }

  // Count active authorized modules for current company
  const activeModules = [
    hasProduction && 'Production & MES',
    hasInventory && 'Inventory & Stock',
    hasQuality && 'Quality Control',
    hasSales && 'Sales & CRM',
    hasEstimation && 'Estimation',
    hasFinance && 'Finance & VAT',
    hasProcurement && 'Procurement',
    hasPacking && 'Packing & Dispatch',
    hasGlassEngineering && 'Glass Engineering',
    hasReports && 'Reports & Analytics',
    hasMaintenance && 'Maintenance',
  ].filter(Boolean) as string[];

  return (
    <div className="space-y-6 pb-12">
      {/* Company Branding & Effective Feature Header */}
      <Card className="p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)] text-[11px] font-mono font-bold uppercase tracking-wider">
              Tenant Organization
            </span>
            {isDemo && (
              <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-[10px] font-semibold">
                Demo Environment
              </span>
            )}
            <span className="text-xs text-slate-400 font-mono">Config v{configVersion}</span>
          </div>
          <h1 className="text-display-sm font-bold text-slate-900 mt-1">Company Executive Dashboard</h1>
          <div className="flex flex-wrap items-center gap-1.5 mt-2">
            <span className="text-xs text-slate-500 font-medium">Authorized Capabilities:</span>
            {activeModules.map((m) => (
              <span
                key={m}
                className="px-2 py-0.5 rounded-md bg-[var(--color-bg-primary)] text-[var(--color-text-secondary)] text-[11px] font-semibold border border-[var(--color-border-subtle)]"
              >
                {m}
              </span>
            ))}
            {activeModules.length === 0 && (
              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 text-[11px]">
                No modules enabled — contact Platform Admin
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => {
              if (hasProduction) void refetchSummary();
              if (hasInventory) void refetchInventory();
            }}
          >
            Refresh
          </Button>
        </div>
      </Card>

      {/* Quick Launchpad for Authorized Modules */}
      <Card className="p-4">
        <div className="text-overline text-slate-500 mb-2.5">
          Authorized Module Launchpad
        </div>
        <div className="flex flex-wrap items-center gap-2" role="list" aria-label="Available modules">
          {moduleCards.map((module) => (
            <Button
              key={module.id}
              size="sm"
              variant={module.variant === 'primary' ? 'primary' : 'secondary'}
              leftIcon={module.icon}
              onClick={() => navigate(module.path)}
              className="whitespace-nowrap"
              role="listitem"
              aria-label={module.label}
            >
              {module.label}
              {module.badge && (
                <span className="ml-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-white/30">
                  {module.badge}
                </span>
              )}
            </Button>
          ))}
          {moduleCards.length === 0 && (
            <span className="text-sm text-slate-500">
              No modules enabled for this company. Contact your Platform Administrator.
            </span>
          )}
        </div>
      </Card>

      {/* Primary Production KPIs (Rendered only if PRODUCTION enabled) */}
      {hasProduction && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-overline text-slate-500">Manufacturing & Production Metrics</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" role="region" aria-label="Production KPIs">
            {stats.map((stat) => (
              <Card key={stat.label} className="p-4 flex items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-3.5 flex-1 min-w-0">
                  <div className={`p-3 rounded-xl ${STAT_ICON_STYLES[stat.variant]}`}>
                    <stat.icon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-display-sm font-bold text-slate-900">{stat.value}</p>
                    <p className="text-caption text-slate-500 font-medium">{stat.label}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  rightIcon={<ArrowRight className="w-3 h-3" />}
                  onClick={() => navigate(stat.destination)}
                  aria-label={`View ${stat.label}`}
                >
                  View
                </Button>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {secondaryStats.map((stat) => (
              <Card key={stat.label} className="p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className={`p-2 rounded-lg ${STAT_ICON_STYLES[stat.variant]}`}>
                    <stat.icon className="w-4 h-4" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xl font-bold text-slate-900">{stat.value}</p>
                    <p className="text-caption text-slate-500">{stat.label}</p>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Production Analytics Charts (Rendered only if PRODUCTION enabled) */}
      {hasProduction && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 shadow-sm">
            <h2 className="text-heading-md text-slate-900 mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--color-brand-primary)]" />
              Production Trend (Last 7 Days)
            </h2>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={productionTrendData}>
                <defs>
                  <linearGradient id="colorCreated" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.primary} stopOpacity={0.8} />
                    <stop offset="95%" stopColor={CHART_COLORS.primary} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorCompleted" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS.success} stopOpacity={0.8} />
                    <stop offset="95%" stopColor={CHART_COLORS.success} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                <XAxis dataKey="date" stroke="var(--color-text-secondary)" fontSize={12} />
                <YAxis stroke="var(--color-text-secondary)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-bg-surface)',
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="created"
                  name="Orders Created"
                  stroke={CHART_COLORS.primary}
                  fillOpacity={1}
                  fill="url(#colorCreated)"
                />
                <Area
                  type="monotone"
                  dataKey="completed"
                  name="Orders Completed"
                  stroke={CHART_COLORS.success}
                  fillOpacity={1}
                  fill="url(#colorCompleted)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </Card>

          <Card className="p-5 shadow-sm">
            <h2 className="text-heading-md text-slate-900 mb-4 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-[var(--color-brand-primary)]" />
              Order Status Distribution
            </h2>
            <ResponsiveContainer width="100%" height={300}>
              <RechartsPieChart>
                <Pie
                  data={statusDistributionData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent = 0 }) => `${name} ${percent.toFixed(0)}%`}
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={2}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {statusDistributionData.map((_entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={Object.values(CHART_COLORS)[index % Object.values(CHART_COLORS).length]}
                    />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-bg-surface)',
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '8px',
                  }}
                />
              </RechartsPieChart>
            </ResponsiveContainer>
          </Card>
        </div>
      )}

      {/* Inventory & Stock Levels (Rendered only if INVENTORY enabled) */}
      {hasInventory && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="p-5 shadow-sm">
            <h2 className="text-heading-md text-slate-900 mb-4 flex items-center gap-2">
              <Layers className="w-4 h-4 text-[var(--color-brand-primary)]" />
              Top Raw Materials by Stock Level
            </h2>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={inventoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                <XAxis dataKey="name" stroke="var(--color-text-secondary)" fontSize={11} angle={-45} textAnchor="end" height={60} />
                <YAxis stroke="var(--color-text-secondary)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-bg-surface)',
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '8px',
                  }}
                />
                <Legend />
                <Bar dataKey="onHand" name="On Hand" fill={CHART_COLORS.primary} />
                <Bar dataKey="available" name="Available" fill={CHART_COLORS.success} />
                <Bar dataKey="reserved" name="Reserved" fill={CHART_COLORS.warning} />
              </BarChart>
            </ResponsiveContainer>
          </Card>

          <Card className="p-5 shadow-sm">
            <h2 className="text-heading-md text-slate-900 mb-4 flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--color-brand-primary)]" />
              Top Customers by Order Volume
            </h2>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={customerData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-subtle)" />
                <XAxis type="number" stroke="var(--color-text-secondary)" fontSize={12} />
                <YAxis dataKey="name" type="category" width={120} stroke="var(--color-text-secondary)" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--color-bg-surface)',
                    border: '1px solid var(--color-border-subtle)',
                    borderRadius: '8px',
                  }}
                />
                <Bar dataKey="orders" name="Orders" fill={CHART_COLORS.purple} radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </Card>
        </div>
      )}

      {/* Module Overview Cards - Visual summary of all enabled modules */}
      {moduleCards.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-overline text-slate-500">Module Status Overview</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {moduleCards.filter(m => m.variant === 'primary').map((module) => {
              const style = MODULE_CARD_STYLES[module.id as keyof typeof MODULE_CARD_STYLES] || MODULE_CARD_STYLES.production;
              const Icon = style.icon;
              return (
                <Card key={module.id} className={`p-4 shadow-sm border-l-4 ${style.border} bg-white hover:shadow-md transition-shadow cursor-pointer`} onClick={() => navigate(module.path)}>
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className={`p-2 rounded-lg ${style.bg} ${style.text} flex-shrink-0`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="font-semibold text-slate-900 truncate">{module.label}</h3>
                        <p className="text-xs text-slate-500 truncate">{module.description}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <ExternalLink className="w-4 h-4 text-slate-300" />
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Production Orders Table (Only if PRODUCTION enabled) */}
      {hasProduction && (
        <Card className="p-5 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-heading-md text-slate-900">Recent Production Orders</h2>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => navigate('/orders')}
              rightIcon={<ArrowRight className="w-3.5 h-3.5" />}
            >
              All Orders
            </Button>
          </div>
          <DataTable
            columns={columns}
            data={summary?.orders || []}
            keyExtractor={(row) => row.id}
            emptyMessage="No production orders found"
            emptyAction={{ label: 'Create First Order', onClick: () => navigate('/orders') }}
            sortable
            defaultSortKey="delivery_date"
            defaultSortDirection="asc"
            density="compact"
            ariaLabel="Recent production orders"
            pagination={{ pageSize: 8 }}
          />
        </Card>
      )}

      {/* Non-manufacturing modular summaries if Production is not enabled */}
      {!hasProduction && moduleCards.length > 0 && (
        <Card className="p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[var(--color-brand-primary-light)] text-[var(--color-brand-primary-text)] flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="text-heading-lg font-bold text-slate-900">Customized Company Workspace</h2>
          <p className="text-body-md text-slate-500 max-w-md mx-auto">
            This company environment is configured with {moduleCards.length} authorized module{moduleCards.length !== 1 ? 's' : ''}.
            Select a module from the launchpad above or the sidebar navigation to get started.
          </p>
        </Card>
      )}

      {!hasProduction && moduleCards.length === 0 && (
        <Card className="p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Inbox className="w-6 h-6" />
          </div>
          <h2 className="text-heading-lg font-bold text-slate-900">No Modules Configured</h2>
          <p className="text-body-md text-slate-500 max-w-md mx-auto">
            This company has no features enabled. Please contact your Platform Administrator to configure
            the appropriate modules for your manufacturing operations.
          </p>
        </Card>
      )}
    </div>
  );
}