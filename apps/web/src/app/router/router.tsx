import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, RouterProvider, Route, createRoutesFromElements, Navigate } from 'react-router-dom';
import { AppShell } from '../../shared/components/AppShell';
import { Loading } from '../../shared/components/Loading';
import { LoginPage } from '../../platform/authentication/LoginPage';
import { procurementRoutes } from '../../modules/procurement/routes/procurementRoutes';
import { useAuth } from '../../platform/authentication/auth-context';
import { AuthGuard, PlatformAdminGuard, PermissionRouteGuard } from './guards';
import { isPlatformRoleName } from '../../platform/authorization/permissions';

// Lazy-load business modules so a failure in any business module bundle cannot prevent
// /login or unaffected modules from loading.
const DashboardPage = lazy(() => import('../../modules/dashboard/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const AiIntelligencePage = lazy(() => import('../../modules/ai/pages/AiIntelligencePage').then((m) => ({ default: m.AiIntelligencePage })));
const CommercialReadinessPage = lazy(() => import('../../modules/dashboard/pages/CommercialReadinessPage').then((m) => ({ default: m.CommercialReadinessPage })));
const DocumentTemplatesPage = lazy(() => import('../../modules/templates/pages/DocumentTemplatesPage').then((m) => ({ default: m.DocumentTemplatesPage })));
const CrmPage = lazy(() => import('../../modules/crm/pages/CrmPage').then((m) => ({ default: m.CrmPage })));
const SalesManagementPage = lazy(() => import('../../modules/sales/pages/SalesManagementPage').then((m) => ({ default: m.SalesManagementPage })));
const SiteSurveyPage = lazy(() => import('../../modules/sitesurvey/pages/SiteSurveyPage').then((m) => ({ default: m.SiteSurveyPage })));
const EstimationPage = lazy(() => import('../../modules/glass-engineering/pages/EstimationPage').then((m) => ({ default: m.EstimationPage })));
const OrdersPage = lazy(() => import('../../modules/sales/pages/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const JobCardListPage = lazy(() => import('../../modules/production/pages/JobCardListPage').then((m) => ({ default: m.JobCardListPage })));
const JobCardPage = lazy(() => import('../../modules/production/pages/JobCardPage').then((m) => ({ default: m.JobCardPage })));
const ProductionPlanningPage = lazy(() => import('../../modules/production/pages/ProductionPlanningPage').then((m) => ({ default: m.ProductionPlanningPage })));
const MaterialIssuePage = lazy(() => import('../../modules/inventory/pages/MaterialIssuePage').then((m) => ({ default: m.MaterialIssuePage })));
const WipTrackingPage = lazy(() => import('../../modules/production/pages/WipTrackingPage').then((m) => ({ default: m.WipTrackingPage })));
const ScanPage = lazy(() => import('../../modules/production/pages/ScanPage').then((m) => ({ default: m.ScanPage })));
const QCPage = lazy(() => import('../../modules/quality/pages/QCPage').then((m) => ({ default: m.QCPage })));
const PackingPage = lazy(() => import('../../modules/inventory/pages/PackingPage').then((m) => ({ default: m.PackingPage })));
const AuditPage = lazy(() => import('../../modules/reporting/pages/AuditPage').then((m) => ({ default: m.AuditPage })));
const InventoryPage = lazy(() => import('../../modules/inventory/pages/InventoryPage').then((m) => ({ default: m.InventoryPage })));
const DispatchPage = lazy(() => import('../../modules/inventory/pages/DispatchPage').then((m) => ({ default: m.DispatchPage })));
const ScrapBreakagePage = lazy(() => import('../../modules/inventory/pages/ScrapBreakagePage').then((m) => ({ default: m.ScrapBreakagePage })));
const StockAdjustmentsPage = lazy(() => import('../../modules/inventory/pages/StockAdjustmentsPage').then((m) => ({ default: m.StockAdjustmentsPage })));
const StockTransfersPage = lazy(() => import('../../modules/inventory/pages/StockTransfersPage').then((m) => ({ default: m.StockTransfersPage })));
const StockValuationPage = lazy(() => import('../../modules/inventory/pages/StockValuationPage').then((m) => ({ default: m.StockValuationPage })));
const WarehouseRacksPage = lazy(() => import('../../modules/inventory/pages/WarehouseRacksPage').then((m) => ({ default: m.WarehouseRacksPage })));
const GlassRemnantsPage = lazy(() => import('../../modules/inventory/pages/GlassRemnantsPage').then((m) => ({ default: m.GlassRemnantsPage })));
const MaintenancePage = lazy(() => import('../../modules/production/pages/MaintenancePage').then((m) => ({ default: m.MaintenancePage })));
const MasterDataPage = lazy(() => import('../../modules/organization/pages/MasterDataPage').then((m) => ({ default: m.MasterDataPage })));
const ReportsPage = lazy(() => import('../../modules/reporting/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('../../modules/organization/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })));
const NotificationsPage = lazy(() => import('../../modules/reporting/pages/NotificationsPage').then((m) => ({ default: m.NotificationsPage })));
const CuttingOptimizationPage = lazy(() => import('../../modules/glass-engineering/pages/CuttingOptimizationPage').then((m) => ({ default: m.CuttingOptimizationPage })));
const ConfigurationPage = lazy(() => import('../../modules/glass-engineering/pages/ConfigurationPage').then((m) => ({ default: m.ConfigurationPage })));
const CuttingOptimizationStockPage = lazy(() => import('../../modules/glass-engineering/pages/CuttingOptimizationStockPage').then((m) => ({ default: m.CuttingOptimizationStockPage })));
const ShiftHandoverPage = lazy(() => import('../../modules/production/pages/ShiftHandoverPage').then((m) => ({ default: m.ShiftHandoverPage })));
const WorkCenterDowntimePage = lazy(() => import('../../modules/production/pages/WorkCenterDowntimePage').then((m) => ({ default: m.WorkCenterDowntimePage })));
const PlatformAdminPage = lazy(() => import('../../modules/platform-admin/pages/PlatformAdminPage').then((m) => ({ default: m.PlatformAdminPage })));
const ProjectsPage = lazy(() => import('../../modules/projects/pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })));
const FinancePage = lazy(() => import('../../modules/finance/pages/FinancePage').then((m) => ({ default: m.FinancePage })));
const BillingPortalPage = lazy(() => import('../../modules/billing/pages/BillingPortalPage').then((m) => ({ default: m.BillingPortalPage })));
const ProductionWorkflowPage = lazy(() => import('../../modules/production/components/production-workflow/ProductionWorkflowPage').then((m) => ({ default: m.ProductionWorkflowPage })));

const ProductCatalogue = lazy(() => import('../../modules/glass3dstudio/pages/ProductCatalogue'));
const DesignStudio = lazy(() => import('../../modules/glass3dstudio/pages/DesignStudio'));
const StructuralVisualizer = lazy(() => import('../../modules/glass3dstudio/pages/StructuralVisualizer'));
const GlassConfigurator = lazy(() => import('../../modules/glass3dstudio/pages/GlassConfigurator'));
const ModelLibrary = lazy(() => import('../../modules/glass3dstudio/pages/ModelLibrary'));
const RealTimeDashboard = lazy(() => import('../../modules/glass3dstudio/pages/RealTimeDashboard'));
const RealTimeStructuralDemo = lazy(() => import('../../modules/glass3dstudio/pages/RealTimeStructuralDemo'));

function LazyRoute({ children }: { children: ReactNode }) {
  return <Suspense fallback={<Loading />}>{children}</Suspense>;
}

function RootIndexRedirect() {
  const { user } = useAuth();
  if (isPlatformRoleName(user?.role)) {
    return <Navigate to="/platform-admin" replace />;
  }
  return (
    <PermissionRouteGuard path="/dashboard">
      <LazyRoute><DashboardPage /></LazyRoute>
    </PermissionRouteGuard>
  );
}

const router = createBrowserRouter(
  createRoutesFromElements(
    <>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AuthGuard />}>
        <Route path="/" element={<AppShell />}>
          <Route index element={<RootIndexRedirect />} />
          <Route path="dashboard" element={<PermissionRouteGuard path="/dashboard"><LazyRoute><DashboardPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="ai-intelligence" element={<PermissionRouteGuard path="/ai-intelligence"><LazyRoute><AiIntelligencePage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="commercial-readiness" element={<PermissionRouteGuard path="/commercial-readiness"><LazyRoute><CommercialReadinessPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="templates" element={<PermissionRouteGuard path="/templates"><LazyRoute><DocumentTemplatesPage /></LazyRoute></PermissionRouteGuard>} />

          {/* Sales & Customers */}
          <Route path="crm" element={<PermissionRouteGuard path="/crm" featureKey="CRM"><LazyRoute><CrmPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="customers" element={<PermissionRouteGuard path="/customers" featureKey="CRM"><LazyRoute><CrmPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="sales" element={<PermissionRouteGuard path="/sales" featureKey="SALES"><LazyRoute><SalesManagementPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="quotations" element={<PermissionRouteGuard path="/quotations" featureKey="SALES"><LazyRoute><SalesManagementPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="sales-orders" element={<PermissionRouteGuard path="/sales-orders" featureKey="SALES"><LazyRoute><SalesManagementPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="site-surveys" element={<PermissionRouteGuard path="/site-surveys" featureKey="SITE_SURVEY"><LazyRoute><SiteSurveyPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="estimations" element={<PermissionRouteGuard path="/estimations" featureKey="ESTIMATION"><LazyRoute><EstimationPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="glass-configurations" element={<PermissionRouteGuard path="/glass-configurations" featureKey="ESTIMATION"><LazyRoute><ConfigurationPage /></LazyRoute></PermissionRouteGuard>} />

          {/* Manufacturing Lifecycle */}
          <Route path="orders" element={<PermissionRouteGuard path="/orders" featureKey="PRODUCTION"><LazyRoute><OrdersPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="job-cards" element={<PermissionRouteGuard path="/job-cards" featureKey="PRODUCTION"><LazyRoute><JobCardListPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="job-cards/:id" element={<PermissionRouteGuard path="/job-cards" featureKey="PRODUCTION"><LazyRoute><JobCardPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="scan" element={<PermissionRouteGuard path="/scan" featureKey="PRODUCTION"><LazyRoute><ScanPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="work-centers" element={<PermissionRouteGuard path="/work-centers" featureKey="PRODUCTION"><LazyRoute><ScanPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="work-centers/downtime" element={<PermissionRouteGuard path="/work-centers/downtime" featureKey="PRODUCTION"><LazyRoute><WorkCenterDowntimePage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="shift-handovers" element={<PermissionRouteGuard path="/shift-handovers" featureKey="PRODUCTION"><LazyRoute><ShiftHandoverPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="cutting-optimization" element={<PermissionRouteGuard path="/cutting-optimization" featureKey="PRODUCTION"><LazyRoute><CuttingOptimizationPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="cutting-optimization/stock" element={<PermissionRouteGuard path="/cutting-optimization/stock" featureKey="PRODUCTION"><LazyRoute><CuttingOptimizationStockPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="planning" element={<PermissionRouteGuard path="/planning" featureKey="PRODUCTION"><LazyRoute><ProductionPlanningPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="machines" element={<PermissionRouteGuard path="/machines" featureKey="PRODUCTION"><LazyRoute><ProductionPlanningPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="workflow" element={<PermissionRouteGuard path="/workflow" featureKey="PRODUCTION"><LazyRoute><ProductionWorkflowPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="bom" element={<PermissionRouteGuard path="/bom" featureKey="INVENTORY"><LazyRoute><InventoryPage defaultTab="glass-stock" /></LazyRoute></PermissionRouteGuard>} />
          <Route path="routings" element={<PermissionRouteGuard path="/routings" featureKey="INVENTORY"><LazyRoute><WipTrackingPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="materials" element={<PermissionRouteGuard path="/materials" featureKey="INVENTORY"><LazyRoute><MaterialIssuePage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="wip" element={<PermissionRouteGuard path="/wip" featureKey="PRODUCTION"><LazyRoute><WipTrackingPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="production-reports" element={<PermissionRouteGuard path="/production-reports" featureKey="REPORTS"><LazyRoute><DashboardPage /></LazyRoute></PermissionRouteGuard>} />

          {/* Supporting ERP Modules */}
          <Route path="inventory" element={<PermissionRouteGuard path="/inventory" featureKey="INVENTORY"><LazyRoute><InventoryPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="inventory/transfers" element={<PermissionRouteGuard path="/inventory/transfers" featureKey="INVENTORY"><LazyRoute><StockTransfersPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="inventory/adjustments" element={<PermissionRouteGuard path="/inventory/adjustments" featureKey="INVENTORY"><LazyRoute><StockAdjustmentsPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="inventory/scrap" element={<PermissionRouteGuard path="/inventory/scrap" featureKey="INVENTORY"><LazyRoute><ScrapBreakagePage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="inventory/valuation" element={<PermissionRouteGuard path="/inventory/valuation" featureKey="INVENTORY"><LazyRoute><StockValuationPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="inventory/racks" element={<PermissionRouteGuard path="/inventory/racks" featureKey="INVENTORY"><LazyRoute><WarehouseRacksPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="inventory/remnants" element={<PermissionRouteGuard path="/inventory/remnants" featureKey="INVENTORY"><LazyRoute><GlassRemnantsPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="dispatch" element={<PermissionRouteGuard path="/dispatch" featureKey="INVENTORY"><LazyRoute><DispatchPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="qc" element={<PermissionRouteGuard path="/qc" featureKey="QUALITY"><LazyRoute><QCPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="quality-control" element={<PermissionRouteGuard path="/quality-control" featureKey="QUALITY"><LazyRoute><QCPage /></LazyRoute></PermissionRouteGuard>} />
          {procurementRoutes}
          <Route path="maintenance" element={<PermissionRouteGuard path="/maintenance" featureKey="PRODUCTION"><LazyRoute><MaintenancePage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="reports" element={<PermissionRouteGuard path="/reports" featureKey="REPORTS"><LazyRoute><ReportsPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="master-data" element={<PermissionRouteGuard path="/master-data" featureKey="ORGANIZATION"><LazyRoute><MasterDataPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="settings" element={<PermissionRouteGuard path="/settings" featureKey="ORGANIZATION"><LazyRoute><SettingsPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="notifications" element={<PermissionRouteGuard path="/notifications"><LazyRoute><NotificationsPage /></LazyRoute></PermissionRouteGuard>} />

          <Route path="packing" element={<PermissionRouteGuard path="/packing" featureKey="PACKING.RACK_MANAGEMENT"><LazyRoute><PackingPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="projects" element={<PermissionRouteGuard path="/projects" featureKey="PROJECTS"><LazyRoute><ProjectsPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="finance" element={<PermissionRouteGuard path="/finance" featureKey="FINANCE"><LazyRoute><FinancePage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="billing" element={<PermissionRouteGuard path="/billing"><LazyRoute><BillingPortalPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="audit" element={<PermissionRouteGuard path="/audit" featureKey="REPORTS"><LazyRoute><AuditPage /></LazyRoute></PermissionRouteGuard>} />
          <Route path="platform-admin" element={<PlatformAdminGuard><LazyRoute><PlatformAdminPage /></LazyRoute></PlatformAdminGuard>} />

          {/* Glass 3D Studio */}
          <Route path="glass3d/catalogue" element={<PermissionRouteGuard path="/glass3d/catalogue" featureKey="GLASS_3D_STUDIO"><LazyRoute><ProductCatalogue /></LazyRoute></PermissionRouteGuard>} />
          <Route path="glass3d/design-studio" element={<PermissionRouteGuard path="/glass3d/design-studio" featureKey="GLASS_3D_STUDIO"><LazyRoute><DesignStudio /></LazyRoute></PermissionRouteGuard>} />
          <Route path="glass3d/structural" element={<PermissionRouteGuard path="/glass3d/structural" featureKey="GLASS_3D_STUDIO"><LazyRoute><StructuralVisualizer /></LazyRoute></PermissionRouteGuard>} />
          <Route path="glass3d/configurator" element={<PermissionRouteGuard path="/glass3d/configurator" featureKey="GLASS_3D_STUDIO"><LazyRoute><GlassConfigurator /></LazyRoute></PermissionRouteGuard>} />
          <Route path="glass3d/library" element={<PermissionRouteGuard path="/glass3d/library" featureKey="GLASS_3D_STUDIO"><LazyRoute><ModelLibrary /></LazyRoute></PermissionRouteGuard>} />
          <Route path="glass3d/realtime" element={<PermissionRouteGuard path="/glass3d/realtime" featureKey="GLASS_3D_STUDIO"><LazyRoute><RealTimeDashboard /></LazyRoute></PermissionRouteGuard>} />
          <Route path="glass3d/structural-realtime" element={<PermissionRouteGuard path="/glass3d/structural-realtime" featureKey="GLASS_3D_STUDIO"><LazyRoute><RealTimeStructuralDemo /></LazyRoute></PermissionRouteGuard>} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </>
  )
);

export function Routes() {
  return <RouterProvider router={router} />;
}
