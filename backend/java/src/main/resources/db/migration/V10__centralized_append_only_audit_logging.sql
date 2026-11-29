-- Centralized Append-Only Audit Logging schema evolution.

ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS actor_role VARCHAR(40);
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS company_id UUID;
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS module_name VARCHAR(60);
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS feature_key VARCHAR(120);
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS previous_value TEXT;
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS new_value TEXT;
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS correlation_id VARCHAR(80);
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS reason VARCHAR(500);
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS action_source VARCHAR(40) DEFAULT 'API';
ALTER TABLE security_audit_logs ADD COLUMN IF NOT EXISTS outcome VARCHAR(20) NOT NULL DEFAULT 'SUCCESS';

CREATE INDEX IF NOT EXISTS ix_security_audit_logs_company_created ON security_audit_logs (company_id, created_at DESC);
CREATE INDEX IF NOT EXISTS ix_security_audit_logs_event_type ON security_audit_logs (event_type);

ALTER TABLE feature_config_history ADD COLUMN IF NOT EXISTS changed_by_role VARCHAR(40);
ALTER TABLE feature_config_history ADD COLUMN IF NOT EXISTS module_name VARCHAR(60);
ALTER TABLE feature_config_history ADD COLUMN IF NOT EXISTS correlation_id VARCHAR(80);
ALTER TABLE feature_config_history ADD COLUMN IF NOT EXISTS action_source VARCHAR(40) DEFAULT 'PLATFORM_ADMIN';
ALTER TABLE feature_config_history ADD COLUMN IF NOT EXISTS outcome VARCHAR(20) NOT NULL DEFAULT 'SUCCESS';

-- Enforce append-only immutability at the database layer for PostgreSQL.
CREATE OR REPLACE FUNCTION prevent_audit_mutation()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'Audit log table % is append-only; UPDATE and DELETE are prohibited', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_security_audit_logs_immutable ON security_audit_logs;
CREATE TRIGGER trg_security_audit_logs_immutable
    BEFORE UPDATE OR DELETE ON security_audit_logs
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();

DROP TRIGGER IF EXISTS trg_feature_config_history_immutable ON feature_config_history;
CREATE TRIGGER trg_feature_config_history_immutable
    BEFORE UPDATE OR DELETE ON feature_config_history
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();
