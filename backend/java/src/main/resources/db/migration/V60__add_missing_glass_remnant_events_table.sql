-- V60: Add missing glass_remnant_events table
-- This table was created in V32 but not recreated in V41 which replaced glass_remnants

CREATE TABLE IF NOT EXISTS glass_remnant_events (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    remnant_id UUID NOT NULL REFERENCES glass_remnants(id) ON DELETE CASCADE,
    event_type VARCHAR(40) NOT NULL,
    from_status VARCHAR(32),
    to_status VARCHAR(32) NOT NULL,
    actor_username VARCHAR(120) NOT NULL,
    reference_no VARCHAR(80),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_glass_remnant_events_remnant ON glass_remnant_events (tenant_id, remnant_id, created_at DESC);

-- Apply RLS policy
ALTER TABLE public.glass_remnant_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.glass_remnant_events FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON public.glass_remnant_events;

CREATE POLICY tenant_isolation_policy ON public.glass_remnant_events
     USING (rls_tenant_isolation_check(tenant_id))
     WITH CHECK (rls_tenant_isolation_check(tenant_id));

-- Grant to rls_test_user for RLS enforcement
GRANT SELECT, INSERT, UPDATE, DELETE ON glass_remnant_events TO rls_test_user;

-- Add audit trigger
DROP TRIGGER IF EXISTS trg_rls_audit ON glass_remnant_events;
CREATE TRIGGER trg_rls_audit
     AFTER INSERT OR UPDATE OR DELETE ON glass_remnant_events
     FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto();