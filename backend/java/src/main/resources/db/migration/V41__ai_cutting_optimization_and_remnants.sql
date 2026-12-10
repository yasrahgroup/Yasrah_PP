-- V41: AI Glass Cutting Optimization, Remnants, Machine Exports & Schema-Wide RLS Reconciliation

-- 1. Glass Remnants / Offcut Stock (with @Version optimistic locking)
CREATE TABLE IF NOT EXISTS glass_remnants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    source_material_id UUID REFERENCES raw_materials(id) ON DELETE SET NULL,
    source_run_id UUID REFERENCES cutting_optimization_runs(id) ON DELETE SET NULL,
    remnant_code VARCHAR(80) NOT NULL,
    glass_type VARCHAR(80) NOT NULL,
    thickness_mm NUMERIC(6, 2) NOT NULL CHECK (thickness_mm > 0),
    width_mm NUMERIC(10, 2) NOT NULL CHECK (width_mm > 0),
    height_mm NUMERIC(10, 2) NOT NULL CHECK (height_mm > 0),
    area_sqm NUMERIC(12, 4) NOT NULL DEFAULT 0,
    rack_id UUID REFERENCES warehouse_racks(id) ON DELETE SET NULL,
    location VARCHAR(80) NOT NULL DEFAULT 'REMNANT_RACK',
    status VARCHAR(20) NOT NULL DEFAULT 'AVAILABLE'
        CHECK (status IN ('AVAILABLE', 'RESERVED', 'CONSUMED', 'SCRAPPED')),
    reserved_for_run_id UUID,
    consumed_at TIMESTAMPTZ,
    notes TEXT,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_glass_remnants_tenant_code UNIQUE (tenant_id, remnant_code)
);
CREATE INDEX IF NOT EXISTS ix_glass_remnants_tenant_match
    ON glass_remnants (tenant_id, status, thickness_mm, glass_type);

-- 2. Reconcile V15 cutting_optimization_runs (re-point FK to estimation_records & add AI SPI columns)
ALTER TABLE cutting_optimization_runs
    DROP CONSTRAINT IF EXISTS cutting_optimization_runs_estimation_id_fkey;

DO $$
DECLARE
    fk_name TEXT;
BEGIN
    SELECT tc.constraint_name INTO fk_name
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name
     AND tc.table_schema = kcu.table_schema
    JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name
     AND tc.table_schema = ccu.table_schema
    WHERE tc.table_schema = 'public'
      AND tc.table_name = 'cutting_optimization_runs'
      AND tc.constraint_type = 'FOREIGN KEY'
      AND kcu.column_name = 'estimation_id'
      AND ccu.table_name = 'estimations'
    LIMIT 1;

    IF fk_name IS NOT NULL THEN
        EXECUTE format('ALTER TABLE cutting_optimization_runs DROP CONSTRAINT %I', fk_name);
    END IF;
END $$;

ALTER TABLE cutting_optimization_runs
    ADD CONSTRAINT fk_cutting_opt_runs_estimation_record
    FOREIGN KEY (estimation_id) REFERENCES estimation_records(id) ON DELETE SET NULL;

ALTER TABLE cutting_optimization_runs
    ADD COLUMN IF NOT EXISTS engine_code VARCHAR(60),
    ADD COLUMN IF NOT EXISTS algorithm_version VARCHAR(40),
    ADD COLUMN IF NOT EXISTS multi_order_batch_json TEXT,
    ADD COLUMN IF NOT EXISTS remnants_used_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS remnants_created_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS ix_cutting_opt_runs_tenant
    ON cutting_optimization_runs (tenant_id, status, created_at DESC);

-- 3. Reconcile V15 raw_material_consumption (link remnant_id)
ALTER TABLE raw_material_consumption
    ADD COLUMN IF NOT EXISTS remnant_id UUID REFERENCES glass_remnants(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS ix_material_consumption_tenant
    ON raw_material_consumption (tenant_id, cutting_optimization_run_id);

-- 4. Machine Cutting Exports (DXF / CSV / Optima)
CREATE TABLE IF NOT EXISTS cutting_machine_exports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    run_id UUID NOT NULL REFERENCES cutting_optimization_runs(id) ON DELETE CASCADE,
    format VARCHAR(20) NOT NULL CHECK (format IN ('DXF', 'CSV', 'OPTIMA')),
    file_name VARCHAR(180) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    payload_text TEXT NOT NULL,
    checksum_sha256 VARCHAR(64) NOT NULL,
    exported_by VARCHAR(160),
    exported_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_cutting_machine_exports_tenant_run
    ON cutting_machine_exports (tenant_id, run_id, format);

-- 5. Fail-Closed RLS & Audit Triggers for V41 & Reconciled V15 Tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'cutting_optimization_runs',
        'raw_material_consumption',
        'glass_remnants',
        'cutting_machine_exports'
    ]
    LOOP
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO rls_test_user', tbl);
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
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            tbl
        );
    END LOOP;
END $$;

-- 6. Idempotent Schema-Wide RLS Reconciliation across unhardened V1-V34 tenant-scoped tables
DO $$
DECLARE
    rec RECORD;
BEGIN
    FOR rec IN
        SELECT c.relname AS table_name
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        JOIN pg_attribute a ON a.attrelid = c.oid
        WHERE n.nspname = 'public'
          AND c.relkind = 'r'
          AND a.attname = 'tenant_id'
          AND a.attnotnull = true
          AND NOT a.attisdropped
          AND c.relname NOT IN ('tenants', 'rls_audit_log', 'flyway_schema_history')
    LOOP
        EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO rls_test_user', rec.table_name);
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', rec.table_name);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', rec.table_name);

        EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON %I', rec.table_name);
        EXECUTE format(
            'CREATE POLICY tenant_isolation_policy ON %I
             USING (rls_tenant_isolation_check(tenant_id))
             WITH CHECK (rls_tenant_isolation_check(tenant_id))',
            rec.table_name
        );

        EXECUTE format('DROP TRIGGER IF EXISTS trg_rls_audit ON %I', rec.table_name);
        EXECUTE format(
            'CREATE TRIGGER trg_rls_audit
             AFTER INSERT OR UPDATE OR DELETE ON %I
             FOR EACH ROW EXECUTE FUNCTION log_rls_access_auto()',
            rec.table_name
        );
    END LOOP;
END $$;
