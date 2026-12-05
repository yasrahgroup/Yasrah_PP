# Procurement Module (`com.project.modules.procurement`)

## 1. Module Identity & Responsibility
- **Module Name**: `procurement`
- **Business Responsibility**: Supplier master management, purchase order creation, submission, approval, receiving, and cancellation for raw glass and manufacturing consumables.

## 2. Package Structure
- `api/`: `ProcurementFacade` (approved public interface).
- `domain/model/`: `SupplierEntity`, `PurchaseOrderEntity`, `PurchaseOrderItemEntity`, `PurchaseOrderStatus`.
- `domain/service/`: `PurchaseOrderDomainService`.
- `domain/event/`: `PurchaseOrderApprovedEvent`, `PurchaseOrderReceivedEvent`.
- `domain/exception/`: `InvalidPurchaseOrderStateException`.
- `application/dto/`: `ProcurementDtos` (Jakarta Bean Validation).
- `application/service/`: `ProcurementService` (`@Transactional`, feature/permission/tenant enforcement, audit logging, event publishing).
- `infrastructure/repository/`: `SupplierRepository`, `PurchaseOrderRepository`.
- `web/controller/`: `ProcurementController` (`/api/v1/procurement/**`).
- `internal/`: `ProcurementNumberGenerator`.

## 3. Approved Dependencies
- `tenancy::api` (`TenantContext`)
- `authorization::api`, `authorization::application` (`Permission`, `PermissionService`)
- `featuremanagement::application` (`FeatureAccessService`)
- `auditmanagement::application` (`SecurityAuditService`)
- `platformsettings::domain` (`BusinessRuleException`, `ConflictException`, `ResourceNotFoundException`)
- `security::api`, `identity::domain` (`UserPrincipal`)

No direct access to other business modules' repositories or `internal/` packages (enforced by `ArchitectureTest`).

## 4. Database & Flyway Ownership
- Migration: `backend/java/src/main/resources/db/migration/V7__procurement_module.sql`
- Tables: `suppliers`, `purchase_orders`, `purchase_order_items` (all include `tenant_id`, tenant-aware indexes, and foreign keys).
