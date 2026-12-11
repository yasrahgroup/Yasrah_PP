-- ============================================================
-- V49__crm_rls_compliance.sql
-- Yasrah Glass ERP/MES 2.0 — CRM Module RLS Compliance Migration
-- Brings all 8 CRM tables created in V16 to Gold Standard RLS enforcement
-- ============================================================

-- 1. DROP DEFAULT from tenant_id columns (CRITICAL - fail-closed enforcement)
ALTER TABLE customers ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE customer_contacts ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_leads ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_enquiries ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_follow_ups ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_communications ALTER COLUMN tenant_id DROP DEFAULT;
ALTER TABLE crm_documents ALTER COLUMN tenant_id DROP DEFAULT;

-- Note: Check if crm_opportunities exists in V16 or later (V16 created leads, enquiries, follow_ups, communications, documents, contacts, customers)
-- If crm_opportunities exists, drop its default too:
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        EXECUTE 'ALTER TABLE crm_opportunities ALTER COLUMN tenant_id DROP DEFAULT';
    END IF;
END $$;

-- 2. ENABLE ROW LEVEL SECURITY
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE customer_contacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_enquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_follow_ups ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_communications ENABLE ROW LEVEL SECURITY;
ALTER TABLE crm_documents ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        EXECUTE 'ALTER TABLE crm_opportunities ENABLE ROW LEVEL SECURITY';
    END IF;
END $$;

-- 3. CREATE ISOLATION POLICIES (using rls_tenant_isolation_check())
-- Drop existing policies first to make migration idempotent
DROP POLICY IF EXISTS tenant_isolation_policy ON customers;
DROP POLICY IF EXISTS tenant_isolation_policy ON customer_contacts;
DROP POLICY IF EXISTS tenant_isolation_policy ON crm_leads;
DROP POLICY IF EXISTS tenant_isolation_policy ON crm_enquiries;
DROP POLICY IF EXISTS tenant_isolation_policy ON crm_follow_ups;
DROP POLICY IF EXISTS tenant_isolation_policy ON crm_communications;
DROP POLICY IF EXISTS tenant_isolation_policy ON crm_documents;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        EXECUTE 'DROP POLICY IF EXISTS tenant_isolation_policy ON crm_opportunities';
    END IF;
END $$;

CREATE POLICY tenant_isolation_policy ON customers
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON customer_contacts
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));

CREATE POLICY tenant_isolation_policy ON crm_leads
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

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        EXECUTE 'CREATE POLICY tenant_isolation_policy ON crm_opportunities USING (rls_tenant_isolation_check(tenant_id)) WITH CHECK (rls_tenant_isolation_check(tenant_id))';
    END IF;
END $$;

-- 4. CREATE AUDIT TRIGGERS (log_rls_access_auto function)
-- Drop existing triggers first to make migration idempotent
DROP TRIGGER IF EXISTS trg_rls_audit ON customers;
DROP TRIGGER IF EXISTS trg_rls_audit ON customer_contacts;
DROP TRIGGER IF EXISTS trg_rls_audit ON crm_leads;
DROP TRIGGER IF EXISTS trg_rls_audit ON crm_enquiries;
DROP TRIGGER IF EXISTS trg_rls_audit ON crm_follow_ups;
DROP TRIGGER IF EXISTS trg_rls_audit ON crm_communications;
DROP TRIGGER IF EXISTS trg_rls_audit ON crm_documents;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        EXECUTE 'DROP TRIGGER IF EXISTS trg_rls_audit ON crm_opportunities';
    END IF;
END $$;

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

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        EXECUTE 'CREATE TRIGGER trg_rls_audit AFTER INSERT OR UPDATE OR DELETE ON crm_opportunities FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()';
    END IF;
END $$;

-- 5. ENSURE INDEXES on tenant_id
CREATE INDEX IF NOT EXISTS idx_customers_tenant_id ON customers(tenant_id);
CREATE INDEX IF NOT EXISTS idx_customer_contacts_tenant_id ON customer_contacts(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_leads_tenant_id ON crm_leads(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_enquiries_tenant_id ON crm_enquiries(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_follow_ups_tenant_id ON crm_follow_ups(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_communications_tenant_id ON crm_communications(tenant_id);
CREATE INDEX IF NOT EXISTS idx_crm_documents_tenant_id ON crm_documents(tenant_id);

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        EXECUTE 'CREATE INDEX IF NOT EXISTS idx_crm_opportunities_tenant_id ON crm_opportunities(tenant_id)';
    END IF;
END $$;

-- 6. DO BLOCK VERIFICATION (Gold Standard)
DO $$
DECLARE
    v_count integer;
    v_rls_enabled boolean;
    v_table text;
    v_tables text[] := ARRAY['customers','customer_contacts','crm_leads','crm_enquiries','crm_follow_ups','crm_communications','crm_documents'];
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'crm_opportunities') THEN
        v_tables := array_append(v_tables, 'crm_opportunities');
    END IF;

    -- Test 1: Verify RLS enabled
    FOREACH v_table IN ARRAY v_tables LOOP
        SELECT rowsecurity INTO v_rls_enabled FROM pg_tables WHERE tablename = v_table;
        IF NOT v_rls_enabled THEN
            RAISE EXCEPTION 'RLS NOT ENABLED on %', v_table;
        END IF;
    END LOOP;

    -- Test 2: Verify policies exist
    FOREACH v_table IN ARRAY v_tables LOOP
        SELECT count(*) INTO v_count FROM pg_policies WHERE tablename = v_table AND policyname = 'tenant_isolation_policy';
        IF v_count = 0 THEN
            RAISE EXCEPTION 'Policy tenant_isolation_policy MISSING on %', v_table;
        END IF;
    END LOOP;

    -- Test 3: Verify triggers exist
    FOREACH v_table IN ARRAY v_tables LOOP
        SELECT count(*) INTO v_count FROM information_schema.triggers WHERE event_object_table = v_table AND trigger_name = 'trg_rls_audit';
        IF v_count = 0 THEN
            RAISE EXCEPTION 'Trigger trg_rls_audit MISSING on %', v_table;
        END IF;
    END LOOP;

    -- Test 4: Verify tenant_id has NO DEFAULT
    FOREACH v_table IN ARRAY v_tables LOOP
        SELECT count(*) INTO v_count FROM information_schema.columns WHERE table_name = v_table AND column_name = 'tenant_id' AND column_default IS NOT NULL;
        IF v_count > 0 THEN
            RAISE EXCEPTION 'tenant_id DEFAULT STILL PRESENT on %', v_table;
        END IF;
    END LOOP;

    RAISE NOTICE 'CRM RLS COMPLIANCE VERIFICATION PASSED — All CRM tables compliant';
END $$;