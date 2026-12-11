# CRM Module Inventory — Yasrah Glass ERP/MES 2.0

**Gate**: C0 — Discovery and Inventory  
**Date**: 2026-12-10  
**Status**: ✅ COMPLETE  
**Scope**: Independent CRM module audit running alongside G3 remediation

---

## 1. Backend Packages & Structure

```
backend/java/src/main/java/com/project/modules/crm/
├── package-info.java                    # Modulith module descriptor
├── api/
│   ├── package-info.java
│   └── OpportunitySalesOrderPort.java   # Outbound port to Sales module
├── application/
│   ├── dto/
│   │   └── CrmDtos.java                 # All request/response DTOs (record-based)
│   └── service/
│       └── CrmService.java              # Core business logic (573 lines)
├── domain/
│   └── model/
│       ├── CustomerEntity.java          # Customer master data
│       ├── CustomerContactEntity.java   # Customer contacts
│       ├── CrmLeadEntity.java           # Lead pipeline
│       ├── CrmOpportunityEntity.java    # Sales opportunities
│       ├── CrmEnquiryEntity.java        # CRM enquiries (distinct from sales_enquiries)
│       ├── CrmFollowUpEntity.java       # Follow-up scheduling
│       ├── CrmCommunicationEntity.java  # Communication log
│       └── CrmDocumentEntity.java       # Document attachments
├── infrastructure/
│   └── repository/
│       ├── CustomerRepository.java
│       ├── CustomerContactRepository.java
│       ├── CrmLeadRepository.java
│       ├── CrmOpportunityRepository.java
│       ├── CrmEnquiryRepository.java
│       ├── CrmFollowUpRepository.java
│       ├── CrmCommunicationRepository.java
│       └── CrmDocumentRepository.java
└── web/
    └── controller/
        ├── CustomerController.java      # Basic customer CRUD (/api/v1/customers)
        └── CrmController.java           # Full CRM API (/api/v1/crm)
```

---

## 2. Domain Entities (8 Total)

| Entity | Table | Key Fields | Tenant Scoped | RLS | Audit Trigger |
|--------|-------|------------|---------------|-----|---------------|
| **CustomerEntity** | `customers` | id, tenant_id, name, code, classification, industry, trn_number, email, phone, address, credit_limit, payment_terms_days, notes, deleted_at | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |
| **CustomerContactEntity** | `customer_contacts` | id, tenant_id, customer_id, full_name, designation, email, phone, is_primary | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |
| **CrmLeadEntity** | `crm_leads` | id, tenant_id, lead_no, company_name, contact_name, email, phone, source, classification, status, estimated_value, assigned_to, converted_customer_id | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |
| **CrmOpportunityEntity** | `crm_opportunities` | id, tenant_id, opportunity_no, customer_id, lead_id, name, stage, probability, expected_value, expected_close_date, owner_name, project_id, converted_sales_order_id, lost_reason | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |
| **CrmEnquiryEntity** | `crm_enquiries` | id, tenant_id, enquiry_no, customer_id, lead_id, subject, description, priority, status, assigned_to | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |
| **CrmFollowUpEntity** | `crm_follow_ups` | id, tenant_id, customer_id, lead_id, enquiry_id, follow_up_type, scheduled_at, completed_at, status, outcome, notes, created_by | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |
| **CrmCommunicationEntity** | `crm_communications` | id, tenant_id, customer_id, lead_id, channel, direction, subject, summary, logged_by, logged_at | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |
| **CrmDocumentEntity** | `crm_documents` | id, tenant_id, customer_id, document_type, title, file_url, uploaded_by, uploaded_at | ✅ | ❌ (V16 uses DEFAULT tenant_id) | ❌ (V16) |

**Critical Finding**: All 8 CRM tables created in **V16** use `tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001'` — **NOT RLS-compliant**. No `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`, no policies, no audit triggers. This is a **P0 blocker** for C3 (Security & Tenant Isolation).

---

## 3. Repositories (8 Total)

All repositories extend `JpaRepository<Entity, UUID>` and use **tenant-scoped query methods**:

| Repository | Key Methods |
|------------|-------------|
| `CustomerRepository` | `findByTenantIdAndCode`, `findByIdAndTenantId`, `findByTenantIdAndDeletedAtIsNullOrderByNameAsc`, `findByTenantIdAndDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc` |
| `CustomerContactRepository` | `findByTenantIdAndCustomerIdOrderByPrimaryDescFullNameAsc`, `findByIdAndTenantId` |
| `CrmLeadRepository` | `findByTenantIdOrderByCreatedAtDesc`, `findByTenantIdAndStatusOrderByCreatedAtDesc`, `findByIdAndTenantId` |
| `CrmOpportunityRepository` | `findByTenantIdOrderByCreatedAtDesc`, `findByTenantIdAndStageOrderByCreatedAtDesc`, `findByIdAndTenantId` |
| `CrmEnquiryRepository` | `findByTenantIdOrderByCreatedAtDesc`, `findByTenantIdAndCustomerIdOrderByCreatedAtDesc`, `findByIdAndTenantId` |
| `CrmFollowUpRepository` | `findByTenantIdOrderByScheduledAtAsc`, `findByTenantIdAndCustomerIdOrderByScheduledAtDesc`, `findByIdAndTenantId` |
| `CrmCommunicationRepository` | `findByTenantIdOrderByLoggedAtDesc`, `findByTenantIdAndCustomerIdOrderByLoggedAtDesc` |
| `CrmDocumentRepository` | `findByTenantIdAndCustomerIdOrderByUploadedAtDesc`, `findByIdAndTenantId` |

**Pattern**: Every query filters by `tenant_id` — **tenant isolation enforced at repository layer**.

---

## 4. Service Layer — `CrmService` (573 lines)

### Core Responsibilities

| Method Category | Methods | Tenant Context |
|-----------------|---------|----------------|
| **Customers** | `listCustomerProfiles`, `updateCustomer`, `getCustomerHistory`, `toProfile` | `TenantContext.currentOrDefault()` |
| **Contacts** | `addContact`, `deleteContact`, `toContactResponse` | `TenantContext.currentOrDefault()` |
| **Leads** | `listLeads`, `createLead`, `updateLeadStatus`, `toLeadResponse` | `TenantContext.currentOrDefault()` |
| **Lead → Customer** | `convertLeadToCustomer` | `TenantContext.currentOrDefault()` |
| **Opportunities** | `listOpportunities`, `createOpportunity`, `updateOpportunity`, `convertOpportunityToSalesOrder`, `toOpportunityResponse` | `TenantContext.currentOrDefault()` |
| **Enquiries** | `listEnquiries`, `createEnquiry`, `updateEnquiryStatus`, `toEnquiryResponse` | `TenantContext.currentOrDefault()` |
| **Follow-ups** | `listFollowUps`, `createFollowUp`, `completeFollowUp`, `toFollowUpResponse` | `TenantContext.currentOrDefault()` |
| **Communications** | `listCommunications`, `logCommunication`, `toCommunicationResponse` | `TenantContext.currentOrDefault()` |
| **Documents** | `addDocument`, `deleteDocument`, `toDocumentResponse` | `TenantContext.currentOrDefault()` |

### Integration Points

| Dependency | Port/Interface | Purpose |
|------------|----------------|---------|
| **Sales Module** | `OpportunitySalesOrderPort` | Convert won opportunity → sales order (outbound port) |
| **Reporting** | `OutboxPublisher` | Publish `crm.opportunity.converted` event |
| **Platform Settings** | Exceptions | `BusinessRuleException`, `ConflictException`, `ResourceNotFoundException` |
| **Tenancy** | `TenantContext` | ThreadLocal tenant resolution |
| **Security** | `SecurityContextHolder` | Current actor for audit fields |

### Key Business Logic

1. **Lead Conversion** (`convertLeadToCustomer`): Creates `CustomerEntity` + primary `CustomerContactEntity` from lead, marks lead `WON`, links `converted_customer_id`
2. **Opportunity → Sales Order** (`convertOpportunityToSalesOrder`): Delegates to `OpportunitySalesOrderPort`, publishes outbox event `crm.opportunity.converted`, sets opportunity `stage=WON`, `probability=100%`
3. **Validation**: Opportunity stages restricted to `QUALIFICATION, DISCOVERY, PROPOSAL, NEGOTIATION, WON, LOST, CANCELLED`; probability 0-100
4. **Soft Delete**: Customers use `deleted_at` timestamp; queries filter `deletedAt == null`

---

## 5. Controllers (2 Total)

### `CustomerController` — `/api/v1/customers`

| Endpoint | Method | Permission | Purpose |
|----------|--------|------------|---------|
| `/` | POST | `CRM.CUSTOMER.CREATE` / `CRM.CUSTOMER_MANAGEMENT` | Create customer |
| `/` | GET | `CRM.CUSTOMER.VIEW` / `CRM.CUSTOMER_MANAGEMENT` | List customers (search) |
| `/{customerId}` | GET | `CRM.CUSTOMER.VIEW` / `CRM.CUSTOMER_MANAGEMENT` | Get customer |
| `/{customerId}` | DELETE | `CRM.CUSTOMER.DELETE` / `CRM.CUSTOMER_MANAGEMENT` | Soft delete customer |

**Note**: Uses `SyncChangePublisher` for CDC sync events.

### `CrmController` — `/api/v1/crm`

| Endpoint | Method | Permission | Service Method |
|----------|--------|------------|----------------|
| `/customers` | GET | `CRM.CUSTOMER.VIEW` / `CRM.CUSTOMER_MANAGEMENT` | `listCustomerProfiles` |
| `/customers/{customerId}` | PUT | `CRM.CUSTOMER.UPDATE` / `CRM.CUSTOMER_MANAGEMENT` | `updateCustomer` |
| `/customers/{customerId}/history` | GET | `CRM.CUSTOMER.VIEW` / `CRM.CUSTOMER_MANAGEMENT` | `getCustomerHistory` |
| `/customers/{customerId}/contacts` | POST | `CRM.CUSTOMER.UPDATE` / `CRM.CUSTOMER_MANAGEMENT` | `addContact` |
| `/contacts/{contactId}` | DELETE | `CRM.CUSTOMER.UPDATE` / `CRM.CUSTOMER_MANAGEMENT` | `deleteContact` |
| `/leads` | GET | `CRM.CUSTOMER.VIEW` / `CRM.LEAD_MANAGEMENT` | `listLeads` |
| `/leads` | POST | `CRM.CUSTOMER.CREATE` / `CRM.LEAD_MANAGEMENT` | `createLead` |
| `/leads/{leadId}/status` | PATCH | `CRM.CUSTOMER.UPDATE` / `CRM.LEAD_MANAGEMENT` | `updateLeadStatus` |
| `/leads/{leadId}/convert` | POST | `CRM.CUSTOMER.CREATE` / `CRM.LEAD_MANAGEMENT` | `convertLeadToCustomer` |
| `/opportunities` | GET | `CRM.CUSTOMER.VIEW` / `CRM` | `listOpportunities` |
| `/opportunities` | POST | `CRM.CUSTOMER.CREATE` / `CRM` | `createOpportunity` |
| `/opportunities/{opportunityId}` | PUT | `CRM.CUSTOMER.UPDATE` / `CRM` | `updateOpportunity` |
| `/opportunities/{id}/convert-to-sales-order` | POST | `SALES.WRITE` / `SALES` | `convertOpportunityToSalesOrder` |
| `/enquiries` | GET | `CRM.CUSTOMER.VIEW` / `CRM.CUSTOMER_MANAGEMENT` | `listEnquiries` |
| `/enquiries` | POST | `CRM.CUSTOMER.CREATE` / `CRM.CUSTOMER_MANAGEMENT` | `createEnquiry` |
| `/enquiries/{enquiryId}/status` | PATCH | `CRM.CUSTOMER.UPDATE` / `CRM.CUSTOMER_MANAGEMENT` | `updateEnquiryStatus` |
| `/follow-ups` | GET | `CRM.CUSTOMER.VIEW` / `CRM.FOLLOW_UP` | `listFollowUps` |
| `/follow-ups` | POST | `CRM.CUSTOMER.CREATE` / `CRM.FOLLOW_UP` | `createFollowUp` |
| `/follow-ups/{id}/complete` | PATCH | `CRM.CUSTOMER.UPDATE` / `CRM.FOLLOW_UP` | `completeFollowUp` |
| `/communications` | GET | `CRM.CUSTOMER.VIEW` / `CRM.CUSTOMER_MANAGEMENT` | `listCommunications` |
| `/communications` | POST | `CRM.CUSTOMER.CREATE` / `CRM.CUSTOMER_MANAGEMENT` | `logCommunication` |
| `/customers/{customerId}/documents` | POST | `CRM.CUSTOMER.UPDATE` / `CRM.CUSTOMER_MANAGEMENT` | `addDocument` |
| `/documents/{docId}` | DELETE | `CRM.CUSTOMER.DELETE` / `CRM.CUSTOMER_MANAGEMENT` | `deleteDocument` |

---

## 6. DTOs — `CrmDtos.java` (261 lines)

**Request DTOs** (with Jakarta validation):
- `CustomerUpdateRequest` — name, code, classification, industry, trn_number, email, phone, address, credit_limit, payment_terms_days, notes
- `ContactCreateRequest` — full_name, designation, email, phone, primary
- `LeadCreateRequest` — company_name, contact_name, email, phone, source, classification, estimated_value, assigned_to, notes
- `LeadStatusRequest` — status
- `EnquiryCreateRequest` — customer_id, lead_id, subject, description, priority, assigned_to
- `FollowUpCreateRequest` — customer_id, lead_id, enquiry_id, follow_up_type, scheduled_at, notes
- `FollowUpCompleteRequest` — outcome
- `CommunicationCreateRequest` — customer_id, lead_id, channel, direction, subject, summary
- `DocumentCreateRequest` — document_type, title, file_url
- `OpportunityCreateRequest` — customer_id, lead_id, name, stage, probability, expected_value, expected_close_date, owner_name, project_id, notes
- `OpportunityUpdateRequest` — name, stage, probability, expected_value, expected_close_date, owner_name, project_id, lost_reason, notes
- `OpportunityConvertRequest` — currency_code, tax_percent, delivery_date, notes

**Response DTOs** (records):
- `CustomerProfileResponse`, `ContactResponse`, `LeadResponse`, `EnquiryResponse`, `FollowUpResponse`, `CommunicationResponse`, `CrmDocumentResponse`, `OpportunityResponse`, `ConvertedSalesOrderSummary`, `OpportunityConversionResponse`, `CustomerHistoryResponse`

---

## 7. Outbound Port — `OpportunitySalesOrderPort`

```java
interface OpportunitySalesOrderPort {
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

**Implementation**: Expected in Sales module (`sales-orders` package). CRM module declares the port; Sales provides implementation via Spring's `ObjectProvider`.

---

## 8. Frontend — `apps/web/src/modules/crm/`

### `CrmPage.tsx` (403 lines) — Single-page CRM application with 5 tabs:

| Tab | Features |
|-----|----------|
| **Leads** | Create lead form (company, contact, email, phone, classification, est. value), list with convert action |
| **Customers & 360°** | Customer list with selection, 360° view showing contacts, enquiries, communications |
| **Enquiries** | Log enquiry (customer selector, subject, description, priority), list |
| **Follow-ups** | Schedule follow-up (customer, type: CALL/EMAIL/MEETING/SITE_VISIT, datetime, notes), list with complete action |
| **Communications** | Log communication (customer, channel: EMAIL/PHONE/WhatsApp/MEETING, direction, subject, summary), list |

### API Client — `crmApi` in `endpoints.ts`

```typescript
crmApi = {
  listCustomers: (search?) => GET /api/v1/crm/customers
  updateCustomer: (id, data) => PUT /api/v1/crm/customers/{id}
  getCustomerHistory: (id) => GET /api/v1/crm/customers/{id}/history
  addContact: (customerId, data) => POST /api/v1/crm/customers/{customerId}/contacts
  deleteContact: (contactId) => DELETE /api/v1/crm/contacts/{contactId}
  addDocument: (customerId, data) => POST /api/v1/crm/customers/{customerId}/documents
  listLeads: (status?) => GET /api/v1/crm/leads
  createLead: (data) => POST /api/v1/crm/leads
  updateLeadStatus: (id, status) => PATCH /api/v1/crm/leads/{id}/status
  convertLead: (id) => POST /api/v1/crm/leads/{id}/convert
  listEnquiries: () => GET /api/v1/crm/enquiries
  createEnquiry: (data) => POST /api/v1/crm/enquiries
  updateEnquiryStatus: (id, status) => PATCH /api/v1/crm/enquiries/{id}/status
  listFollowUps: () => GET /api/v1/crm/follow-ups
  createFollowUp: (data) => POST /api/v1/crm/follow-ups
  completeFollowUp: (id, outcome) => PATCH /api/v1/crm/follow-ups/{id}/complete
  listCommunications: (customerId?) => GET /api/v1/crm/communications
  logCommunication: (data) => POST /api/v1/crm/communications
}
```

### Routing — `router.tsx`

```tsx
<Route path="crm" element={<PermissionRouteGuard path="/crm"><CrmPage /></PermissionRouteGuard>} />
<Route path="customers" element={<PermissionRouteGuard path="/customers"><CrmPage /></PermissionRouteGuard>} />
```

**Permission**: Both routes require `CRM.CUSTOMER.VIEW` / `CRM.CUSTOMER_MANAGEMENT` via `PermissionRouteGuard`.

---

## 9. Database Migration — V16

**File**: `V16__phase1_crm_sales_survey_estimation.sql` (365 lines)

### CRM Tables Created (8):
1. `customers` — ALTER TABLE adds columns (classification, industry, trn_number, email, phone, address, credit_limit, payment_terms_days, notes)
2. `customer_contacts`
3. `crm_leads`
4. `crm_enquiries`
5. `crm_follow_ups`
6. `crm_communications`
5. `crm_documents`

### **NON-COMPLIANT with RLS Standards**:
- All tables use `tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id)`
- **Missing**: `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`
- **Missing**: `ALTER TABLE ... FORCE ROW LEVEL SECURITY`
- **Missing**: `CREATE POLICY tenant_isolation_policy ... USING (rls_tenant_isolation_check(tenant_id))`
- **Missing**: `CREATE TRIGGER trg_rls_audit ... EXECUTE FUNCTION log_rls_access_auto()`

**Comparison**: V35/V36/V37/V44 migrations use DO block with full RLS + audit trigger pattern. V16 does not.

### Other V16 Content (non-CRM):
- Site Survey tables (`site_surveys`, `site_survey_openings`, `site_survey_attachments`)
- Estimation tables (`tax_configurations`, `estimation_records`, `estimation_record_items`)
- Sales tables (`sales_enquiries`, `quotations`, `quotation_items`, `sales_orders`, `sales_order_amendments`)

**All share the same RLS non-compliance issue**.

---

## 10. Permissions (from `Permission.java`)

### CRM Permissions
| Permission Code | Description |
|-----------------|-------------|
| `CRM.MANAGE` | Full CRM admin |
| `CRM.CUSTOMER.VIEW` | Read customers, leads, opportunities, enquiries, follow-ups, communications |
| `CRM.CUSTOMER.CREATE` | Create customers, leads, opportunities, enquiries, follow-ups, communications |
| `CRM.CUSTOMER.UPDATE` | Update customers, contacts, leads, opportunities, enquiries, follow-ups, documents |
| `CRM.CUSTOMER.DELETE` | Delete customers, contacts, documents |
| `CRM.LEAD_MANAGEMENT` | Lead-specific operations (list, create, status, convert) |
| `CRM.FOLLOW_UP` | Follow-up operations |

### Cross-Module Permissions Used by CRM
| Permission | Used In |
|------------|---------|
| `SALES.WRITE` / `SALES` | `convertOpportunityToSalesOrder` endpoint |
| `COST_INTELLIGENCE.VIEW` | Not directly used by CRM (finance module) |

---

## 11. Events & Outbox

### Published Events
| Event | Trigger | Payload |
|-------|---------|---------|
| `crm.opportunity.converted` | `convertOpportunityToSalesOrder` success | opportunity_id, opportunity_no, sales_order_id, sales_order_no, customer_id, total_amount |

### Consumed Events
| Event | Source | Handler |
|-------|--------|---------|
| None identified | — | CRM is primarily event producer |

### Sync Change Events (via `SyncChangePublisher`)
| Entity | Events |
|--------|--------|
| `customer` | `publishUpsert` on create, `publishDelete` on soft delete |

---

## 12. Tests

### Backend Tests
| Test File | Status |
|-----------|--------|
| `**/crm/**/*Test.java` | ❌ **NONE FOUND** |

**Critical Gap**: Zero backend integration/unit tests for CRM module.

### Frontend Tests
| Test File | Status |
|-----------|--------|
| `apps/web/src/modules/crm/**/*.test.tsx` | ❌ **NONE FOUND** |

**Critical Gap**: Zero frontend component tests for CRM.

---

## 13. Module Dependencies

### Upstream (CRM depends on these)
| Module | Dependency Type | Details |
|--------|-----------------|---------|
| **Tenancy** | Infrastructure | `TenantContext`, `TenantAwareDataSourceProxy` |
| **Authorization** | Security | `@PreAuthorize` with `Permission` enum, `RbacPermissionEngine` |
| **Platform Settings** | Exceptions | `BusinessRuleException`, `ConflictException`, `ResourceNotFoundException` |
| **Reporting** | Events | `OutboxPublisher` for `crm.opportunity.converted` |
| **Sales (Port)** | Outbound Port | `OpportunitySalesOrderPort` — CRM declares, Sales implements |
| **Sync/CDC** | Infrastructure | `SyncChangePublisher` for customer changes |

### Downstream (These depend on CRM)
| Module | Dependency Type | Details |
|--------|-----------------|---------|
| **Sales Management** | Inbound Port | Implements `OpportunitySalesOrderPort` for opportunity → sales order |
| **Site Survey** | Reference | `customer_id` FK to `customers` |
| **Estimation** | Reference | `customer_id` FK to `customers` |
| **Projects** | Reference | `customer_id` FK to `customers` (via estimation/survey) |
| **Finance/Invoicing** | Reference | Customer master for AR aging, invoices |
| **Dealer Portal** | Potential | Customer data exposure via API (not yet implemented) |
| **Document Management** | Reference | `crm_documents` could integrate with centralized `document_attachments` (V44) |

---

## 14. Gaps & Remediation Backlog (C0 Findings)

| ID | Category | Finding | Severity | Gate Blocker |
|----|----------|---------|----------|--------------|
| **C0-01** | **RLS** | V16 migration: 8 CRM tables + 15 other tables missing RLS ENABLE, policies, audit triggers | **P0** | **C3** |
| **C0-02** | **RLS** | V16 uses `DEFAULT '00000000-0000-0000-0000-000000000001'` instead of `TenantContext` — fail-open risk | **P0** | **C3** |
| **C0-03** | **Testing** | Zero backend tests for CRM service, repositories, controllers | **P1** | **C5** |
| **C0-04** | **Testing** | Zero frontend tests for CrmPage components | **P1** | **C5** |
| **C0-05** | **Architecture** | Duplicate customer master: `CustomerController` (`/api/v1/customers`) vs `CrmController` (`/api/v1/crm/customers`) | **P1** | **C1** |
| **C0-06** | **Architecture** | `crm_enquiries` vs `sales_enquiries` — two separate enquiry tables, potential confusion | **P2** | **C1** |
| **C0-07** | **Integration** | `OpportunitySalesOrderPort` implementation not verified in Sales module | **P1** | **C4** |
| **C0-08** | **Data Integrity** | No unique constraint on `crm_leads.lead_no` per tenant (only `uq_crm_leads_tenant_no` exists — OK) | — | — |
| **C0-09** | **Data Integrity** | `crm_documents.customer_id` NOT NULL but no FK cascade delete verification | **P2** | **C2** |
| **C0-10** | **Documentation** | No API documentation (OpenAPI/Swagger) for CRM endpoints | **P2** | **C5** |

---

## 15. C0 → C5 Gate Mapping

| Gate | Focus | Key Deliverables | Status |
|------|-------|------------------|--------|
| **C0** | Discovery & Inventory | `CRM_MODULE_INVENTORY.md` (this doc) | ✅ **COMPLETE** |
| **C1** | Architecture & Data Integrity | `CRM_ARCHITECTURE_AND_DEPENDENCY_REPORT.md`, `CRM_DATA_INTEGRITY_REPORT.md` | 🔄 NEXT |
| **C2** | Functional Completeness | `CRM_GAP_ANALYSIS.md` | ⏳ |
| **C3** | Security & Tenant Isolation | `CRM_SECURITY_AND_RLS_AUDIT.md` | ⏳ |
| **C4** | Integrations & E2E Workflows | `CRM_E2E_WORKFLOW_REPORT.md` | ⏳ |
| **C5** | Performance & Production Readiness | `CRM_TEST_EVIDENCE.md`, `CRM_REMEDIATION_BACKLOG.md`, `CRM_PRODUCTION_READINESS_REPORT.md` | ⏳ |

---

## 16. Immediate Next Steps (C1)

1. **Architecture Report**: Document CRM module boundaries, port/adapter pattern usage, duplicate customer API issue
2. **Data Integrity Report**: Analyze FK constraints, cascades, unique constraints, soft-delete patterns across 8 entities
3. **RLS Remediation Plan**: Design V49+ follow-up migrations to bring V16 tables to V35/V44 gold standard
4. **Test Strategy**: Define Testcontainers PostgreSQL 16 integration test scope for CRM

---

## 17. Sign-Off

| Role | Name | Date | Status |
|------|------|------|--------|
| Project Execution Lead | — | 2026-12-10 | ✅ **C0 COMPLETE** |
| Architecture Review | — | — | ⏳ PENDING C1 |

---

**Next Gate**: **C1 — Architecture and Data Integrity**  
**Entry Criteria**: This inventory complete ✅  
**Exit Criteria**: Architecture report + Data integrity report with remediation plan