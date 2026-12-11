# YASRAH GLASS INTELLIGENCE — Capability Inventory

**Document Status:** Phase 0 Canonical Deliverable (Shard A)  
**Repository Baseline:** `d:\AZR\Products\POC\Yasrah\Yasrah_PP` (branch `fix/rbac-production-hardening`, Flyway `V1`–`V39`)  
**Target Evolution:** YASRAH GLASS ERP/MES → **YASRAH GLASS INTELLIGENCE**

---

## 1. Monorepo Topology Summary

| Layer | Technology Baseline | Verified Count | Key Evidence Paths |
|---|---|---|---|
| **Backend (`backend/java`)** | Java 17, Spring Boot `3.4.13`, Spring Modulith `1.3.4`, ArchUnit `1.3.0`, Springdoc OpenAPI `2.8.6`, JJWT `0.12.6`, PDFBox `3.0.5`, PostgreSQL + Flyway, Redis (optional via `app.redis.enabled`, default `false`) | **26** module directories (**25** after M0 `infrastructure` drift cleanup), **45** REST controllers, **120** `*Entity.java` files, **39** Flyway migrations (`V1`–`V39`) | `backend/java/src/main/java/com/project/modules/**`, `backend/java/src/main/resources/db/migration/V*.sql` |
| **Web Frontend (`apps/web`)** | React `18.3.1`, TypeScript `5.6.2`, Vite `5.4.8`, React Router `6.30.6`, TanStack Query `5.56.2`, React Hook Form `7.53.0` + Zod `3.23.8`, Tailwind CSS `3.4.13`, Three.js `0.169.0`, Recharts `3.11.1`, `html5-qrcode`, `qrcode`, Vitest `2.1.1`, `vitest-axe` | **15** feature modules, **49** page components (42 `*Page.tsx` + 7 `glass3dstudio/pages/*.tsx`) | `apps/web/src/modules/**`, `apps/web/src/app/router/router.tsx` |
| **Mobile (`apps/mobile`)** | Expo SDK 52, React Native `0.76`, Expo Router `4.0`, Expo SQLite `15.0`, Expo SecureStore, Zustand, Jest + RNTL | **23** Expo Router route files under `app/`, **2** domain UI modules (`inventory`, `site-operations`), **5** SQLite/offline-sync engines | `apps/mobile/app/**`, `apps/mobile/src/**` |
| **Shared Packages (`packages/*`)** | TypeScript / npm & pnpm workspaces | **6** workspace packages (`@yasrah/*`, all `2.0.0`) | `packages/{api-client,configuration,design-system,ui,utilities,validation}` |
| **Contracts & Verification** | OpenAPI 3, JSON Schema, Playwright, Maestro, k6 | `openapi.json`, `domain-events.schema.json`, `error-envelope.schema.json`, `audit-boundaries.mjs` | `contracts/**`, `e2e/**`, `tools/repository-audit/audit-boundaries.mjs` |

---

## 2. Backend Module Inventory (`com.project.modules.*`)

Baseline contains **26 directories** under `backend/java/src/main/java/com/project/modules/`. Of these, **23** carry a module-level `package-info.java` (`@ApplicationModule`), **2** active business modules (`estimation`, `sitesurvey`) are missing `package-info.java` (to be added in M0), and **1** drift directory (`infrastructure`) contains only an unreferenced `@NoRepositoryBean` interface `RawMaterialRepository.java` (duplicate of `inventory/infrastructure/repository/RawMaterialRepository.java`) that will be deleted in M0, yielding **25** canonical baseline modules.

### 2.1 Platform Core Modules (11)

| # | Module Directory | `package-info.java` / Modulith Type | Controllers (Base Path) | Entities (`*Entity.java`) | Primary Responsibilities |
|---|---|---|---|---|---|
| 1 | `identity` | `OPEN` | None (consumed by `security`, `companymanagement`, `platformadmin`) | `UserEntity` (`users`), `MobileDeviceEntity` (`mobile_devices`) | User identity, 36 `UserRole` enum values, mobile device registration |
| 2 | `security` | `OPEN` | `AuthController` (`/api/v1/auth`) | `RefreshTokenEntity` (`refresh_tokens`) | JWT access/refresh auth (`JwtService`), `JwtAuthenticationFilter`, `SecurityConfig`, `RateLimitService`, `TokenRevocationService` |
| 3 | `authorization` | `OPEN` | `AuthorizationController` (`/api/v1/authz`) | `BranchEntity` (`branches`), `DepartmentEntity` (`departments`), `RbacRoleEntity` (`rbac_roles`), `RbacRolePermissionEntity` (`rbac_role_permissions`), `RbacUserRoleEntity` (`rbac_user_roles`), `RbacUserPermissionOverrideEntity` (`rbac_user_permission_overrides`), `RbacRoleAssignmentHistoryEntity` (`rbac_role_assignment_history`), `UserBranchAssignmentEntity` (`user_branch_assignments`) | `RbacModule` (13), `PermissionAction` (15), `Permission` (47), `RecordScope` (6), `PermissionService`, `RbacPermissionEngine`, `AuthorizationEvaluator` (`@authz`), `RoleManagementService` |
| 4 | `tenancy` | `OPEN` | None | `TenantEntity` (`tenants`), `CrossCompanyAccessGrantEntity` (`cross_company_access_grants`) | `TenantContext`, `TenantFilter`, `TenantAwareDataSourceConfig`, `TenantAwareDataSourceProxy` (`SET ROLE rls_test_user` + `SET app.current_tenant_id`) |
| 5 | `companymanagement` | **Closed** (default) | `CompanyAdminController` (`/api/v1/company`), `CompanyController` (`/api/v1/company/settings`) | `CompanyRoleEntity` (`company_roles`), `CompanySettingsEntity` (`company_settings`) | Company user lifecycle, custom company roles, timezone/currency/tenant settings |
| 6 | `platformadmin` | `OPEN` | `PlatformAdminController` (`/api/v1/platform`) | None (queries `tenants`, `users`, `security_audit_logs`, `cross_company_access_grants`) | Multi-tenant onboarding, tenant lifecycle, platform audit log view, cross-company access grants |
| 7 | `featuremanagement` | `OPEN` | `FeatureController` (`/api/v1`) | `PlatformFeatureEntity` (`platform_features`), `TenantFeatureEntity` (`tenant_features`), `FeatureConfigHistoryEntity` (`feature_config_history`) | `FeatureRegistryCatalog`, `FeatureAccessService`, `FeatureRegistryInitializer`, `FeatureAndBoundaryInterceptor` |
| 8 | `subscriptionmanagement` | **Closed** (default) | `SubscriptionController` (`/api/v1/subscriptions`) | `TenantSubscriptionEntity` (`tenant_subscriptions`) | Tenant subscription tier, seats, module entitlements |
| 9 | `auditmanagement` | `OPEN` | None (exposed via `companymanagement`/`platformadmin`) | `SecurityAuditLogEntity` (`security_audit_logs`) | `SecurityAuditService` (`REQUIRES_NEW`, immutable append-only via V10 triggers) |
| 10 | `platformsettings` | `OPEN` | None | None | `AppProperties`, `OpenApiConfig`, shared exceptions (`BadRequestException`, `BusinessRuleException`, `ConflictException`, `ResourceNotFoundException`, `TooManyRequestsException`) |
| 11 | `observability` | `OPEN` | `HealthController` (`/`, `/health`) | None | `CorrelationIdFilter`, Actuator `/actuator/health` & `/actuator/prometheus` |

### 2.2 Business & Manufacturing Modules (14 + 1 Drift Package)

| # | Module Directory | `package-info.java` / Modulith Type | Controllers (Base Path) | Entities (`*Entity.java`) | Primary Responsibilities |
|---|---|---|---|---|---|
| 12 | `organization` | `OPEN` | `WorkCenterController` (`/api/v1/work-centers`) | `WorkCenterEntity` (`work_centers`) | Work centers, 15 manufacturing stages in `StageEnum` |
| 13 | `crm` | `OPEN` | `CrmController` (`/api/v1/crm`), `CustomerController` (`/api/v1/customers`) | `CustomerEntity` (`customers`), `CustomerContactEntity` (`customer_contacts`), `CrmLeadEntity` (`crm_leads`), `CrmEnquiryEntity` (`crm_enquiries`), `CrmFollowUpEntity` (`crm_follow_ups`), `CrmCommunicationEntity` (`crm_communications`), `CrmDocumentEntity` (`crm_documents`), `CrmOpportunityEntity` (`crm_opportunities`) | Customers, contacts, leads, enquiries, opportunities, follow-ups, communications, CRM documents |
| 14 | `sales` | `OPEN` | `OrderController` (`/api/v1/orders`), `SalesController` (`/api/v1/sales`) | `ProductionOrderEntity` (`production_orders`), `SalesEnquiryEntity` (`sales_enquiries`), `QuotationEntity` (`quotations`), `QuotationItemEntity` (`quotation_items`), `SalesOrderEntity` (`sales_orders`), `SalesOrderAmendmentEntity` (`sales_order_amendments`) | Enquiries, quotations, quotation items (with 3D config links), sales orders, order amendments, production orders |
| 15 | `estimation` | **MISSING** (M0 adds `OPEN`) | `EstimationController` (`/api/v1/estimations`), `BoqController` (`/api/v1/boqs`) | `EstimationEntity` (`estimations`), `EstimationLineItemEntity` (`estimation_line_items`), `EstimationRecordEntity` (`estimation_records`), `EstimationRecordItemEntity` (`estimation_record_items`), `BoqRecordEntity` (`boq_records`), `BoqItemEntity` (`boq_items`), `TaxConfigurationEntity` (`tax_configurations`) | Area/perimeter/fabrication costing (`EstimationService` uses V16 `estimation_records`), versioned BOQ (`BoqService`), tax configs |
| 16 | `sitesurvey` | **MISSING** (M0 adds `OPEN`) | `SiteSurveyController` (`/api/v1/surveys`) | `SiteSurveyEntity` (`site_surveys`), `SiteSurveyOpeningEntity` (`site_survey_openings`), `SiteSurveyAttachmentEntity` (`site_survey_attachments`) | Field surveys, openings with dimensions/glass specs, survey revisions, attachments |
| 17 | `procurement` | `allowedDependencies` (8 targets) | `ProcurementController` (`/api/v1/procurement`) | `SupplierEntity` (`suppliers`), `WarehouseEntity` (`warehouses`), `PurchaseRequisitionEntity`/`Item`, `SupplierQuotationEntity`/`Item`, `PurchaseOrderEntity`/`Item`, `GoodsReceiptNoteEntity`, `GRNItemEntity`, `IncomingInspectionEntity`, `SupplierInvoiceEntity`, `PurchaseReturnEntity`/`Item` (14 entities) | PR → RFQ → PO → GRN → Incoming Inspection → Supplier Invoice → Purchase Return; emits Spring Modulith events (`PurchaseOrderApprovedEvent`, `PurchaseOrderReceivedEvent`, `ProcurementGoodsAcceptedEvent`, `SupplierInvoiceApprovedEvent`) |
| 18 | `inventory` | `OPEN` | `RawMaterialController` (`/api/v1/raw-materials`), `InventoryExtensionController` (`/api/v1/inventory`), `PackingController` (`/api/v1/packing`), `DispatchController` (`/api/v1/dispatch-notes`) | `RawMaterialEntity` (`raw_materials`), `RawMaterialStockEntity` (`raw_material_stock`), `RawMaterialMovementEntity` (`raw_material_movements`), `WarehouseRackEntity` (`warehouse_racks`), `PackingBatchEntity` (`packing_batches`), `DispatchNoteEntity` (`dispatch_notes`), `DispatchNoteItemEntity` (`dispatch_note_items`) | Raw glass stock, movements, racks, cutting patterns endpoint, packing batches, dispatch notes, `ProcurementInventoryEventListener` |
| 19 | `glassengineering` | `OPEN`, `@NamedInterface("dto")` | `ProductController` (`/api/v1/products`), `EngineeringDesignRevisionController` (`/api/v1/engineering/design-revisions`) | `ProductEntity` (`products`), `EngineeringDesignRevisionEntity` (`engineering_design_revisions`), `GlassCuttingPatternEntity` (`glass_cutting_patterns`), `GlassCuttingPatternPartEntity` (`glass_cutting_pattern_parts`) | Product master, hardcoded 3-template routing preview, engineering design revision approval/impact analysis, cutting pattern persistence |
| 20 | `glass3dstudio` | `OPEN` | `Glass3dCategoryController` (`/api/glass3d/categories`), `Glass3dConfigurationController` (`/api/glass3d/configurations`), `Glass3dModelController` (`/api/glass3d/models`), `Glass3dExportController` (`/api/glass3d/export`) | `Glass3dCategoryEntity`, `Glass3dModelEntity`, `Glass3dMaterialEntity`, `Glass3dConfigurationEntity`, `Glass3dLayerEntity`, `Glass3dTemplateEntity`, `Glass3dApprovalEntity`, `Glass3dVersionEntity` (8 entities) | 3D parametric glass configs, multi-layer glazing assembly, model library, GLB 2.0 mesh builder (`Glass3dGlbMeshBuilder`), technical PDF/CSV/JSON export |
| 21 | `production` | `OPEN` | `JobCardController` (`/api/v1/job-cards`), `ScanController` (`/api/v1/scans`), `WorkflowController` (`/api/v1/workflows`), `OperationsManagementController` (`/api/v1`), `ProductionPlanningController` (`/api/v1/planning`) | `JobCardEntity` (`job_cards`), `RoutingStepEntity` (`routing_steps`), `OperationRunEntity` (`operation_runs`), `ScanEventEntity` (`scan_events`), `ShiftHandoverEntity` (`shift_handovers`), `WorkCenterDowntimeEntity` (`work_center_downtime`), `MachineEntity` (`machines`), `ProductionScheduleEntity` (`production_schedules`), `ShopFloorTerminalEntity` (`shop_floor_terminals`) | Job card routing steps, active operation run execution, QR floor scanning, shift handovers, downtime logging, machine/schedule CRUD |
| 22 | `qualitymanagement` | `OPEN` | `QcController` (`/api/v1/qc`), `QcExtensionController` (`/api/v1/qc/extensions`) | `QcInspectionEntity` (`qc_inspections`), `ReworkItemEntity` (`rework_items`), `QcInspectionTemplateEntity` (`qc_inspection_templates`), `QcDefectCategoryEntity` (`qc_defect_categories`) | QC inspection pass/hold/rework, PDF quality certificate (`CertificateService`), inspection templates, defect categories |
| 23 | `projects` | `OPEN` | `ProjectController` (`/api/v1/projects`), `InstallationController` (`/api/v1/projects`), `AfterSalesAndProject360Controller` (`/api/v1`) | `ProjectEntity` (`projects`), `InstallationTeamEntity`, `InstallationTeamMemberEntity`, `InstallationTaskEntity`, `ProjectSnagEntity`, `ProjectSnagPhotoEntity`, `HandoverChecklistEntity`, `HandoverChecklistItemEntity`, `SiteMaterialConsumptionEntity`, `ProjectWarrantyEntity`, `AfterSalesServiceTicketEntity`, `ProjectLifecycleReferenceEntity` (12 entities) | Project 360 lifecycle, installation teams/tasks, snags & photos, handover checklists, site material consumptions, warranties, after-sales tickets |
| 24 | `finance` | **Closed** (default) | `FinanceController` (`/api/v1/finance`) | `FinanceSettingsEntity`, `InvoiceEntity`, `InvoiceItemEntity`, `PaymentEntity`, `ApPaymentEntity`, `ExpenseEntity`, `ChartOfAccountEntity`, `JournalEntryEntity`, `JournalEntryLineEntity`, `BankAccountEntity`, `BankStatementLineEntity`, `CreditDebitNoteEntity`, `VatReturnEntity` (13 entities) | AR invoices/payments, AP payments (`FinanceProcurementEventListener`), expenses, COA, journal entries, bank statements, credit/debit notes, VAT returns |
| 25 | `reporting` | `OPEN`, `@NamedInterface("api")` | `DashboardController` (`/api/v1/dashboard`), `ReportController` (`/api/v1/reports`), `RecordController` (`/api/v1/records`), `NotificationController` (`/api/v1`), `SyncController` (`/api/v1/sync`), `IntegrationController` (`/api/v1/integrations`), `IntegrationOutboxController` (`/api/v1/integration/outbox`) | `IntegrationOutboxEventEntity` (`integration_outbox_events`), `NotificationEntity` (`notifications`), `SyncChangeEntity` (`sync_changes`), `SyncOperationEntity` (`sync_operations`) | Operational analytics, KPI reports, mobile offline delta sync (`SyncService`), notifications, SSRF-guarded webhook dispatch (`WebhookService` + `WebhookDeliveryScheduler`), idempotent outbox enqueue (`IntegrationOutboxService`) |
| 26 | `infrastructure` | **NONE** (Drift package; delete in M0) | None | None (contains only unreferenced `@NoRepositoryBean` `RawMaterialRepository.java`) | Orphan duplicate of `inventory/infrastructure/repository/RawMaterialRepository.java`; scheduled for deletion in M0 |

**Entity & Controller Verification Totals:**
- **Controllers:** `45` `*Controller.java` files across 21 modules (`identity`, `tenancy`, `auditmanagement`, `platformsettings`, `infrastructure` have 0 controllers).
- **Entities:** `120` `*Entity.java` files across 23 modules (`observability`, `platformadmin`, `platformsettings`, `infrastructure` have 0 entities).

---

## 3. Web, Mobile & Shared Package Inventory

### 3.1 Web Application (`apps/web/src/modules` — 15 Modules, 49 Page Components)

| # | Web Module | Page Components (49 total) | Primary Route(s) |
|---|---|---|---|
| 1 | `crm` | `CrmPage.tsx` (1) | `/crm`, `/customers` |
| 2 | `dashboard` | `DashboardPage.tsx` (1) | `/dashboard`, `/production-reports` |
| 3 | `finance` | `FinancePage.tsx` (1) | `/finance` |
| 4 | `glass3dstudio` | `ProductCatalogue.tsx`, `DesignStudio.tsx`, `StructuralVisualizer.tsx`, `GlassConfigurator.tsx`, `ModelLibrary.tsx`, `RealTimeDashboard.tsx`, `RealTimeStructuralDemo.tsx` (7) | `/glass3d/*` (7 routes) |
| 5 | `glass-engineering` | `CuttingOptimizationPage.tsx`, `EstimationPage.tsx` (2; plus `cuttingOptimizer.ts` & `EstimationPage.test.tsx`) | `/cutting-optimization`, `/estimations` |
| 6 | `inventory` | `InventoryPage.tsx`, `MaterialIssuePage.tsx`, `PackingPage.tsx`, `DispatchPage.tsx`, `ScrapBreakagePage.tsx`, `StockAdjustmentsPage.tsx`, `StockTransfersPage.tsx`, `StockValuationPage.tsx`, `WarehouseRacksPage.tsx` (9) | `/inventory`, `/inventory/*`, `/materials`, `/bom`, `/packing`, `/dispatch` |
| 7 | `organization` | `MasterDataPage.tsx`, `SettingsPage.tsx` (2) | `/master-data`, `/settings` |
| 8 | `platform-admin` | `PlatformAdminPage.tsx` (1) | `/platform-admin` |
| 9 | `procurement` | `ProcurementPage.tsx`, `PurchaseRequisitionsPage.tsx`, `SupplierQuotationsPage.tsx`, `GoodsReceiptNotesPage.tsx`, `IncomingInspectionsPage.tsx`, `SupplierInvoicesPage.tsx`, `PurchaseReturnsPage.tsx`, `WarehousesPage.tsx` (8) | `/procurement`, `/purchasing`, `/purchase`, `/requisitions`, `/supplier-quotations`, `/grns`, `/inspections`, `/invoices`, `/returns`, `/warehouses` |
| 10 | `production` | `JobCardListPage.tsx`, `JobCardPage.tsx`, `MaintenancePage.tsx`, `ProductionPlanningPage.tsx`, `ScanPage.tsx`, `ShiftHandoverPage.tsx`, `WipTrackingPage.tsx`, `WorkCenterDowntimePage.tsx` (8) | `/job-cards`, `/job-cards/:id`, `/scan`, `/planning`, `/machines`, `/wip`, `/routings`, `/shift-handovers`, `/work-centers`, `/work-centers/downtime`, `/maintenance` |
| 11 | `projects` | `ProjectsPage.tsx` (1) | `/projects` |
| 12 | `quality` | `QCPage.tsx` (1) | `/qc`, `/quality-control` |
| 13 | `reporting` | `AuditPage.tsx`, `NotificationsPage.tsx`, `ReportsPage.tsx` (3) | `/audit`, `/notifications`, `/reports` |
| 14 | `sales` | `OrdersPage.tsx`, `SalesManagementPage.tsx`, `SiteSurveyPage.tsx` (3) | `/sales`, `/quotations`, `/sales-orders`, `/orders` |
| 15 | `sitesurvey` | `SiteSurveyPage.tsx` (1) | `/site-surveys` |

*Note:* `apps/web/src/modules/sales/pages/SiteSurveyPage.tsx` and `apps/web/src/modules/sitesurvey/pages/SiteSurveyPage.tsx` both exist; `router.tsx` mounts `sitesurvey/pages/SiteSurveyPage.tsx` on `/site-surveys`.

### 3.2 Mobile Application (`apps/mobile`)

- **Expo Router Screens (`apps/mobile/app/**` — 23 files):**
  - Tabs layout `(tabs)/_layout.tsx`: `dashboard.tsx`, `records.tsx`, `workflows.tsx`, `notifications.tsx`, `profile.tsx`, `more.tsx`.
  - Root & Auth: `_layout.tsx`, `index.tsx`, `login.tsx`, `profile.tsx`.
  - Operations & Workflows: `orders/[id].tsx`, `orders/form.tsx`, `workflows/[id].tsx`, `scan.tsx`, `qc.tsx`, `packing.tsx`, `dispatch.tsx`, `inventory.tsx`, `survey.tsx`, `reports.tsx`, `operations/downtime.tsx`, `operations/handovers.tsx`.
- **SQLite Offline Sync (`apps/mobile/src/database/**` & `apps/mobile/src/offline-sync/**`):**
  - Migrations `001_initial.ts`, `002_inventory_offline_cache.ts`; repositories `cache-repository.ts`, `draft-repository.ts`, `metadata-repository.ts`, `queue-repository.ts`.
  - Sync engine: `sync-manager.ts`, `push-service.ts`, `pull-service.ts`, `queue-manager.ts`, `draft-manager.ts`, `conflict-resolver.ts`.
  - Security & Authz: `secure-storage.ts`, `PermissionContext.tsx` (fetches `/auth/me`), `role-access.ts` (uses simplified role string checks `'ADMIN' | 'MANAGER' | 'OPERATOR' | 'QC' | 'PACKING' | 'AUDITOR'` — target for M6 parity alignment).

### 3.3 Shared Packages (`packages/*` — 6 Packages)

| Package | Version | `src` Files | Purpose |
|---|---|---|---|
| `@yasrah/api-client` | `2.0.0` | 3 | Generated OpenAPI TypeScript client (`src/generated/openapi.ts`) & typed HTTP helpers |
| `@yasrah/configuration` | `2.0.0` | 1 | Shared environment/runtime configuration helpers |
| `@yasrah/design-system` | `2.0.0` | 2 | Canonical design tokens & `validate:tokens` enforcement |
| `@yasrah/ui` | `2.0.0` | 1 | Shared UI primitives |
| `@yasrah/utilities` | `2.0.0` | 1 | Shared pure utility functions |
| `@yasrah/validation` | `2.0.0` | 1 | Shared Zod/schema validators |

---

## 4. Capability Classification Matrix (Domains A–H)

Classification definitions: `EXISTING` (production-ready as-is), `PARTIAL` (foundation exists, requires targeted domain/hardening extension), `MISSING` (not yet implemented), `DUPLICATED` (overlapping/redundant structure requiring consolidation), `BLOCKED` (dependent on unresolved prerequisite/env).

| Domain | Capability | Classification | Evidence / Target Owner Module(s) | Consolidation & Evolution Notes |
|---|---|---|---|---|
| **A** | Core Sales, CRM, Quotations, Orders | `PARTIAL` | `crm`, `sales`, `estimation` (`CrmController`, `SalesController`, `OrderController`) | Extend `crm`/`sales`; wire `CrmOpportunityEntity.convertedSalesOrderId` conversion & design impact auto-recalc (M1). |
| **A** | Procurement (PR, RFQ, PO, GRN, Inspection, Invoice, Return) | `PARTIAL` | `procurement` (`ProcurementController`, `V7`, `V14`) | Full 14-entity lifecycle exists; resolve integration test 422 failure & verify inventory/AP listeners (M0/M1). |
| **A** | Inventory, Warehouses, Racks, Packing, Dispatch | `PARTIAL` | `inventory` (`RawMaterialController`, `InventoryExtensionController`, `PackingController`, `DispatchController`) | `@Version` exists on `raw_materials`, `raw_material_stock`, `packing_batches`; add remnant stock linkage & FG ledger depth (M1). |
| **A** | Finance (AR/AP, GL, COA, Bank, VAT) | `PARTIAL` | `finance` (`FinanceController`, `FinanceService`, `V18`, `V19`) | Ledger/COA/VAT exist; add posted-tx immutability, `@Version`, manufacturing cost ledger (M1), job P&L (M5), India GST adapters (M6). |
| **A** | Organization, Work Centers, HR/Workforce | `PARTIAL` | `organization`, `authorization`, `companymanagement` | Work centers/branches/departments/users exist; add `operator_skill_certifications` and shift calendars (M1). |
| **A** | Projects, Surveys, Documents, Workflow/Approval | `PARTIAL` | `projects`, `sitesurvey`, `crm` (`CrmDocumentEntity`), `V30`, `V32` | Add reusable multi-step `ApprovalWorkflowService` & centralized `DocumentStoragePort` (M1) without recreating project/survey entities. |
| **A/B** | Estimation Schema Consolidation (`estimations` vs `estimation_records`) | `DUPLICATED` | `estimation` (`V15` `estimations`/`estimation_line_items` vs `V16` `estimation_records`/`estimation_record_items`) | `EstimationService` uses V16 `estimation_records`; reconcile V15 `cutting_optimization_runs.estimation_id` FK onto `estimation_records(id)` in `V41` (M1) instead of creating a third model. |
| **A** | Drift `infrastructure/repository/RawMaterialRepository.java` | `DUPLICATED` | `modules/infrastructure` vs `modules/inventory` | Orphan unreferenced `@NoRepositoryBean`; delete in M0 (`ArchitectureTest.ALL_MODULES` becomes 25). |
| **B** | **Glass Configuration Engine** (P0) | `PARTIAL` | `glassengineering` + `glass3dstudio` + `organization` (`StageEnum`) | 3D configurator captures layers/materials; `ProductController` has 3 hardcoded routing templates. Build rule-based spec validator, operation catalog, & BOM/routing generator in `glassengineering` (M1). |
| **B** | **AI Glass Cutting & Yield Optimization** (P0) | `PARTIAL` | `apps/web/.../cuttingOptimizer.ts`, `RawMaterialController`, `GlassCuttingPatternEntity`, unused `V15` `cutting_optimization_runs` & `raw_material_consumption` | Client-side MaxRects only; build server-side replaceable `CuttingOptimizationEngine` SPI, multi-order nesting, remnant tracking, and DXF/CSV/Optima machine export adapters in `glassengineering` + `inventory` (M1). |
| **B** | **Advanced Production Planning** (P0) | `PARTIAL` | `production` (`ProductionPlanningController`, `MachineEntity`, `ProductionScheduleEntity`, `WorkCenterDowntimeEntity`) | Current controller is CRUD + capacity sum. Add finite-capacity scheduler, furnace batch/thermal-profile constraints, shift calendars, bottleneck detection, dynamic rescheduling (M1). |
| **B** | **Digital Glass Passport** (P0) | `PARTIAL` | `production` (`JobCardEntity` QR token, `ScanEventEntity`, `OperationRunEntity`), `projects` (`ProjectLifecycleReferenceEntity`) | Job-card QR exists; add per-lite `glass_passports` + `glass_passport_events` traceability graph and permission-scoped QR lookup (M1/M3). |
| **B** | **Advanced Quality Intelligence** (P0) | `PARTIAL` | `qualitymanagement` (`QcController`, `QcExtensionController`, `QcInspectionTemplateEntity`, `QcDefectCategoryEntity`, `ReworkItemEntity`) | Basic template/defect CRUD exists; add formal `ncr_reports`, SPC/Pareto analytics, formal release sign-off, automatic scrap posting (M1). |
| **B** | **Manufacturing Cost Intelligence** (P0) | `MISSING` | `finance`, `estimation`, `production`, `inventory` | Quoted cost exists in `estimation`; actual material/furnace/labor/rework/scrap ledger and planned-vs-actual variance missing (M1). |
| **C** | **Smart Factory & IoT** (OPC UA/MQTT, Telemetry, OEE, Predictive Maint, Digital Twin) | `MISSING` | `production`, `glass3dstudio` (`RealTimeDashboard.tsx`) | No OPC UA/MQTT adapter SPI, no bounded ring-buffer telemetry table, no OEE or predictive maintenance engine (`smartfactory` module in M4). |
| **D** | **Customer & Dealer Portal** (P0) | `MISSING` | `crm`, `sales`, `finance`, `projects` | No portal `UserRole` values, no `customer_id` binding (`portal_account_links`), no `/api/v1/portal/**` (`customerportal` module in M3). |
| **D** | **Architect/Contractor B2B & Guided CPQ** | `MISSING` | `customerportal`, `glass3dstudio`, `estimation`, `sales` | Depends on M1 Configurator & M3 Portal (`b2b_cpq_sessions`, `b2b_submittal_packages` in M4). |
| **E** | **Facade/Curtain-Wall Projects, 2D/3D Survey, Fleet/Loading, Warranty Claims** | `PARTIAL` | `projects`, `sitesurvey`, `inventory` (`DispatchNoteEntity`) | Surveys, installation, snags, handover, warranties, tickets exist (`V16`, `V18`, `V30`, `V32`); add `vehicles`, `delivery_loading_plans`, `facade_elevation_boms`, `warranty_claims` (M4). |
| **F** | **Job Profitability, BI Analytics, Energy Intelligence, Multi-Company Consolidation** | `PARTIAL` | `finance`, `reporting`, `tenancy` (`CrossCompanyAccessGrantEntity`) | Operational dashboards & GL exist; add `plant_energy_readings_rollup`, `job_profitability_snapshots`, `consolidation_groups`, `intercompany_eliminations` (M5). |
| **G** | **Yasrah AI Copilot, Doc Intel, Forecasting, Anomaly Detection, Approval Automation** | `MISSING` | `aiintelligence` (new in M5), `reporting`, `estimation`, `production` | No LLM adapter, no RBAC-scoped tool facade (zero raw SQL), no OCR/PDF extraction, no forecasting/anomaly, no `PENDING_APPROVAL` human gates (M5). |
| **H** | **Integration Marketplace, EDI, India GST, SSO/MFA, Compliance, Offline Mobile Parity, CAD/BIM** | `PARTIAL` | `reporting` (`WebhookService`, `IntegrationOutboxService`), `glass3dstudio` (`Glass3dGlbMeshBuilder`), `apps/mobile` | Webhook SSRF guard, outbox table, GLB export, and mobile SQLite exist. Missing outbox dispatcher/DLQ (M1), EDI/GST/SSO/MFA/SaaS metering/compliance/DXF-IFC/mobile parity (M6). |
| **Env** | **RLS & Baseline Green Gate** | `BLOCKED` | `tenancy`, `security`, `reporting` (`SyncService`) | Baseline `RlsEnforcementTest`, `SyncConflictTest`, and 3 legacy integration tests have reported failures + `TenantFilter`/`JwtAuthenticationFilter` autocommit `SET LOCAL` drift — must clear in M0. |
