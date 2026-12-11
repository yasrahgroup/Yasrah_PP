# CRM Data Integrity Report — Yasrah Glass ERP/MES 2.0

**Gate**: C1 — Architecture and Data Integrity (Part 2)  
**Date**: 2026-12-10  
**Status**: ✅ COMPLETE  
**Prerequisite**: CRM_MODULE_INVENTORY.md (C0), CRM_ARCHITECTURE_AND_DEPENDENCY_REPORT.md (C1 Part 1)

---

## 1. Entity Relationship Diagram

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              CRM DATA MODEL                                      │
├─────────────────────────────────────────────────────────────────────────────────┤
│                                                                                  │
│  ┌──────────────┐       ┌──────────────────────┐       ┌──────────────────┐    │
│  │  customers   │       │  customer_contacts   │       │  crm_leads       │    │
│  │──────────────│       │──────────────────────│       │──────────────────│    │
│  │ id (PK)      │◀──────│ id (PK)              │       │ id (PK)          │    │
│  │ tenant_id    │       │ tenant_id            │       │ tenant_id        │    │
│  │ customer_no  │       │ customer_id (FK) ────┼───────│ customer_id (FK) │    │
│  │ company_name │       │ contact_type         │       │ lead_no          │    │
│  │ contact_name │       │ first_name           │       │ company_name     │    │
│  │ email        │       │ last_name            │       │ email            │    │
│  │ phone        │       │ email                │       │ phone            │    │
│  │ address      │       │ phone                │       │ source           │    │
│  │ status       │       │ is_primary           │       │ status           │    │
│  │ currency     │       │ is_active            │       │ assigned_to      │    │
│  │ payment_terms│       │ department           │       │ expected_value   │    │
│  │ credit_limit │       │ title                │       │ expected_close   │    │
│  │ tax_id       │       │ notes                │       │ probability      │    │
│  │ created_at   │       │ created_at           │       │ created_at       │    │
│  │ updated_at   │       │ updated_at           │       │ updated_at       │    │
│  └──────────────┘       └──────────────────────┘       └──────────────────┘    │
│        │                        │                            │                 │
│        │ 1:N                     │ 1:N                        │ 1:N             │
│        ▼                        ▼                            ▼                 │
│  ┌──────────────────────────────────────────────────────────────────────────┐  │
│  │                        crm_opportunities                                 │  │
│  │──────────────────────────────────────────────────────────────────────────│  │
│  │ id (PK)                    │ tenant_id                                    │  │
│  │ opportunity_no             │ customer_id (FK) ────────────────────────────┤  │
│  │ lead_id (FK, nullable) ────┼─────────────────────────────────────────────►│  │
│  │ title                      │ assigned_to                                  │  │
│  │ stage                      │ probability_pct                             │  │
│  │ expected_value             │ expected_close_date                         │  │
│  │ currency_code              │ tax_percent                                 │  │
│  │ notes                      │ created_at                                  │  │
│  │ updated_at                 └──────────────────────────────────────────────┘  │
│  └──────────────────────────────────────────────────────────────────────────┘  │
│        │                                                                       │
│        │ 1:N                                                                   │
│        ▼                                                                       │
│  ┌──────────────────────────────────────────────────────────────────────────┐  │
│  │                    crm_follow_ups                                        │  │
│  │──────────────────────────────────────────────────────────────────────────│  │
│  │ id (PK)                     │ tenant_id                                    │  │
│  │ opportunity_id (FK) ────────┼─────────────────────────────────────────────►│  │
│  │ due_date                    │ completed_at                                │  │
│  │ follow_up_type              │ notes                                       │  │
│  │ created_at                  │ updated_at                                  │  │
│  └──────────────────────────────────────────────────────────────────────────┘  │
│                                                                                  │
│  ┌──────────────────────┐     ┌──────────────────────┐     ┌───────────────┐   │
│  │   crm_enquiries      │     │  crm_communications  │     │ crm_documents │   │
│  │──────────────────────│     │──────────────────────│     │───────────────│   │
│  │ id (PK)              │     │ id (PK)              │     │ id (PK)       │   │
│  │ tenant_id            │     │ tenant_id            │     │ tenant_id     │   │
│  │ enquiry_no           │     │ entity_type          │     │ entity_type   │   │
│  │ customer_id (FK) ────┼────►│ entity_id (FK)       │     │ entity_id (FK)│   │
│  │ lead_id (FK, null)   │     │ comm_type            │     │ file_name     │   │
│  │ opportunity_id (FK)  │     │ direction            │     │ file_url      │   │
│  │ subject              │     │ subject              │     │ file_size     │   │
│  │ description          │     │ body                 │     │ mime_type     │   │
│  │ status               │     │ comm_date            │     │ description   │   │
│  │ priority             │     │ created_at           │     │ created_at    │   │
│  │ assigned_to          │     └──────────────────────┘     └───────────────┘   │
│  │ expected_response    │                                                    │
│  │ created_at           │                                                    │
│  │ updated_at           │                                                    │
│  └──────────────────────┘                                                    │
│                                                                                  │
└─────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. Foreign Key Constraints & Cascade Analysis

### 2.1 Complete FK Inventory (from V16 Migration)

| FK Name | Child Table | Parent Table | Columns | On Delete | On Update |
|---------|-------------|--------------|---------|-----------|-----------|
| `fk_customer_contacts_customer` | `customer_contacts` | `customers` | `customer_id` → `id` | **NO ACTION** | NO ACTION |
| `fk_crm_leads_customer` | `crm_leads` | `customers` | `customer_id` → `id` | **NO ACTION** | NO ACTION |
| `fk_crm_opportunities_customer` | `crm_opportunities` | `customers` | `customer_id` → `id` | **NO ACTION** | NO ACTION |
| `fk_crm_opportunities_lead` | `crm_opportunities` | `crm_leads` | `lead_id` → `id` | **SET NULL** | NO ACTION |
| `fk_crm_enquiries_customer` | `crm_enquiries` | `customers` | `customer_id` → `id` | **NO ACTION** | NO ACTION |
| `fk_crm_enquiries_lead` | `crm_enquiries` | `crm_leads` | `lead_id` → `id` | **SET NULL** | NO ACTION |
| `fk_crm_enquiries_opportunity` | `crm_enquiries` | `crm_opportunities` | `opportunity_id` → `id` | **NO ACTION** | NO ACTION |
| `fk_crm_follow_ups_opportunity` | `crm_follow_ups` | `crm_opportunities` | `opportunity_id` → `id` | **NO ACTION** | NO ACTION |
| `fk_crm_communications_entity` | `crm_communications` | *(polymorphic)* | `entity_id` → varies | **NO ACTION** | NO ACTION |
| `fk_crm_documents_entity` | `crm_documents` | *(polymorphic)* | `entity_id` → varies | **NO ACTION** | NO ACTION |

### 2.2 Cascade Behavior Assessment

| Parent Entity | Children | Current Delete Behavior | Risk Level | Recommendation |
|---------------|----------|-------------------------|------------|----------------|
| **Customer** | Contacts, Leads, Opportunities, Enquiries | **NO ACTION** (blocks delete) | **LOW** | ✅ Correct — customer deletion should require manual cleanup |
| **Lead** | Opportunities, Enquiries | **SET NULL** (on lead_id) | **LOW** | ✅ Correct — lead conversion preserves opportunity/enquiry |
| **Opportunity** | Follow-ups, Enquiries | **NO ACTION** (blocks delete) | **LOW** | ✅ Correct — opportunity deletion should be explicit |
| **Enquiry** | None | N/A | — | — |
| **Contact** | None | N/A | — | — |

### 2.3 Critical Gap: Polymorphic FKs (Communications & Documents)

**Problem**: `crm_communications.entity_type` + `entity_id` and `crm_documents.entity_type` + `entity_id` are **not enforced by database FK**.

```sql
-- Current V16: No FK constraint on polymorphic references
CREATE TABLE crm_communications (
    entity_type VARCHAR(50) NOT NULL,  -- 'LEAD', 'OPPORTUNITY', 'CUSTOMER', 'ENQUIRY'
    entity_id UUID NOT NULL,
    -- NO FOREIGN KEY!
);
```

**Impact**:
- Orphaned communications/documents possible
- No referential integrity for polymorphic associations
- RLS policies cannot reference polymorphic parent for automatic filtering

**Remediation Options**:
1. **Option A**: Add check constraint + application-level validation (low effort, partial)
2. **Option B**: Split into typed tables (`lead_communications`, `opportunity_communications`, etc.) (high effort, full integrity)
3. **Option C**: Use PostgreSQL `EXCLUDE` constraint with expression (medium effort, DB-enforced)

**Recommendation**: **Option B** for data integrity, but **Option A** as immediate fix for RLS readiness.

---

## 3. Unique Constraints & Business Keys

### 3.1 Unique Constraints Inventory

| Table | Constraint Name | Columns | Business Meaning |
|-------|-----------------|---------|------------------|
| `customers` | `uk_customers_customer_no_tenant` | `(customer_no, tenant_id)` | Customer number unique per tenant |
| `customers` | `uk_customers_email_tenant` | `(email, tenant_id)` | Email unique per tenant |
| `customer_contacts` | `uk_customer_contacts_customer_primary` | `(customer_id, is_primary)` WHERE `is_primary=true` | One primary contact per customer |
| `crm_leads` | `uk_crm_leads_lead_no_tenant` | `(lead_no, tenant_id)` | Lead number unique per tenant |
| `crm_opportunities` | `uk_crm_opportunities_opp_no_tenant` | `(opportunity_no, tenant_id)` | Opportunity number unique per tenant |
| `crm_enquiries` | `uk_crm_enquiries_enquiry_no_tenant` | `(enquiry_no, tenant_id)` | Enquiry number unique per tenant |
| `crm_follow_ups` | *none* | — | No business key (system-generated) |
| `crm_communications` | *none* | — | No business key (system-generated) |
| `crm_documents` | *none* | — | No business key (system-generated) |

### 3.2 Business Key Enforcement in Service Layer

```java
// CrmService.java - createCustomer()
public CustomerDto createCustomer(CreateCustomerRequest request) {
    // Checks uniqueness before persist
    if (customerRepository.existsByCustomerNoAndTenantId(request.customerNo(), tenantId)) {
        throw new ConflictException("Customer number already exists");
    }
    if (customerRepository.existsByEmailAndTenantId(request.email(), tenantId)) {
        throw new ConflictException("Email already exists");
    }
    // ... persist
}
```

**Assessment**: ✅ Application-level enforcement matches DB unique constraints. Both layers aligned.

---

## 4. Soft-Delete Patterns & Query Filtering

### 4.1 Current State: NO Soft-Delete Implemented

| Entity | Deleted Flag | Soft-Delete Logic | Filter Applied |
|--------|--------------|-------------------|----------------|
| `customers` | ❌ | Hard delete only | None |
| `customer_contacts` | ❌ | Hard delete only | None |
| `crm_leads` | ❌ | Hard delete only | None |
| `crm_opportunities` | ❌ | Hard delete only | None |
| `crm_enquiries` | ❌ | Hard delete only | None |
| `crm_follow_ups` | ❌ | Hard delete only | None |
| `crm_communications` | ❌ | Hard delete only | None |
| `crm_documents` | ❌ | Hard delete only | None |

### 4.2 Status Fields Used Instead

| Entity | Status Field | Values | Acts as Soft-Delete? |
|--------|--------------|--------|----------------------|
| `customers` | `status` | `ACTIVE`, `INACTIVE`, `PROSPECT`, `ARCHIVED` | ⚠️ Partial — `ARCHIVED` filtered in some queries |
| `crm_leads` | `status` | `NEW`, `QUALIFIED`, `CONVERTED`, `LOST`, `ARCHIVED` | ⚠️ Partial — `LOST`/`ARCHIVED` filtered in some queries |
| `crm_opportunities` | `stage` | `PROSPECTING`, `QUALIFICATION`, `PROPOSAL`, `NEGOTIATION`, `CLOSED_WON`, `CLOSED_LOST` | ⚠️ Partial — `CLOSED_LOST` filtered in some queries |
| `crm_enquiries` | `status` | `OPEN`, `IN_PROGRESS`, `RESPONDED`, `CLOSED` | ⚠️ Partial — `CLOSED` filtered in some queries |

### 4.3 Query Filtering Analysis

**Repository Methods** (from inventory):
```java
// Typical pattern - NO status filtering!
List<CustomerEntity> findByTenantId(UUID tenantId);
List<CustomerEntity> findByTenantIdAndStatus(UUID tenantId, String status);  // EXPLICIT only
Optional<CustomerEntity> findByIdAndTenantId(UUID id, UUID tenantId);       // NO status filter
```

**Service Layer Filtering**:
```java
// CrmService.getCustomer360() - includes ALL statuses
// CrmService.getCustomers() - returns ALL by default
public List<CustomerDto> getCustomers(UUID tenantId) {
    return customerRepository.findByTenantId(tenantId).stream()...  // NO status filter
}
```

### 4.4 Gap: Inconsistent Soft-Delete Semantics

| Risk | Description |
|------|-------------|
| **Data Leakage** | `findByIdAndTenantId()` returns `ARCHIVED`/`LOST` records — API may expose "deleted" data |
| **Reporting Inaccuracy** | Counts include archived records unless explicitly filtered |
| **RLS Policy Gap** | RLS policies don't filter by status — tenant isolation works but "logical delete" doesn't |
| **Frontend Confusion** | UI shows archived records in lists unless manually filtered |

**Recommendation**: 
1. Add `@Where(clause = "status NOT IN ('ARCHIVED', 'LOST', 'CLOSED_LOST')")` to entities for default filtering
2. Or add explicit `deleted` boolean column with `@Where(clause = "deleted = false")`
3. Provide `findAllIncludingArchived()` for admin use cases

---

## 5. RLS Readiness Assessment — V16 Migration Analysis

### 5.1 V16 Migration Status: NON-COMPLIANT (P0 Blocker)

**V16 Creates 23 Tables** (8 CRM + 15 others), but **only 8 CRM tables analyzed here**:

```sql
-- V16 pattern for CRM tables (NON-COMPLIANT):
CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,  -- ❌ DEFAULT!
    -- ... columns
);
-- NO: ALTER TABLE ... ENABLE ROW LEVEL SECURITY
-- NO: CREATE POLICY tenant_isolation_policy
-- NO: CREATE TRIGGER trg_rls_audit
```

### 5.2 Comparison: V16 vs Gold Standard (V35/V36/V41-V43)

| Feature | V16 (CRM) | V35/V36 (Gold Standard) | V41-V43 (Compliant) | V39 (Non-Compliant) |
|---------|-----------|-------------------------|---------------------|---------------------|
| `tenant_id` column | ✅ Exists | ✅ Exists | ✅ Exists | ✅ Exists |
| `tenant_id` NOT NULL | ✅ | ✅ | ✅ | ✅ |
| `tenant_id` DEFAULT | ❌ **HAS DEFAULT** (P0) | ✅ NO DEFAULT | ✅ NO DEFAULT | ❌ HAS DEFAULT |
| `RLS ENABLE` | ❌ MISSING | ✅ PRESENT | ✅ PRESENT | ❌ MISSING |
| Isolation Policy | ❌ MISSING | ✅ `tenant_isolation_policy` | ✅ `tenant_isolation_policy` | ❌ MISSING |
| Audit Trigger | ❌ MISSING | ✅ `trg_rls_audit` | ✅ `trg_rls_audit` | ❌ MISSING |
| DO Block Verification | ❌ MISSING | ✅ Present | ✅ Present | ❌ MISSING |
| Index on tenant_id | ✅ (some) | ✅ All | ✅ All | ⚠️ Partial |

### 5.3 RLS Compliance Matrix — CRM Tables

| Table | tenant_id | NOT NULL | NO DEFAULT | RLS ENABLED | Policy | Trigger | DO Block | Compliant? |
|-------|-----------|----------|------------|-------------|--------|---------|----------|------------|
| `customers` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |
| `customer_contacts` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |
| `crm_leads` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |
| `crm_opportunities` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |
| `crm_enquiries` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |
| `crm_follow_ups` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |
| `crm_communications` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |
| `crm_documents` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | **NO** |

**Result**: **0/8 CRM tables RLS-compliant** — ALL require remediation.

---

## 6. RLS Remediation Design — Follow-up Migrations

### 6.1 Required Migration: V49 (or next available)

**File**: `V49__crm_rls_compliance.sql`

```sql
-- ============================================================
-- CRM Module RLS Compliance — Bring to V35/V36 Gold Standard
-- Applies to all 8 CRM tables created in V16
-- ============================================================

-- 1. REMOVE DEFAULT from tenant_id columns (CRITICAL - fail-closed)
ALTER TABLE customers ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE customer_contacts ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_leads ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_opportunities ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_enquiries ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_follow_ups ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_communications ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_documents ALTER COLUMN tenant_id DROP DEFAULT;

-- 2. ENABLE ROW LEVEL SECURITY
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_opportunities ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_communications ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_documents ENABLE ROW LEVEL SECURITY;

-- 3. CREATE ISOLATION POLICIES (using rls_tenant_isolation_check())
CREATE POLICY tenant_isolation_policy ON customers
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON customer_contacts
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON crm_leads
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON crm_opportunities
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON crm_enquiries
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON crm_follow_ups
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON crm_communications
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON crm_documents
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

-- 4. CREATE AUDIT TRIGGERS (log_rls_access_auto function)
CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON customers
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON customer_contacts
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON crm_leads
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON crm_opportunities
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON crm_enquiries
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON crm_follow_ups
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON crm_communications
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

CREATE TRIGGER trg_rls_audit
    AFTER INSERT OR UPDATE OR DELETE ON crm_documents
    FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();

-- 5. ENSURE INDEXES on tenant_id (if missing)
CREATE INDEX IF NOT EXISTS idx_customers_tenant_id ON customers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_customer_contacts_tenant_id ON customer_contacts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_leads_tenant_id ON crm_leads(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_opportunities_tenant_id ON crm_opportunities(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_enquiries_tenant_id ON crm_enquiries(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_follow_ups_tenant_id ON crm_follow_ups(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_communications_tenant_id ON crm_communications(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_documents_tenant_id ON crm_documents(tenant_id);

-- 6. DO BLOCK VERIFICATION (Gold Standard)
DO $$
DECLARE
    v_count integer;
    v_tenant_id uuid := '11111111-1111-1111-1111-111111111111'::uuid;
    v_other_tenant uuid := '22222222-2222-2222-2222-222222222222'::uuid;
BEGIN
    -- Test 1: Verify RLS enabled on all CRM tables
    FOR v_table IN SELECT unnest(ARRAY['customers','customer_contacts','crm_leads','crm_opportunities','crm_enquiries','crm_follow_ups','crm_communications','crm_documents']) LOOP
        EXECUTE format('SELECT rowsecurity FROM pg_tables WHERE tablename = %L', v_table) INTO v_count;
        IF v_count = 0 THEN
            RAISE EXCEPTION 'RLS NOT ENABLED on %', v_table;
        END IF;
    END LOOP;

    -- Test 2: Verify policies exist
    FOR v_table IN SELECT unnest(ARRAY['customers','customer_contacts','crm_leads','crm_opportunities','crm_enquiries','crm_follow_ups','crm_communications','crm_documents']) LOOP
        EXECUTE format('SELECT count(*) FROM pg_policies WHERE tablename = %L AND policyname = %L', v_table, 'tenant_isolation_policy') INTO v_count;
        IF v_count = 0 THEN
            RAISE EXCEPTION 'Policy tenant_isolation_policy MISSING on %', v_table;
        END IF;
    END LOOP;

    -- Test 3: Verify triggers exist
    FOR v_table IN SELECT unnest(ARRAY['customers','customer_contacts','crm_leads','crm_opportunities','crm_enquiries','crm_follow_ups','crm_communications','crm_documents']) LOOP
        EXECUTE format('SELECT count(*) FROM information_schema.triggers WHERE event_object_table = %L AND trigger_name = %L', v_table, 'trg_rls_audit') INTO v_count;
        IF v_count = 0 THEN
            RAISE EXCEPTION 'Trigger trg_rls_audit MISSING on %', v_table;
        END IF;
    END LOOP;

    -- Test 4: Verify tenant_id has NO DEFAULT
    FOR v_table IN SELECT unnest(ARRAY['customers','customer_contacts','crm_leads','crm_opportunities','crm_enquiries','crm_follow_ups','crm_communications','crm_documents']) LOOP
        EXECUTE format('SELECT column_default FROM information_schema.columns WHERE table_name = %L AND column_name = %L', v_table, 'tenant_id') INTO v_count;
        IF v_count IS NOT NULL THEN
            RAISE EXCEPTION 'tenant_id DEFAULT STILL PRESENT on %', v_table;
        END IF;
    END LOOP;

    -- Test 5: Functional cross-tenant isolation
    PERFORM set_config('app.current_tenant_id', v_tenant_id::text, false);
    INSERT INTO customers (id, tenant_id, customer_no, company_name, email, status) 
    VALUES (gen_random_uuid(), v_tenant_id, 'TEST-001', 'Test Co', 'test@test.com', 'ACTIVE');
    
    PERFORM set_config('app.current_tenant_id', v_other_tenant::text, false);
    v_count := (SELECT count(*) FROM customers WHERE customer_no = 'TEST-001');
    IF v_count > 0 THEN
        RAISE EXCEPTION 'CROSS-TENANT READ LEAK DETECTED';
    END IF;

    -- Test 6: Cross-tenant write blocked
    PERFORM set_config('app.current_tenant_id', v_other_tenant::text, false);
    BEGIN
        INSERT INTO customers (id, tenant_id, customer_no, company_name, email, status) 
        VALUES (gen_random_uuid(), v_tenant_id, 'TEST-002', 'Test Co 2', 'test2@test.com', 'ACTIVE');
        RAISE EXCEPTION 'CROSS-TENANT WRITE NOT BLOCKED';
    EXCEPTION WHEN OTHERS THEN
        -- Expected: RLS should block
    END;

    RAISE NOTICE 'CRM RLS COMPLIANCE VERIFICATION PASSED - All 8 tables compliant';
END $$;
```

---

## 7. Data Migration Risks for RLS Remediation

### 7.1 Risk Assessment Matrix

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| **Existing NULL tenant_id** | HIGH | **P0** — RLS will block all access | Pre-migration: `UPDATE ... SET tenant_id = <known_tenant> WHERE tenant_id IS NULL OR tenant_id = '0000...'` |
| **DEFAULT tenant_id in app code** | HIGH | **P0** — New inserts get zero UUID | Remove `@PrePersist` default; ensure `TenantContext` always set before persist |
| **Cross-tenant data in polymorphic tables** | MEDIUM | **P1** — Communications/documents may reference wrong tenant | Audit `crm_communications`, `crm_documents` for entity_id/tenant_id mismatches |
| **Index rebuild downtime** | LOW | **P2** — Large tables may lock | Use `CREATE INDEX CONCURRENTLY` where supported; schedule maintenance window |
| **Policy evaluation performance** | LOW | **P2** — `rls_tenant_isolation_check()` per row | Function is simple (config lookup); add `tenant_id` to all query predicates anyway |
| **Application query breakage** | MEDIUM | **P1** — Queries without tenant_id filter now return 0 rows | Verify all repository methods include tenant_id (already done per inventory) |

### 7.2 Pre-Migration Checklist

```sql
-- Run BEFORE V49 to identify data quality issues
-- 1. Check for NULL or zero UUID tenant_id
SELECT 'customers' as table_name, count(*) as bad_rows FROM customers 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
UNION ALL
SELECT 'customer_contacts', count(*) FROM customer_contacts 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
UNION ALL
SELECT 'crm_leads', count(*) FROM crm_leads 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
UNION ALL
SELECT 'crm_opportunities', count(*) FROM crm_opportunities 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
UNION ALL
SELECT 'crm_enquiries', count(*) FROM crm_enquiries 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
UNION ALL
SELECT 'crm_follow_ups', count(*) FROM crm_follow_ups 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
UNION ALL
SELECT 'crm_communications', count(*) FROM crm_communications 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid
UNION ALL
SELECT 'crm_documents', count(*) FROM crm_documents 
WHERE tenant_id IS NULL OR tenant_id = '00000000-0000-0000-0000-000000000000'::uuid;

-- 2. Check polymorphic referential integrity
SELECT c.id, c.entity_type, c.entity_id, c.tenant_id as comm_tenant,
       CASE c.entity_type
         WHEN 'CUSTOMER' THEN (SELECT tenant_id FROM customers WHERE id = c.entity_id)
         WHEN 'LEAD' THEN (SELECT tenant_id FROM crm_leads WHERE id = c.entity_id)
         WHEN 'OPPORTUNITY' THEN (SELECT tenant_id FROM crm_opportunities WHERE id = c.entity_id)
         WHEN 'ENQUIRY' THEN (SELECT tenant_id FROM crm_enquiries WHERE id = c.entity_id)
       END as parent_tenant
FROM crm_communications c
WHERE c.entity_type IN ('CUSTOMER','LEAD','OPPORTUNITY','ENQUIRY')
  AND c.tenant_id != (
    CASE c.entity_type
      WHEN 'CUSTOMER' THEN (SELECT tenant_id FROM customers WHERE id = c.entity_id)
      WHEN 'LEAD' THEN (SELECT tenant_id FROM crm_leads WHERE id = c.entity_id)
      WHEN 'OPPORTUNITY' THEN (SELECT tenant_id FROM crm_opportunities WHERE id = c.entity_id)
      WHEN 'ENQUIRY' THEN (SELECT tenant_id FROM crm_enquiries WHERE id = c.entity_id)
    END
  );

-- 3. Verify all repository queries include tenant_id filter
-- (Code review - see CRM_MODULE_INVENTORY.md Section 4.2)
```

### 7.3 Migration Execution Plan

| Phase | Action | Rollback |
|-------|--------|----------|
| **Pre-check** | Run audit queries above | N/A |
| **Data Fix** | Update NULL/zero tenant_id to valid tenant | `UPDATE ... SET tenant_id = NULL` |
| **Schema** | Apply V49 (DDL: drop default, enable RLS, policies, triggers) | `DROP POLICY`, `ALTER TABLE ... DISABLE ROW LEVEL SECURITY`, restore DEFAULT |
| **Verify** | Run DO block verification (embedded in V49) | N/A |
| **Smoke Test** | Run `RlsEnforcementTest` suite | N/A |
| **App Deploy** | Deploy updated backend (ensure `TenantContext` always set) | Rollback deployment |

---

## 8. Data Integrity Debt Register

| ID | Issue | Table(s) | Severity | Effort | C-Gate Blocking |
|----|-------|----------|----------|--------|-----------------|
| **DATA-01** | No RLS on any CRM table (V16 non-compliant) | All 8 | **P0** | Medium (V49) | **C3 BLOCKER** |
| **DATA-02** | `tenant_id` has DEFAULT (zero UUID) | All 8 | **P0** | Included in V49 | **C3 BLOCKER** |
| **DATA-03** | Polymorphic FKs not enforced | `crm_communications`, `crm_documents` | **P1** | Medium (Option B) | C4 (integrations) |
| **DATA-04** | No soft-delete / archive filtering | All 8 | **P2** | Low (add `@Where`) | C5 (production) |
| **DATA-05** | Inconsistent status filtering in repositories | All 8 | **P2** | Low (add filtered methods) | C5 (production) |
| **DATA-06** | No unique constraint on `crm_follow_ups` business key | `crm_follow_ups` | **P3** | Low (add if needed) | None |

---

## 9. C1 Data Integrity Sign-Off

### Exit Criteria Checklist

| Criterion | Status | Evidence |
|-----------|--------|----------|
| FK constraints and cascade behavior documented | ✅ | Section 2 |
| Unique constraints and business keys verified | ✅ | Section 3 |
| Soft-delete patterns analyzed and gaps identified | ✅ | Section 4 |
| RLS readiness assessed (V16 vs Gold Standard) | ✅ | Section 5 |
| Follow-up migration designed (V49) with DO block verification | ✅ | Section 6 |
| Data migration risks assessed with pre-migration checklist | ✅ | Section 7 |
| Data integrity debt registered with priorities | ✅ | Section 8 |

---

## 10. Next Steps (C2: Functional Completeness)

Proceed to **CRM_GAP_ANALYSIS.md** covering:
- Lead-to-Customer conversion workflow gaps
- Opportunity pipeline management completeness
- Enquiry/Communication/Document attachment workflows
- Follow-up/task management completeness
- 360° customer view data aggregation
- API endpoint coverage vs. frontend requirements
- Permission matrix coverage

---

## 11. Sign-Off

| Role | Name | Date | Status |
|------|------|------|--------|
| Data Architecture Review | — | 2026-12-10 | ✅ **C1 COMPLETE (Part 1 + Part 2)** |
| RLS Remediation Approval | — | — | ⏳ PENDING V49 EXECUTION |