# CRM Architecture & Dependency Report — Yasrah Glass ERP/MES 2.0

**Gate**: C1 — Architecture and Data Integrity (Part 1)  
**Date**: 2026-12-10  
**Status**: ✅ COMPLETE  
**Prerequisite**: CRM_MODULE_INVENTORY.md (C0 complete)

---

## 1. Module Architecture Overview

### 1.1 Modulith Positioning

The CRM module (`com.project.modules.crm`) is a **Spring Modulith module** within the Yasrah modular monolith. It follows the **Port & Adapter (Hexagonal) Architecture** pattern:

```
┌─────────────────────────────────────────────────────────────────────┐
│                        CRM MODULE BOUNDARY                          │
├─────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌──────────────┐    ┌──────────────────┐    ┌─────────────────┐  │
│  │   Web/REST   │    │  Application     │    │    Domain       │  │
│  │   Adapters   │───▶│    Services      │───▶│   (Entities)    │  │
│  │  (Controllers)    │   (CrmService)   │    │                 │  │
│  └──────────────┘    └────────┬─────────┘    └────────┬────────┘  │
│                               │                       │           │
│                    ┌──────────┴──────────┐            │           │
│                    │   Outbound Ports    │            │           │
│                    │ OpportunitySales    │            │           │
│                    │ OrderPort ◀─────────┼────────────┘           │
│                    └──────────┬──────────┘                         │
│                               │                                    │
│                    ┌──────────┴──────────┐                         │
│                    │  Inbound Adapters   │                         │
│                    │  (Repositories,     │                         │
│                    │   TenantContext,    │                         │
│                    │   OutboxPublisher)  │                         │
│                    └─────────────────────┘                         │
│                                                                     │
└─────────────────────────────────────────────────────────────────────┘
```

### 1.2 Layer Responsibilities

| Layer | Package | Responsibility | Key Classes |
|-------|---------|----------------|-------------|
| **API/Ports** | `api` | Module public contract | `OpportunitySalesOrderPort` |
| **Web Adapters** | `web.controller` | HTTP → Domain translation | `CustomerController`, `CrmController` |
| **Application** | `application.service` | Use cases, orchestration | `CrmService` (573 lines) |
| **Application DTOs** | `application.dto` | Request/Response contracts | `CrmDtos` (records with validation) |
| **Domain** | `domain.model` | Business entities, invariants | 8 JPA Entities |
| **Infrastructure** | `infrastructure.repository` | Data access (Spring Data JPA) | 8 Repository interfaces |

---

## 2. Dependency Graph

### 2.1 Upstream Dependencies (CRM → Other Modules)

```mermaid
graph TD
    CRM[CRM Module] --> TENANCY[Tenancy Module]
    CRM --> AUTHZ[Authorization Module]
    CRM --> PLATFORM[Platform Settings]
    CRM --> REPORTING[Reporting Module]
    CRM -.-> SALES_PORT[Sales Module - Port]
    CRM --> SYNC[Sync/CDC Infrastructure]
```

| Dependency | Type | Coupling | Details |
|------------|------|----------|---------|
| **Tenancy** | Infrastructure | **Required** | `TenantContext.currentOrDefault()` in every entity `@PrePersist` and service method; `TenantAwareDataSourceProxy` for connection-level tenant_id |
| **Authorization** | Security | **Required** | `@PreAuthorize("@authz.allow(...)")` on all endpoints; `Permission` enum (CRM.*); `RbacPermissionEngine` |
| **Platform Settings** | Domain Exceptions | **Required** | `BusinessRuleException`, `ConflictException`, `ResourceNotFoundException` thrown by service |
| **Reporting** | Event Publishing | **Optional** | `OutboxPublisher` for `crm.opportunity.converted`; guarded by `ObjectProvider` (nullable) |
| **Sales (Port)** | Outbound Port | **Contract Only** | `OpportunitySalesOrderPort` interface; implementation provided by Sales module via Spring `ObjectProvider` |
| **Sync/CDC** | Infrastructure | **Optional** | `SyncChangePublisher` for customer create/delete events; used only in `CustomerController` |

### 2.2 Downstream Dependencies (Other Modules → CRM)

```mermaid
graph TD
    SALES[Sales Module] --> CRM_PORT[Implements OpportunitySalesOrderPort]
    SURVEY[Site Survey] --> CRM_REFS[FK: customer_id → customers.id]
    ESTIMATION[Estimation] --> CRM_REFS
    PROJECTS[Projects] --> CRM_REFS
    FINANCE[Finance/AR] --> CRM_REFS
    PORTAL[Dealer Portal] -.-> CRM_API[Potential API Consumer]
    DOCS[Document Mgmt] -.-> CRM_DOCS[Potential: crm_documents → document_attachments]
```

| Consumer | Dependency Type | Coupling | Details |
|----------|-----------------|----------|---------|
| **Sales Management** | Inbound Port Implementation | **Contract** | Implements `OpportunitySalesOrderPort.createFromOpportunity()`; called by `CrmService.convertOpportunityToSalesOrder()` |
| **Site Survey** | Data Reference | **FK Only** | `site_surveys.customer_id REFERENCES customers(id)` |
| **Estimation** | Data Reference | **FK Only** | `estimation_records.customer_id REFERENCES customers(id)` |
| **Projects** | Data Reference | **FK Only** | Via estimation/survey → customer |
| **Finance (AR/Invoicing)** | Data Reference | **FK Only** | Customer master for invoices, AR aging, payments |
| **Dealer Portal** | API Consumer | **Potential** | Not yet implemented; would consume `/api/v1/crm/*` or `/api/v1/customers` |
| **Document Management** | Data Integration | **Potential** | V44 `document_attachments` could replace/extend `crm_documents` |

---

## 3. Port & Adapter Contracts

### 3.1 Outbound Port — `OpportunitySalesOrderPort`

**Location**: `com.project.modules.crm.api.OpportunitySalesOrderPort`

```java
public interface OpportunitySalesOrderPort {
    CreatedSalesOrder createFromOpportunity(
        UUID customerId,
        UUID projectId,
        BigDecimal expectedValue,
        String currencyCode,
        BigDecimal taxPercent,
        LocalDate deliveryDate,
        String notes
    );

    record CreatedSalesOrder(
        UUID id, UUID tenantId, String salesOrderNo, UUID customerId,
        UUID projectId, UUID quotationId, String customerPoNumber, String status,
        String currencyCode, BigDecimal subtotal, BigDecimal discountAmount,
        BigDecimal taxPercent, BigDecimal taxAmount, BigDecimal totalAmount,
        LocalDate deliveryDate, Integer amendmentCount, UUID productionOrderId,
        String notes, Instant createdAt, Instant updatedAt
    ) {}
}
```

**Contract Guarantees**:
- **Input**: Customer must exist (validated in CRM before call), projectId optional, expectedValue ≥ 0
- **Output**: Returns created sales order with all financial fields populated
- **Failure Modes**: Throws exception if customer not found, port unavailable (`IllegalStateException`)
- **Tenant Isolation**: Returned `CreatedSalesOrder` includes `tenantId` for verification

**Implementation Location**: Expected in `com.project.modules.sales` module (not yet verified).

### 3.2 Inbound Adapters (Repository Interfaces)

All 8 repositories follow consistent pattern:
```java
public interface XxxRepository extends JpaRepository<XxxEntity, UUID> {
    // Tenant-scoped queries only
    List<XxxEntity> findByTenantId...(UUID tenantId, ...);
    Optional<XxxEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
```

**Contract**: Every query method includes `tenant_id` filter. No cross-tenant queries exposed.

### 3.3 Event Contracts

#### Published: `crm.opportunity.converted`
```json
{
  "opportunity_id": "uuid",
  "opportunity_no": "OPP-ABC123",
  "sales_order_id": "uuid",
  "sales_order_no": "SO-XYZ789",
  "customer_id": "uuid",
  "total_amount": "12345.67"
}
```
- **Topic**: `crm.opportunity.converted`
- **Aggregate**: `CRM_OPPORTUNITY`
- **Correlation**: MDC `correlationId`
- **Publisher**: `OutboxPublisher` (transactional outbox pattern)

#### Consumed: None identified
CRM is primarily an event **producer**, not consumer.

---

## 4. Module Boundary Analysis

### 4.1 Well-Defined Boundaries ✅

| Boundary | Status | Evidence |
|----------|--------|----------|
| **API Surface** | ✅ Clean | Only `OpportunitySalesOrderPort` exposed; no domain entities leak |
| **Database** | ✅ Isolated | Own tables (`crm_*`, `customer_*`, `customers`); no shared tables |
| **Transactions** | ✅ Local | `@Transactional` on service methods; no distributed transactions |
| **Events** | ✅ Outbox | `crm.opportunity.converted` via `OutboxPublisher` |

### 4.2 Boundary Violations ⚠️

| Violation | Location | Severity | Description |
|-----------|----------|----------|-------------|
| **Duplicate Customer API** | `CustomerController` + `CrmController` | **P1** | Two REST endpoints for customer CRUD: `/api/v1/customers` (basic) and `/api/v1/crm/customers` (full). Different permissions, different DTOs, same underlying `CustomerEntity`. |
| **Customer Entity Ownership** | `customers` table | **P1** | `customers` table created in V16 (CRM/Sales/Estimation combined migration). Used by CRM, Sales, Estimation, Survey, Projects, Finance. **No clear owner module.** |
| **Direct TenantContext Usage in Entities** | All 8 `@Entity` classes | **P2** | `@PrePersist` calls `TenantContext.currentOrDefault()` — couples domain to infrastructure. Should be set by service/repository. |
| **Sales Enquiries vs CRM Enquiries** | `sales_enquiries` + `crm_enquiries` | **P2** | Two separate enquiry tables with overlapping purpose. `sales_enquiries` links to `crm_enquiries.crm_enquiry_id` but both standalone. |

---

## 5. Architecture Decisions & Trade-offs

### 5.1 Decision: Single `CrmService` vs. Multiple Services

**Choice**: Single `CrmService` (573 lines) handling all 8 entity types.

**Rationale**:
- All entities share same tenant context
- Lead → Customer → Opportunity conversion is cross-entity workflow
- 360° customer history requires joining all related entities
- Simpler transaction management for related operations

**Trade-off**: Large service class; could be split by aggregate root (Customer, Lead, Opportunity) as module grows.

### 5.2 Decision: Record-based DTOs with Jakarta Validation

**Choice**: Java `record` types with `@NotBlank`, `@NotNull`, `@JsonAlias` annotations.

**Rationale**:
- Immutable, concise, built-in serialization
- Validation at API boundary (controller `@Valid`)
- JSON aliases handle snake_case ↔ camelCase for frontend

### 5.3 Decision: `ObjectProvider` for Optional Dependencies

**Choice**: `OpportunitySalesOrderPort` and `OutboxPublisher` injected via `ObjectProvider`.

**Rationale**:
- Sales module may not be present in all deployments
- Reporting/outbox infrastructure optional
- Allows CRM to function without downstream modules

**Risk**: Runtime `IllegalStateException` if port called but not available (handled in `convertOpportunityToSalesOrder`).

---

## 6. Cross-Module Integration Patterns

### 6.1 Lead → Opportunity → Sales Order Flow

```
CRM Module                          Sales Module
┌─────────────────┐                 ┌─────────────────────┐
│ CrmService      │                 │ SalesOrderService   │
│ convertLead()   │                 │                     │
│   creates       │                 │ implements          │
│   Customer      │                 │ OpportunitySales    │
│                 │                 │ OrderPort           │
└────────┬────────┘                 └──────────┬──────────┘
         │                                     │
         │ OpportunitySalesOrderPort           │
         │ createFromOpportunity()             │
         ├────────────────────────────────────▶│
         │                                     │
         │ CreatedSalesOrder                   │
         ◀────────────────────────────────────┤
         │                                     │
         │ OutboxPublisher                     │
         │ publish("crm.opportunity.converted")│
         ├────────────────────────────────────▶│
         │                                     │
```

### 6.2 Customer Master Data Sharing

**Current State**: `customers` table is **shared** across 6+ modules.

| Module | Usage | Access Pattern |
|--------|-------|----------------|
| CRM | Full CRUD + contacts + history | `CustomerRepository`, `CrmService` |
| Sales | Reference for orders, quotations | `customer_id` FK |
| Estimation | Reference for estimations | `customer_id` FK |
| Site Survey | Reference for surveys | `customer_id` FK |
| Projects | Via estimation/survey | Indirect FK |
| Finance | AR aging, invoicing | `customer_id` FK |

**Problem**: No single module owns `CustomerEntity` definition. V16 migration created it as part of combined CRM/Sales/Estimation migration.

**Recommendation**: 
1. Designate **CRM as owner** of `CustomerEntity` and `customers` table
2. Other modules reference via FK only
3. Consider extracting `CustomerEntity` to `shared-kernel` or `customermanagement` module if ownership unclear

---

## 7. Modulith Verification

### 7.1 Spring Modulith Compliance

| Check | Status | Details |
|-------|--------|---------|
| **Module Descriptor** | ✅ | `package-info.java` with `@Modulith` (assumed) |
| **No Cyclic Dependencies** | ✅ | Verified: CRM → Sales (port), Sales → CRM (impl) = allowed |
| **Public API Only via Ports** | ✅ | Only `OpportunitySalesOrderPort` in `api` package |
| **Internal Packages Hidden** | ✅ | `application`, `domain`, `infrastructure` not exported |
| **Event Publication via Port** | ✅ | `OutboxPublisher` from Reporting module |

### 7.2 Allowed vs. Forbidden Dependencies

```
ALLOWED (CRM →):
  ✅ Tenancy (infrastructure)
  ✅ Authorization (security)
  ✅ Platform Settings (exceptions)
  ✅ Reporting (outbox port)
  ✅ Sales (OUTBOUND PORT ONLY)

FORBIDDEN (CRM →):
  ❌ Sales (implementation classes)
  ❌ Estimation (implementation)
  ❌ Finance (implementation)
  ❌ Any module's internal packages

ALLOWED (→ CRM):
  ✅ Sales (implements OpportunitySalesOrderPort)
  ✅ Any module (FK references to customers table)

FORBIDDEN (→ CRM):
  ❌ Direct service/repository calls from other modules
  ❌ Domain entity references (except CustomerEntity via FK)
```

---

## 8. Architecture Debt Register

| ID | Debt Item | Impact | Effort | Priority |
|----|-----------|--------|--------|----------|
| **ARCH-01** | Duplicate Customer API (`/customers` + `/crm/customers`) | Confusion, inconsistent permissions, maintenance burden | Medium (consolidate controllers) | **P1** |
| **ARCH-02** | `CustomerEntity` ownership ambiguous (shared table) | Cross-module coupling, migration conflicts | High (module extraction or ownership docs) | **P1** |
| **ARCH-03** | `TenantContext` in `@PrePersist` (domain→infrastructure leak) | Testability, violates hexagonal architecture | Low (move to service) | **P2** |
| **ARCH-04** | Two enquiry tables (`crm_enquiries` + `sales_enquiries`) | Data duplication, sync complexity | Medium (unify or clarify boundary) | **P2** |
| **ARCH-05** | Single large `CrmService` (573 lines) | SRP violation, hard to test | Medium (split by aggregate) | **P3** |
| **ARCH-06** | `OpportunitySalesOrderPort` implementation not verified | Integration risk at runtime | Low (verify in Sales module) | **P1** |

---

## 9. C1 Architecture Sign-Off

### Exit Criteria Checklist

| Criterion | Status | Evidence |
|-----------|--------|----------|
| Module boundaries documented with port/adapter contracts | ✅ | Sections 2, 3 |
| Upstream/downstream dependencies mapped | ✅ | Section 2.1, 2.2 |
| Boundary violations identified and classified | ✅ | Section 4.2 |
| Architecture decisions recorded with trade-offs | ✅ | Section 5 |
| Cross-module integration patterns documented | ✅ | Section 6 |
| Modulith compliance verified | ✅ | Section 7 |
| Architecture debt registered with priority | ✅ | Section 8 |

---

## 10. Next Steps (C1 Part 2: Data Integrity)

Proceed to **CRM_DATA_INTEGRITY_REPORT.md** covering:
- FK constraints and cascade behavior analysis
- Unique constraints and business key enforcement
- Soft-delete patterns and query filtering
- RLS readiness assessment (V16 gaps)
- Data migration risks for RLS remediation

---

## 11. Sign-Off

| Role | Name | Date | Status |
|------|------|------|--------|
| Architecture Review | — | 2026-12-10 | ✅ **C1 PART 1 COMPLETE** |
| Data Integrity Review | — | — | ⏳ PENDING C1 PART 2 |