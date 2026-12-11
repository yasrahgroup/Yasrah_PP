-- V54__add_missing_glass_configuration_tables.sql
-- Create all missing glass configuration tables from V37 that weren't applied
-- due to Flyway history corruption from repair command

-- 1. Main configuration table
CREATE TABLE IF NOT EXISTS glass_configurations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    code VARCHAR(60) NOT NULL,
    name VARCHAR(180) NOT NULL,
    description TEXT,
    glazing_type VARCHAR(30) NOT NULL,
    shape VARCHAR(30) NOT NULL DEFAULT 'RECTANGULAR',
    width_mm DECIMAL(10,2) NOT NULL,
    height_mm DECIMAL(10,2) NOT NULL,
    total_thickness_mm DECIMAL(8,2) NOT NULL DEFAULT 0,
    u_value_wm2k DECIMAL(6,3),
    acoustic_db DECIMAL(5,2),
    light_transmission_pct DECIMAL(5,2),
    shgc DECIMAL(5,3),
    tempering_required BOOLEAN NOT NULL DEFAULT false,
    heat_soak_required BOOLEAN NOT NULL DEFAULT false,
    edge_process_type VARCHAR(40) NOT NULL DEFAULT 'ARRIS',
    drilling_count INTEGER NOT NULL DEFAULT 0,
    cutout_count INTEGER NOT NULL DEFAULT 0,
    custom_properties_json TEXT,
    validation_status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    validation_messages_json TEXT,
    bom_json TEXT,
    routing_json TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    approved_by VARCHAR(160),
    approved_at TIMESTAMP WITH TIME ZONE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
    deleted_at TIMESTAMP WITH TIME ZONE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_glass_configurations_tenant_code ON glass_configurations(tenant_id, code);

-- 2. Configuration layers
CREATE TABLE IF NOT EXISTS glass_configuration_layers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    layer_sequence INTEGER NOT NULL CHECK (layer_sequence > 0),
    layer_type VARCHAR(30) NOT NULL,
    material_id UUID,
    glass_type VARCHAR(60),
    thickness_mm DECIMAL(8,2) NOT NULL DEFAULT 0 CHECK (thickness_mm >= 0),
    tint VARCHAR(40),
    coating VARCHAR(60),
    spacer_material VARCHAR(40),
    gas_fill VARCHAR(30),
    interlayer_type VARCHAR(30),
    properties_json TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_glass_config_layer_seq ON glass_configuration_layers(configuration_id, layer_sequence);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_layers_config ON glass_configuration_layers(configuration_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_layers_tenant ON glass_configuration_layers(tenant_id);

-- 3. Edge processing details
CREATE TABLE IF NOT EXISTS glass_configuration_edge_processing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    edge_type VARCHAR(30) NOT NULL,
    edge_width_mm DECIMAL(5,2),
    edge_angle_degrees DECIMAL(5,2),
    polish_level VARCHAR(20),
    arris_removal BOOLEAN NOT NULL DEFAULT true,
    applies_to_layers INTEGER[],
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_glass_configuration_edge_proc_config ON glass_configuration_edge_processing(configuration_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_edge_proc_tenant ON glass_configuration_edge_processing(tenant_id);

-- 4. Drilling and cutout specifications
CREATE TABLE IF NOT EXISTS glass_configuration_drilling_cutouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    item_index INTEGER NOT NULL,
    item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('DRILL_HOLE', 'CUTOUT', 'NOTCH', 'HINGE_PREP', 'HARDWARE_PREP')),
    shape VARCHAR(20) NOT NULL,
    dimensions_mm JSONB NOT NULL,
    position_json JSONB NOT NULL,
    tolerance_mm DECIMAL(4,2) DEFAULT 0.5,
    edge_finish VARCHAR(20),
    applies_to_layer INTEGER NOT NULL,
    hardware_reference VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_glass_configuration_drilling_config ON glass_configuration_drilling_cutouts(configuration_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_drilling_tenant ON glass_configuration_drilling_cutouts(tenant_id);

-- 5. Configuration version history
CREATE TABLE IF NOT EXISTS glass_configuration_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    configuration_snapshot JSONB NOT NULL,
    changed_by UUID NOT NULL,
    change_summary TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_glass_configuration_versions_config_version ON glass_configuration_versions(configuration_id, version_number);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_versions_config ON glass_configuration_versions(configuration_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_versions_tenant ON glass_configuration_versions(tenant_id);

-- 6. Generated BOM items (already created in V53, but ensure it exists)
CREATE TABLE IF NOT EXISTS glass_configuration_bom_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    line_number INTEGER NOT NULL,
    item_type VARCHAR(30) NOT NULL,
    material_code VARCHAR(100),
    description TEXT NOT NULL,
    quantity DECIMAL(10,4) NOT NULL,
    unit_of_measure VARCHAR(20) NOT NULL,
    unit_cost DECIMAL(12,4),
    total_cost DECIMAL(12,4),
    supplier_id UUID,
    lead_time_days INTEGER,
    notes TEXT,
    metadata JSONB,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_glass_configuration_bom_config ON glass_configuration_bom_items(configuration_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_bom_tenant ON glass_configuration_bom_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_bom_version ON glass_configuration_bom_items(configuration_id, version_number);

-- 7. Generated routing steps
CREATE TABLE IF NOT EXISTS glass_configuration_routing_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    step_sequence INTEGER NOT NULL,
    operation_type VARCHAR(50) NOT NULL,
    work_center_type VARCHAR(50),
    estimated_setup_minutes INTEGER DEFAULT 0,
    estimated_cycle_minutes INTEGER DEFAULT 0,
    estimated_run_minutes INTEGER DEFAULT 0,
    requires_operator_skill VARCHAR(100),
    quality_checkpoint BOOLEAN NOT NULL DEFAULT false,
    quality_checkpoint_type VARCHAR(50),
    parameters_json JSONB,
    applies_to_layers INTEGER[],
    dependency_step_ids UUID[],
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_glass_configuration_routing_config ON glass_configuration_routing_steps(configuration_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_routing_tenant ON glass_configuration_routing_steps(tenant_id);
CREATE INDEX IF NOT EXISTS idx_glass_configuration_routing_version ON glass_configuration_routing_steps(configuration_id, version_number);

-- ============================================================
-- ROW LEVEL SECURITY (Fail-Closed Enforcement)
-- ============================================================

DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'glass_configurations',
        'glass_configuration_layers',
        'glass_configuration_edge_processing',
        'glass_configuration_drilling_cutouts',
        'glass_configuration_versions',
        'glass_configuration_bom_items',
        'glass_configuration_routing_steps'
    ]
    LOOP
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_test_user') THEN
            EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON %I TO rls_test_user', tbl);
        END IF;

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

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON TABLE glass_configurations IS 'Core glass product configurations - single/double/triple glazing with full specifications';
COMMENT ON TABLE glass_configuration_layers IS 'Individual glass layers within a configuration (outer, middle, inner)';
COMMENT ON TABLE glass_configuration_edge_processing IS 'Edge processing details (seam, polish, bevel, miter, custom profiles)';
COMMENT ON TABLE glass_configuration_drilling_cutouts IS 'Drilling holes, cutouts, notches, hardware preparations';
COMMENT ON TABLE glass_configuration_versions IS 'Version history for configuration changes with full snapshots';
COMMENT ON TABLE glass_configuration_bom_items IS 'Generated Bill of Materials from configuration';
COMMENT ON TABLE glass_configuration_routing_steps IS 'Generated production routing steps from configuration';