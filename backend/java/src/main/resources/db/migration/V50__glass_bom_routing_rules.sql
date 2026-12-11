-- Create missing glass_bom_routing_rules and glass_operation_catalog tables (synced with JPA entities) with fail-closed RLS
CREATE TABLE IF NOT EXISTS glass_bom_routing_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    rule_code VARCHAR(60) NOT NULL,
    rule_name VARCHAR(160) NOT NULL,
    glazing_type VARCHAR(30) NOT NULL DEFAULT 'ALL',
    condition_attribute VARCHAR(80) NOT NULL,
    condition_operator VARCHAR(20) NOT NULL DEFAULT 'EQ',
    condition_value VARCHAR(160),
    target_stage VARCHAR(40),
    operation_code VARCHAR(60),
    bom_component_type VARCHAR(60),
    bom_material_code VARCHAR(60),
    sequence_order INTEGER NOT NULL DEFAULT 10,
    qty_formula VARCHAR(160) NOT NULL DEFAULT '1',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_glass_bom_routing_rules_tenant_code UNIQUE (tenant_id, rule_code)
);

CREATE INDEX IF NOT EXISTS ix_glass_bom_routing_rules_tenant_active
    ON glass_bom_routing_rules (tenant_id, active, glazing_type, sequence_order);

CREATE TABLE IF NOT EXISTS glass_operation_catalog (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    operation_code VARCHAR(60) NOT NULL,
    operation_name VARCHAR(160) NOT NULL,
    stage VARCHAR(40) NOT NULL,
    default_work_center_code VARCHAR(60),
    qty_type VARCHAR(20) NOT NULL DEFAULT 'LITE',
    setup_minutes INTEGER NOT NULL DEFAULT 10,
    run_minutes_per_unit NUMERIC(10, 2) NOT NULL DEFAULT 5.00,
    rate_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    applicable_glazing_types VARCHAR(200),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_glass_op_catalog_tenant_code UNIQUE (tenant_id, operation_code)
);

CREATE INDEX IF NOT EXISTS ix_glass_operation_catalog_tenant_active
    ON glass_operation_catalog (tenant_id, active, stage);

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['glass_bom_routing_rules', 'glass_operation_catalog']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tbl);
        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', tbl);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I USING (
                pg_has_role(current_role, ''platform_super_admin'', ''member'')
                OR (
                    NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NOT NULL
                    AND NULLIF(current_setting(''app.current_tenant_id'', true), '''') ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$''
                    AND tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
                )
            ) WITH CHECK (
                pg_has_role(current_role, ''platform_super_admin'', ''member'')
                OR (
                    NULLIF(current_setting(''app.current_tenant_id'', true), '''') IS NOT NULL
                    AND NULLIF(current_setting(''app.current_tenant_id'', true), '''') ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$''
                    AND tenant_id = NULLIF(current_setting(''app.current_tenant_id'', true), '''')::uuid
                )
            )',
            tbl
        );
        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit_%I ON %I', tbl, tbl);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit_%I AFTER INSERT OR UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            tbl, tbl
        );
    END LOOP;
END $$;
