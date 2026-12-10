-- V37__glass_configuration_engine.sql
-- Glass Configuration Engine: Core entities for glass product configuration
-- Flat schema for glass_configurations and glass_configuration_layers (matches Java entities)
-- plus normalized supporting tables for edge processing, drilling/cutouts, versions, BOM and routing.
-- RLS follows the V36 fail-closed pattern (FORCE RLS + tenant_isolation_policy + trg_rls_audit).

-- 1. Main configuration table (matches GlassConfigurationEntity)
CREATE TABLE glass_configurations (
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

-- Unique constraint per tenant
CREATE UNIQUE INDEX uq_glass_configurations_tenant_code ON glass_configurations(tenant_id, code);

-- 2. Configuration layers (flat columns matching GlassConfigurationLayerEntity)
CREATE TABLE glass_configuration_layers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    layer_sequence INTEGER NOT NULL CHECK (layer_sequence > 0),
    layer_type VARCHAR(30) NOT NULL, -- GLASS, SPACER, GAS_CAVITY, INTERLAYER, COATING
    material_id UUID, -- Reference to inventory material
    glass_type VARCHAR(60), -- FLOAT, LOW_IRON, TEMPERED, LAMINATED, COATED, PATTERNED, WIRED
    thickness_mm DECIMAL(8,2) NOT NULL DEFAULT 0 CHECK (thickness_mm >= 0),
    tint VARCHAR(40), -- CLEAR, BRONZE, GRAY, GREEN, BLUE, CUSTOM
    coating VARCHAR(60), -- LOW_E, SOLAR_CONTROL, REFLECTIVE, ...
    spacer_material VARCHAR(40), -- ALUMINUM, STAINLESS_STEEL, WARM_EDGE, SUPER_SPACER, TPS
    gas_fill VARCHAR(30), -- AIR, ARGON, KRYPTON, XENON, MIX
    interlayer_type VARCHAR(30), -- PVB, SGP, EVA, etc.
    properties_json TEXT, -- Additional per-layer properties
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 3. Edge processing details
CREATE TABLE glass_configuration_edge_processing (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    edge_type VARCHAR(30) NOT NULL, -- SEAM, FLAT_POLISH, PENCIL_POLISH, OGEE, BEVEL, MITER, CUSTOM_PROFILE
    edge_width_mm DECIMAL(5,2),
    edge_angle_degrees DECIMAL(5,2), -- For bevel/miter
    polish_level VARCHAR(20), -- INDUSTRIAL, COMMERCIAL, PREMIUM
    arris_removal BOOLEAN NOT NULL DEFAULT true,
    applies_to_layers INTEGER[], -- Which layer indices this applies to (default all)
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 4. Drilling and cutout specifications
CREATE TABLE glass_configuration_drilling_cutouts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    item_index INTEGER NOT NULL,
    item_type VARCHAR(20) NOT NULL CHECK (item_type IN ('DRILL_HOLE', 'CUTOUT', 'NOTCH', 'HINGE_PREP', 'HARDWARE_PREP')),
    shape VARCHAR(20) NOT NULL, -- CIRCLE, RECTANGLE, OVAL, ROUNDED_RECT, CUSTOM
    dimensions_mm JSONB NOT NULL, -- {diameter}, {width, height}, {width, height, radius}, etc.
    position_json JSONB NOT NULL, -- {x_mm, y_mm, reference_corner: 'TL'|'TR'|'BL'|'BR'|'CENTER'}
    tolerance_mm DECIMAL(4,2) DEFAULT 0.5,
    edge_finish VARCHAR(20), -- RAW, POLISHED, COUNTERSUNK
    applies_to_layer INTEGER NOT NULL, -- Which layer this applies to
    hardware_reference VARCHAR(100), -- Hardware model/part number
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 5. Configuration version history (for versioning/traceability)
CREATE TABLE glass_configuration_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    configuration_snapshot JSONB NOT NULL, -- Full flat entity snapshot
    changed_by UUID NOT NULL,
    change_summary TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 6. Generated BOM items (Bill of Materials)
CREATE TABLE glass_configuration_bom_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    line_number INTEGER NOT NULL,
    item_type VARCHAR(30) NOT NULL, -- GLASS_LITE, SPACER, SEALANT, DESICCANT, CORNER_KEY, INTERLAYER, HARDWARE, EDGE_PROCESSING
    material_code VARCHAR(100),
    description TEXT NOT NULL,
    quantity DECIMAL(10,4) NOT NULL,
    unit_of_measure VARCHAR(20) NOT NULL, -- PCS, M, M2, KG, L
    unit_cost DECIMAL(12,4),
    total_cost DECIMAL(12,4),
    supplier_id UUID,
    lead_time_days INTEGER,
    notes TEXT,
    metadata JSONB, -- Additional specs (thickness, dimensions, etc.)
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- 7. Generated routing steps (Production Routing)
CREATE TABLE glass_configuration_routing_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id),
    configuration_id UUID NOT NULL REFERENCES glass_configurations(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    step_sequence INTEGER NOT NULL,
    operation_type VARCHAR(50) NOT NULL, -- CUTTING, EDGE_PROCESSING, DRILLING, WASHING, TEMPERING, LAMINATING, IGU_ASSEMBLY, INSPECTION, PACKING
    work_center_type VARCHAR(50), -- CUTTING_TABLE, EDGE_MACHINE, DRILLING_MACHINE, WASHING_MACHINE, TEMPERING_FURNACE, LAMINATING_LINE, IGU_LINE, QC_STATION, PACKING_STATION
    estimated_setup_minutes INTEGER DEFAULT 0,
    estimated_cycle_minutes INTEGER DEFAULT 0,
    estimated_run_minutes INTEGER DEFAULT 0,
    requires_operator_skill VARCHAR(100),
    quality_checkpoint BOOLEAN NOT NULL DEFAULT false,
    quality_checkpoint_type VARCHAR(50), -- DIMENSIONAL, VISUAL, STRESS_TEST, GAS_ANALYSIS
    parameters_json JSONB, -- Machine-specific parameters
    applies_to_layers INTEGER[], -- Which layers this step applies to
    dependency_step_ids UUID[], -- Steps that must complete first
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Indexes for performance
CREATE INDEX idx_glass_configurations_tenant_id ON glass_configurations(tenant_id);
CREATE INDEX idx_glass_configurations_status ON glass_configurations(tenant_id, status);
CREATE INDEX idx_glass_configurations_glazing_type ON glass_configurations(tenant_id, glazing_type);
CREATE INDEX idx_glass_configurations_approved_at ON glass_configurations(approved_at);
CREATE INDEX idx_glass_configurations_created_at ON glass_configurations(created_at);

CREATE INDEX idx_glass_configuration_layers_config ON glass_configuration_layers(configuration_id);
CREATE INDEX idx_glass_configuration_layers_tenant ON glass_configuration_layers(tenant_id);
CREATE UNIQUE INDEX uq_glass_config_layer_seq ON glass_configuration_layers(configuration_id, layer_sequence);

CREATE INDEX idx_glass_configuration_edge_proc_config ON glass_configuration_edge_processing(configuration_id);
CREATE INDEX idx_glass_configuration_edge_proc_tenant ON glass_configuration_edge_processing(tenant_id);

CREATE INDEX idx_glass_configuration_drilling_config ON glass_configuration_drilling_cutouts(configuration_id);
CREATE INDEX idx_glass_configuration_drilling_tenant ON glass_configuration_drilling_cutouts(tenant_id);

CREATE INDEX idx_glass_configuration_versions_config ON glass_configuration_versions(configuration_id);
CREATE INDEX idx_glass_configuration_versions_tenant ON glass_configuration_versions(tenant_id);
CREATE UNIQUE INDEX uq_glass_configuration_versions_config_version ON glass_configuration_versions(configuration_id, version_number);

CREATE INDEX idx_glass_configuration_bom_config ON glass_configuration_bom_items(configuration_id);
CREATE INDEX idx_glass_configuration_bom_tenant ON glass_configuration_bom_items(tenant_id);
CREATE INDEX idx_glass_configuration_bom_version ON glass_configuration_bom_items(configuration_id, version_number);

CREATE INDEX idx_glass_configuration_routing_config ON glass_configuration_routing_steps(configuration_id);
CREATE INDEX idx_glass_configuration_routing_tenant ON glass_configuration_routing_steps(tenant_id);
CREATE INDEX idx_glass_configuration_routing_version ON glass_configuration_routing_steps(configuration_id, version_number);

-- ============================================================
-- ROW LEVEL SECURITY (V36 Fail-Closed Enforcement)
-- Fail-closed: no tenant context denies access unless the session is a member
-- of the platform_super_admin database role. Explicit USING and WITH CHECK.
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
-- Migration-Time Verification (fail the migration if incomplete)
-- ============================================================

-- Verify all tables have RLS enabled AND forced
DO $$
DECLARE
    tbl TEXT;
    missing_rls TEXT[] := '{}';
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
        IF NOT EXISTS (
            SELECT 1 FROM pg_class c
            JOIN pg_namespace n ON n.oid = c.relnamespace
            WHERE n.nspname = 'public'
              AND c.relname = tbl
              AND c.relrowsecurity = true
              AND c.relforcerowsecurity = true
        ) THEN
            missing_rls := array_append(missing_rls, tbl);
        END IF;
    END LOOP;

    IF array_length(missing_rls, 1) > 0 THEN
        RAISE EXCEPTION 'V37 Migration FAILED: Tables missing enabled+forced RLS: %', array_to_string(missing_rls, ', ');
    END IF;
END $$;

-- Verify all tables have NOT NULL tenant_id
DO $$
DECLARE
    tbl TEXT;
    missing_tenant TEXT[] := '{}';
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
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = tbl
              AND column_name = 'tenant_id'
              AND is_nullable = 'NO'
        ) THEN
            missing_tenant := array_append(missing_tenant, tbl);
        END IF;
    END LOOP;

    IF array_length(missing_tenant, 1) > 0 THEN
        RAISE EXCEPTION 'V37 Migration FAILED: Tables missing NOT NULL tenant_id: %', array_to_string(missing_tenant, ', ');
    END IF;
END $$;

-- Verify all tables have a fail-closed tenant_isolation_policy with WITH CHECK
DO $$
DECLARE
    tbl TEXT;
    missing_policy TEXT[] := '{}';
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
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = tbl
              AND policyname = 'tenant_isolation_policy'
              AND with_check IS NOT NULL
        ) THEN
            missing_policy := array_append(missing_policy, tbl);
        END IF;
    END LOOP;

    IF array_length(missing_policy, 1) > 0 THEN
        RAISE EXCEPTION 'V37 Migration FAILED: Tables missing fail-closed policy with WITH CHECK: %', array_to_string(missing_policy, ', ');
    END IF;
END $$;

-- Verify log_rls_access_auto triggers exist
DO $$
DECLARE
    tbl TEXT;
    missing_trigger TEXT[] := '{}';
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
        IF NOT EXISTS (
            SELECT 1 FROM information_schema.triggers
            WHERE trigger_schema = 'public'
              AND event_object_table = tbl
              AND trigger_name = 'trg_rls_audit'
        ) THEN
            missing_trigger := array_append(missing_trigger, tbl);
        END IF;
    END LOOP;

    IF array_length(missing_trigger, 1) > 0 THEN
        RAISE EXCEPTION 'V37 Migration FAILED: Tables missing trg_rls_audit trigger: %', array_to_string(missing_trigger, ', ');
    END IF;
END $$;

-- ============================================================
-- COMMENTS
-- ============================================================

COMMENT ON TABLE glass_configurations IS 'Core glass product configurations - single/double/triple glazing with full specifications (flat schema for existing entity compatibility)';
COMMENT ON TABLE glass_configuration_layers IS 'Individual glass layers within a configuration (outer, middle, inner) - flat columns matching the Java entity';
COMMENT ON TABLE glass_configuration_edge_processing IS 'Edge processing details (seam, polish, bevel, miter, custom profiles)';
COMMENT ON TABLE glass_configuration_drilling_cutouts IS 'Drilling holes, cutouts, notches, hardware preparations';
COMMENT ON TABLE glass_configuration_versions IS 'Version history for configuration changes with full snapshots';
COMMENT ON TABLE glass_configuration_bom_items IS 'Generated Bill of Materials from configuration';
COMMENT ON TABLE glass_configuration_routing_steps IS 'Generated production routing steps from configuration';

COMMENT ON COLUMN glass_configurations.glazing_type IS 'SINGLE (1 lite), DOUBLE_IGU (2 lites + spacer), TRIPLE_IGU (3 lites + 2 spacers), LAMINATED, IGU';
COMMENT ON COLUMN glass_configuration_layers.coating IS 'Coating designation such as LOW_E, SOLAR_CONTROL, REFLECTIVE';
COMMENT ON COLUMN glass_configuration_layers.properties_json IS 'Additional per-layer properties (JSON-encoded)';
COMMENT ON COLUMN glass_configuration_drilling_cutouts.position_json IS 'Position relative to reference corner: TL, TR, BL, BR, CENTER';
COMMENT ON COLUMN glass_configuration_bom_items.metadata IS 'Additional specifications for the BOM item';
COMMENT ON COLUMN glass_configuration_routing_steps.parameters_json IS 'Machine-specific parameters for the operation';
