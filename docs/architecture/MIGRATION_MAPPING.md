# Existing-to-Target Migration Mapping

## 1. Workspace & Packages

| Existing Location | Target Location | Notes |
|---|---|---|
| `frontend/` | `apps/web/` | Reorganized into `app/`, `platform/`, `modules/`, `shared/` |
| `apps/mobile/src/features/auth` | `apps/mobile/src/platform/authentication` | Auth screens |
| `apps/mobile/src/navigation` | `apps/mobile/src/platform/authorization` | Role access |
| `apps/mobile/src/offline`, `sync` | `apps/mobile/src/offline-sync/{queue,engine,conflict-resolution}` | Offline sync modules |
| `apps/mobile/src/services/auth` | `apps/mobile/src/security` | Secure token storage |
| `apps/mobile/src/services/notifications` | `apps/mobile/src/notifications` | Expo push notifications |
| `apps/mobile/src/services/api` | `apps/mobile/src/api` | Mobile API client |
| `packages/shared-types` | `packages/api-client` | Consolidated OpenAPI types + Axios client |
| `packages/shared-validation` | `packages/validation` | Renamed to `@yasrah/validation` |
| `documentation/api/openapi.json` | `contracts/openapi/openapi.json` | Authoritative OpenAPI contract |

## 2. Backend Java Modules (`com.project.*` → `com.project.modules.*`)

| Legacy Package | Target Module |
|---|---|
| `com.project.config.{AppProperties,JacksonConfig,OpenApiConfig,DatabaseUrlEnvironmentPostProcessor}`, `com.project.exception.*` | `platformsettings` |
| `com.project.entity.{UserEntity,UserRole,MobileDeviceEntity}`, `com.project.repository.{UserRepository,MobileDeviceRepository}` | `identity` |
| `com.project.config.SecurityConfig`, `com.project.security.{Jwt*,RateLimitService,UserPrincipal}`, `com.project.service.AuthService`, `com.project.controller.AuthController` | `security` |
| `com.project.security.RoleGuard` | `authorization` |
| `com.project.entity.SecurityAuditLogEntity`, `com.project.service.SecurityAuditService` | `auditmanagement` |
| `com.project.controller.HealthController` | `observability` |
| `com.project.entity.{WorkCenterEntity,StageEnum}`, `com.project.controller.WorkCenterController` | `organization` |
| `com.project.entity.CustomerEntity`, `com.project.controller.CustomerController` | `crm` |
| `com.project.entity.ProjectEntity`, `com.project.controller.ProjectController` | `projects` |
| `com.project.entity.{ProductEntity,GlassCuttingPattern*}`, `com.project.controller.ProductController` | `glassengineering` |
| `com.project.entity.{ProductionOrderEntity,OrderStatus}`, `com.project.service.OrderService`, `com.project.controller.OrderController` | `sales` |
| `com.project.entity.{RawMaterial*,PackingBatchEntity}`, `com.project.service.{RawMaterialService,PackingService}` | `inventory` |
| `com.project.entity.{JobCard*,RoutingStep*,OperationRun*,Scan*,ShiftHandover*,WorkCenterDowntime*}`, `com.project.service.{JobCardService,ScanService,WorkflowService,OperationsManagementService}` | `production` |
| `com.project.entity.{QcInspectionEntity,ReworkItemEntity}`, `com.project.service.{QcService,CertificateService}` | `qualitymanagement` |
| `com.project.controller.{DashboardController,ReportController,RecordController,NotificationController,SyncController,IntegrationController}`, `com.project.sync.*`, `com.project.integration.*` | `reporting` |
