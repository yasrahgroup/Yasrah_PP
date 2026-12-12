-- V65: Create missing stock_adjustment_requests table
-- The table was created in V32 but appears to be missing in the database
-- Recreate it with proper schema and RLS

CREATE TABLE IF NOT EXISTS stock_adjustment_requests (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    request_no VARCHAR(64) NOT NULL,
    material_id UUID NOT NULL REFERENCES raw_materials(id) ON DELETE CASCADE,
    location VARCHAR(80) NOT NULL DEFAULT 'MAIN',
    batch_no VARCHAR(80),
    current_qty NUMERIC(12, 3) NOT NULL DEFAULT 0,
    target_qty NUMERIC(12, 3) NOT NULL CHECK (target_qty >= 0),
    delta_qty NUMERIC(12, 3) NOT NULL,
    reason TEXT NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_APPROVAL'
        CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
    requested_by VARCHAR(120) NOT NULL,
    approved_by VARCHAR(120),
    approved_at TIMESTAMPTZ,
    rejection_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_stock_adj_req_tenant_no UNIQUE (tenant_id, request_no)
);

CREATE INDEX IF NOT EXISTS idx_stock_adj_req_tenant_status ON stock_adjustment_requests (tenant_id, status, created_at DESC);

-- Apply fail-closed RLS
DO $$
DECLARE
    tbl TEXT := 'stock_adjustment_requests';
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relname = tbl AND n.nspname = 'public'
    ) THEN
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            tbl
        );
        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()', tbl
        );
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO rls_test_user', tbl);
        RAISE NOTICE 'SUCCESS: Created stock_adjustment_requests with fail-closed RLS';
    END IF;
END $$;