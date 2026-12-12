-- V61: Reconcile glass_remnants columns to match entity (V32 vs V41 mismatch)
-- V41 created glass_remnants with area_sqm but entity expects area_m2 (from V32)
-- Also need to add missing columns from V32 entity that V41 didn't include

DO $$
BEGIN
    -- Rename area_sqm to area_m2 if it exists
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'area_sqm'
    ) THEN
        ALTER TABLE glass_remnants RENAME COLUMN area_sqm TO area_m2;
    END IF;

    -- Add missing columns from V32 entity that V41 missed
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'remnant_code'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN remnant_code VARCHAR(64) NOT NULL DEFAULT '';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'qr_payload'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN qr_payload VARCHAR(255) NOT NULL DEFAULT '';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'parent_material_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN parent_material_id UUID REFERENCES raw_materials(id) ON DELETE SET NULL;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'source_pattern_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN source_pattern_id UUID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'source_job_card_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN source_job_card_id UUID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'source_sheet_index'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN source_sheet_index INTEGER;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'warehouse_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN warehouse_id UUID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'rack_code'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN rack_code VARCHAR(60);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'location'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN location VARCHAR(80) NOT NULL DEFAULT 'REMNANT-ZONE';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'batch_no'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN batch_no VARCHAR(80);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reserved_for_order_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reserved_for_order_id UUID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reserved_for_job_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reserved_for_job_id UUID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reserved_by'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reserved_by VARCHAR(120);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reserved_at'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reserved_at TIMESTAMPTZ;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reused_in_order_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reused_in_order_id UUID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reused_in_job_id'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reused_in_job_id UUID;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reused_area_m2'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reused_area_m2 NUMERIC(12, 4);
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'reused_at'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN reused_at TIMESTAMPTZ;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'scrapped_reason'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN scrapped_reason TEXT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'unit_cost_per_m2'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN unit_cost_per_m2 NUMERIC(12, 4) NOT NULL DEFAULT 0;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'estimated_value'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN estimated_value NUMERIC(14, 2) NOT NULL DEFAULT 0;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'notes'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN notes TEXT;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'created_by'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN created_by VARCHAR(120) NOT NULL DEFAULT 'system';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'created_at'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'glass_remnants' AND column_name = 'updated_at'
    ) THEN
        ALTER TABLE glass_remnants ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
    END IF;

    -- Add unique constraint for remnant_code if not exists
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'uq_glass_remnants_tenant_code' AND table_name = 'glass_remnants'
    ) THEN
        ALTER TABLE glass_remnants ADD CONSTRAINT uq_glass_remnants_tenant_code UNIQUE (tenant_id, remnant_code);
    END IF;

    -- Add status check constraint matching V32
    IF NOT EXISTS (
        SELECT 1 FROM information_schema.table_constraints
        WHERE constraint_name = 'glass_remnants_status_check' AND table_name = 'glass_remnants'
    ) THEN
        ALTER TABLE glass_remnants
        ADD CONSTRAINT glass_remnants_status_check
        CHECK (status IN ('IDENTIFIED', 'REGISTERED', 'RESERVED', 'REUSED', 'SCRAPPED'));
    END IF;

    -- Create missing indexes from V32
    CREATE INDEX IF NOT EXISTS idx_glass_remnants_tenant_status ON glass_remnants (tenant_id, status);
    CREATE INDEX IF NOT EXISTS idx_glass_remnants_tenant_spec ON glass_remnants (tenant_id, glass_type, thickness_mm, status);
    CREATE INDEX IF NOT EXISTS idx_glass_remnants_tenant_rack ON glass_remnants (tenant_id, rack_code);

    RAISE NOTICE 'SUCCESS: Reconciled glass_remnants columns to match entity';
END $$;