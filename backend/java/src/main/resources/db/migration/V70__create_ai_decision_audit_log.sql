-- V70: AI & Business Intelligence Decision Audit Log with strict fail-closed RLS
CREATE TABLE IF NOT EXISTS ai_decision_audit_log (
    id UUID PRIMARY KEY,
    tenant_id UUID NOT NULL,
    feature_code VARCHAR(40) NOT NULL,
    module_name VARCHAR(60) NOT NULL,
    actor_username VARCHAR(160),
    input_summary TEXT,
    output_summary TEXT,
    confidence_score NUMERIC(5, 4) NOT NULL DEFAULT 0.0000,
    fallback_used BOOLEAN NOT NULL DEFAULT FALSE,
    human_override BOOLEAN NOT NULL DEFAULT FALSE,
    override_reason TEXT,
    override_by VARCHAR(160),
    override_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_decision_audit_tenant_created
    ON ai_decision_audit_log (tenant_id, created_at DESC);

ALTER TABLE ai_decision_audit_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE ai_decision_audit_log FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_policy ON ai_decision_audit_log;
CREATE POLICY tenant_isolation_policy ON ai_decision_audit_log
    USING (rls_tenant_isolation_check(tenant_id))
    WITH CHECK (rls_tenant_isolation_check(tenant_id));
