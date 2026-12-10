import { createBrowserRouter, RouterProvider, Route, createRoutesFromElements, Outlet, Navigate, useLocation } from 'react-router-dom';
import { Loading } from '../../shared/components/Loading';
import { AppShell } from '../../shared/components/AppShell';
import { LoginPage } from '../../platform/authentication/LoginPage';
import { DashboardPage } from '../../modules/dashboard/pages/DashboardPage';
import { CrmPage } from '../../modules/crm/pages/CrmPage';
import { SalesManagementPage } from '../../modules/sales/pages/SalesManagementPage';
import { SiteSurveyPage } from '../../modules/sitesurvey/pages/SiteSurveyPage';
import { EstimationPage } from '../../modules/glass-engineering/pages/EstimationPage';
import { OrdersPage } from '../../modules/sales/pages/OrdersPage';
import { JobCardListPage } from '../../modules/production/pages/JobCardListPage';
import { JobCardPage } from '../../modules/production/pages/JobCardPage';
import { ProductionWorkflowPage } from '../../modules/production/components/production-workflow/ProductionWorkflowPage';
import { ProductionPlanningPage } from '../../modules/production/pages/ProductionPlanningPage';
import { MaterialIssuePage } from '../../modules/inventory/pages/MaterialIssuePage';
import { WipTrackingPage } from '../../modules/production/pages/WipTrackingPage';
import { ScanPage } from '../../modules/production/pages/ScanPage';
import { QCPage } from '../../modules/quality/pages/QCPage';
import { PackingPage } from '../../modules/inventory/pages/PackingPage';
import { AuditPage } from '../../modules/reporting/pages/AuditPage';
import { procurementRoutes } from '../../modules/procurement';
import { InventoryPage } from '../../modules/inventory/pages/InventoryPage';
import { DispatchPage } from '../../modules/inventory/pages/DispatchPage';
import { ScrapBreakagePage } from '../../modules/inventory/pages/ScrapBreakagePage';
import { StockAdjustmentsPage } from '../../modules/inventory/pages/StockAdjustmentsPage';
import { StockTransfersPage } from '../../modules/inventory/pages/StockTransfersPage';
import { StockValuationPage } from '../../modules/inventory/pages/StockValuationPage';
import { WarehouseRacksPage } from '../../modules/inventory/pages/WarehouseRacksPage';
import { GlassRemnantsPage } from '../../modules/inventory/pages/GlassRemnantsPage';
import { MaintenancePage } from '../../modules/production/pages/MaintenancePage';
import { MasterDataPage } from '../../modules/organization/pages/MasterDataPage';
import { ReportsPage } from '../../modules/reporting/pages/ReportsPage';
import { SettingsPage } from '../../modules/organization/pages/SettingsPage';
import { NotificationsPage } from '../../modules/reporting/pages/NotificationsPage';
import { CuttingOptimizationPage } from '../../modules/glass-engineering/pages/CuttingOptimizationPage';
import { ShiftHandoverPage } from '../../modules/production/pages/ShiftHandoverPage';
import { WorkCenterDowntimePage } from '../../modules/production/pages/WorkCenterDowntimePage';
import { PlatformAdminPage } from '../../modules/platform-admin/pages/PlatformAdminPage';
import { ProjectsPage } from '../../modules/projects/pages/ProjectsPage';
import { FinancePage } from '../../modules/finance/pages/FinancePage';
import ProductCatalogue from '../../modules/glass3dstudio/pages/ProductCatalogue';
import DesignStudio from '../../modules/glass3dstudio/pages/DesignStudio';
import StructuralVisualizer from '../../modules/glass3dstudio/pages/StructuralVisualizer';
import GlassConfigurator from '../../modules/glass3dstudio/pages/GlassConfigurator';
import ModelLibrary from '../../modules/glass3dstudio/pages/ModelLibrary';
import RealTimeDashboard from '../../modules/glass3dstudio/pages/RealTimeDashboard';
import RealTimeStructuralDemo from '../../modules/glass3dstudio/pages/RealTimeStructuralDemo';
import { useEffect, type ReactNode } from 'react';
import { useAuth } from '../../platform/authentication/auth-context';
import { useFeatures } from '../../platform/features/FeatureContext';
import { canAccessPath } from '../../platform/authorization/path-permissions';
import { isPlatformRoleName } from '../../platform/authorization/permissions';

function AuthGuard() {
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

function FeatureRouteGuard({ featureKey, children }: { featureKey: string; children: ReactNode }) {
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

function PlatformAdminGuard({ children }: { children: ReactNode }) {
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

function PermissionRouteGuard({ path, featureKey, children }: { path: string; featureKey?: string; children: ReactNode }) {
  const { user } = useAuth();
  const { isFeatureEnabled } = useFeatures();
  const location = useLocation();

  if (featureKey && !isFeatureEnabled(featureKey)) {
    return <FeatureRouteGuard featureKey={featureKey}>{children}</FeatureRouteGuard>;
  }

  const effectivePath = location.search ? `${location.pathname}${location.search}` : (path || location.pathname);
  if (!canAccessPath(effectivePath, user?.role, user?.username)) {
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

function RootIndexRedirect() {
  const { user } = useAuth();
  if (isPlatformRoleName(user?.role)) {
    return <Navigate to="/platform-admin" replace />;
  }
  return <PermissionRouteGuard path="/dashboard"><DashboardPage /></PermissionRouteGuard>;
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AuthGuard />}>
        <Route path="/" element={<AppShell />}>
          <Route index element={<RootIndexRedirect />} />
          <Route path="dashboard" element={<PermissionRouteGuard path="/dashboard"><DashboardPage /></PermissionRouteGuard>} />

          {/* Sales & Customers */}
          <Route path="crm" element={<PermissionRouteGuard path="/crm" featureKey="CRM"><CrmPage /></PermissionRouteGuard>} />
          <Route path="customers" element={<PermissionRouteGuard path="/customers" featureKey="CRM"><CrmPage /></PermissionRouteGuard>} />
          <Route path="sales" element={<PermissionRouteGuard path="/sales" featureKey="SALES"><SalesManagementPage /></PermissionRouteGuard>} />
          <Route path="quotations" element={<PermissionRouteGuard path="/quotations" featureKey="SALES"><SalesManagementPage /></PermissionRouteGuard>} />
          <Route path="sales-orders" element={<PermissionRouteGuard path="/sales-orders" featureKey="SALES"><SalesManagementPage /></PermissionRouteGuard>} />
          <Route path="site-surveys" element={<PermissionRouteGuard path="/site-surveys" featureKey="SITE_SURVEY"><SiteSurveyPage /></PermissionRouteGuard>} />
          <Route path="estimations" element={<PermissionRouteGuard path="/estimations" featureKey="ESTIMATION"><EstimationPage /></PermissionRouteGuard>} />

          {/* Manufacturing Lifecycle */}
          <Route path="orders" element={<PermissionRouteGuard path="/orders" featureKey="PRODUCTION"><OrdersPage /></PermissionRouteGuard>} />
          <Route path="job-cards" element={<PermissionRouteGuard path="/job-cards" featureKey="PRODUCTION"><JobCardListPage /></PermissionRouteGuard>} />
          <Route path="job-cards/:id" element={<PermissionRouteGuard path="/job-cards" featureKey="PRODUCTION"><JobCardPage /></PermissionRouteGuard>} />
          <Route path="scan" element={<PermissionRouteGuard path="/scan" featureKey="PRODUCTION"><ScanPage /></PermissionRouteGuard>} />
          <Route path="work-centers" element={<PermissionRouteGuard path="/work-centers" featureKey="PRODUCTION"><ScanPage /></PermissionRouteGuard>} />
          <Route path="work-centers/downtime" element={<PermissionRouteGuard path="/work-centers/downtime" featureKey="PRODUCTION"><WorkCenterDowntimePage /></PermissionRouteGuard>} />
          <Route path="shift-handovers" element={<PermissionRouteGuard path="/shift-handovers" featureKey="PRODUCTION"><ShiftHandoverPage /></PermissionRouteGuard>} />
          <Route path="cutting-optimization" element={<PermissionRouteGuard path="/cutting-optimization" featureKey="PRODUCTION"><CuttingOptimizationPage /></PermissionRouteGuard>} />
          <Route path="planning" element={<PermissionRouteGuard path="/planning" featureKey="PRODUCTION"><ProductionPlanningPage /></PermissionRouteGuard>} />
          <Route path="machines" element={<PermissionRouteGuard path="/machines" featureKey="PRODUCTION"><ProductionPlanningPage /></PermissionRouteGuard>} />
          <Route path="workflow" element={<PermissionRouteGuard path="/workflow" featureKey="PRODUCTION"><ProductionWorkflowPage /></PermissionRouteGuard>} />
          <Route path="bom" element={<PermissionRouteGuard path="/bom" featureKey="INVENTORY"><InventoryPage defaultTab="glass-stock" /></PermissionRouteGuard>} />
          <Route path="routings" element={<PermissionRouteGuard path="/routings" featureKey="INVENTORY"><WipTrackingPage /></PermissionRouteGuard>} />
          <Route path="materials" element={<PermissionRouteGuard path="/materials" featureKey="INVENTORY"><MaterialIssuePage /></PermissionRouteGuard>} />
          <Route path="wip" element={<PermissionRouteGuard path="/wip" featureKey="PRODUCTION"><WipTrackingPage /></PermissionRouteGuard>} />
          <Route path="production-reports" element={<PermissionRouteGuard path="/production-reports" featureKey="REPORTS"><DashboardPage /></PermissionRouteGuard>} />

          {/* Supporting ERP Modules */}
          <Route path="inventory" element={<PermissionRouteGuard path="/inventory" featureKey="INVENTORY"><InventoryPage /></PermissionRouteGuard>} />
          <Route path="inventory/transfers" element={<PermissionRouteGuard path="/inventory/transfers" featureKey="INVENTORY"><StockTransfersPage /></PermissionRouteGuard>} />
          <Route path="inventory/adjustments" element={<PermissionRouteGuard path="/inventory/adjustments" featureKey="INVENTORY"><StockAdjustmentsPage /></PermissionRouteGuard>} />
          <Route path="inventory/scrap" element={<PermissionRouteGuard path="/inventory/scrap" featureKey="INVENTORY"><ScrapBreakagePage /></PermissionRouteGuard>} />
          <Route path="inventory/valuation" element={<PermissionRouteGuard path="/inventory/valuation" featureKey="INVENTORY"><StockValuationPage /></PermissionRouteGuard>} />
          <Route path="inventory/racks" element={<PermissionRouteGuard path="/inventory/racks" featureKey="INVENTORY"><WarehouseRacksPage /></PermissionRouteGuard>} />
          <Route path="inventory/remnants" element={<PermissionRouteGuard path="/inventory/remnants" featureKey="INVENTORY"><GlassRemnantsPage /></PermissionRouteGuard>} />
          <Route path="dispatch" element={<PermissionRouteGuard path="/dispatch" featureKey="INVENTORY"><DispatchPage /></PermissionRouteGuard>} />
          <Route path="qc" element={<PermissionRouteGuard path="/qc" featureKey="QUALITY"><QCPage /></PermissionRouteGuard>} />
          <Route path="quality-control" element={<PermissionRouteGuard path="/quality-control" featureKey="QUALITY"><QCPage /></PermissionRouteGuard>} />
          {procurementRoutes}
          <Route path="maintenance" element={<PermissionRouteGuard path="/maintenance" featureKey="PRODUCTION"><MaintenancePage /></PermissionRouteGuard>} />
          <Route path="reports" element={<PermissionRouteGuard path="/reports" featureKey="REPORTS"><ReportsPage /></PermissionRouteGuard>} />
          <Route path="master-data" element={<PermissionRouteGuard path="/master-data" featureKey="ORGANIZATION"><MasterDataPage /></PermissionRouteGuard>} />
          <Route path="settings" element={<PermissionRouteGuard path="/settings" featureKey="ORGANIZATION"><SettingsPage /></PermissionRouteGuard>} />
          <Route path="notifications" element={<PermissionRouteGuard path="/notifications"><NotificationsPage /></PermissionRouteGuard>} />

          <Route path="packing" element={<PermissionRouteGuard path="/packing" featureKey="PACKING.RACK_MANAGEMENT"><PackingPage /></PermissionRouteGuard>} />
          <Route path="projects" element={<PermissionRouteGuard path="/projects" featureKey="PROJECTS"><ProjectsPage /></PermissionRouteGuard>} />
          <Route path="finance" element={<PermissionRouteGuard path="/finance" featureKey="FINANCE"><FinancePage /></PermissionRouteGuard>} />
          <Route path="audit" element={<PermissionRouteGuard path="/audit" featureKey="REPORTS"><AuditPage /></PermissionRouteGuard>} />
          <Route path="platform-admin" element={<PlatformAdminGuard><PlatformAdminPage /></PlatformAdminGuard>} />

          {/* Glass 3D Studio */}
          <Route path="glass3d/catalogue" element={<PermissionRouteGuard path="/glass3d/catalogue" featureKey="GLASS_3D_STUDIO"><ProductCatalogue /></PermissionRouteGuard>} />
          <Route path="glass3d/design-studio" element={<PermissionRouteGuard path="/glass3d/design-studio" featureKey="GLASS_3D_STUDIO"><DesignStudio /></PermissionRouteGuard>} />
          <Route path="glass3d/structural" element={<PermissionRouteGuard path="/glass3d/structural" featureKey="GLASS_3D_STUDIO"><StructuralVisualizer /></PermissionRouteGuard>} />
          <Route path="glass3d/configurator" element={<PermissionRouteGuard path="/glass3d/configurator" featureKey="GLASS_3D_STUDIO"><GlassConfigurator /></PermissionRouteGuard>} />
          <Route path="glass3d/library" element={<PermissionRouteGuard path="/glass3d/library" featureKey="GLASS_3D_STUDIO"><ModelLibrary /></PermissionRouteGuard>} />
          <Route path="glass3d/realtime" element={<PermissionRouteGuard path="/glass3d/realtime" featureKey="GLASS_3D_STUDIO"><RealTimeDashboard /></PermissionRouteGuard>} />
          <Route path="glass3d/structural-realtime" element={<PermissionRouteGuard path="/glass3d/structural-realtime" featureKey="GLASS_3D_STUDIO"><RealTimeStructuralDemo /></PermissionRouteGuard>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </>
  )
);

export function Routes() {
  return <RouterProvider router={router} />;
}
