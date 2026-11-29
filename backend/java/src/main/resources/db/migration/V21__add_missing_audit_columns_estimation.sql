-- Add missing audit columns to estimation module tables (created by V15)
-- These tables were created without version, created_at, updated_at, deleted_at columns
-- which are required by the JPA entities for optimistic locking and soft delete

-- estimation_line_items
ALTER TABLE estimation_line_items ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE estimation_line_items ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE estimation_line_items ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE estimation_line_items ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- quotation_versions
ALTER TABLE quotation_versions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE quotation_versions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE quotation_versions ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- cutting_optimization_runs
ALTER TABLE cutting_optimization_runs ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE cutting_optimization_runs ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- raw_material_consumption
ALTER TABLE raw_material_consumption ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE raw_material_consumption ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE raw_material_consumption ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();
ALTER TABLE raw_material_consumption ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

-- cost_templates already has all columns from V15 fix