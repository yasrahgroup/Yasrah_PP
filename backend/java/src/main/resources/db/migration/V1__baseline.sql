-- Baseline schema matching existing Neon PostgreSQL database (Alembic 0001-0004)
-- Used for fresh database initialization (e.g. Testcontainers / CI).
-- Against existing Neon databases, Flyway baseline-on-migrate marks V1 as applied without modifying existing data.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(80) UNIQUE NOT NULL,
    full_name VARCHAR(160) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('ADMIN','MANAGER','OPERATOR','QC','PACKING','AUDITOR')),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_users_username ON users (username);

CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(180) NOT NULL,
    code VARCHAR(40) UNIQUE,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_customers_code ON customers (code);

CREATE TABLE IF NOT EXISTS projects (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    name VARCHAR(180) NOT NULL,
    code VARCHAR(40),
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now(),
    CONSTRAINT uq_project_customer_name UNIQUE (customer_id, name)
);

CREATE TABLE IF NOT EXISTS products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) UNIQUE NOT NULL,
    name VARCHAR(160) NOT NULL,
    product_type VARCHAR(40) NOT NULL,
    lites_per_unit INTEGER NOT NULL DEFAULT 2,
    routing_stages JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_products_code ON products (code);

CREATE TABLE IF NOT EXISTS work_centers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) UNIQUE NOT NULL,
    name VARCHAR(120) NOT NULL,
    stage VARCHAR(30) NOT NULL CHECK (stage IN ('CUTTING','GRINDING','TEMPERING','ASSEMBLY','QC','PACKING')),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_work_centers_code ON work_centers (code);

CREATE TABLE IF NOT EXISTS production_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_no VARCHAR(40) UNIQUE NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    glass_spec TEXT NOT NULL,
    width_mm NUMERIC(10, 2) NOT NULL CHECK (width_mm > 0),
    height_mm NUMERIC(10, 2) NOT NULL CHECK (height_mm > 0),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    area_m2 NUMERIC(12, 3) NOT NULL CHECK (area_m2 > 0),
    delivery_date DATE NOT NULL,
    drawing_ref VARCHAR(120),
    instructions TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','READY_FOR_JOB_CARD','IN_PRODUCTION','COMPLETED','CANCELLED')),
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_production_orders_order_no ON production_orders (order_no);

CREATE TABLE IF NOT EXISTS job_cards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_no VARCHAR(40) UNIQUE NOT NULL,
    production_order_id UUID UNIQUE NOT NULL REFERENCES production_orders(id) ON DELETE RESTRICT,
    qr_token UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    qr_expires_at TIMESTAMPTZ,
    qr_rotated_at TIMESTAMPTZ,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','IN_PRODUCTION','COMPLETED','LOCKED')),
    created_at TIMESTAMPTZ DEFAULT now(),
    closed_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_job_cards_job_card_no ON job_cards (job_card_no);
CREATE INDEX IF NOT EXISTS ix_job_cards_qr_token ON job_cards (qr_token);
CREATE INDEX IF NOT EXISTS ix_job_cards_qr_expires_at ON job_cards (qr_expires_at);

CREATE TABLE IF NOT EXISTS routing_steps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_card_id UUID NOT NULL REFERENCES job_cards(id) ON DELETE CASCADE,
    sequence INTEGER NOT NULL,
    stage VARCHAR(30) NOT NULL CHECK (stage IN ('CUTTING','GRINDING','TEMPERING','ASSEMBLY','QC','PACKING')),
    work_center_id UUID NOT NULL REFERENCES work_centers(id) ON DELETE RESTRICT,
    planned_qty INTEGER NOT NULL CHECK (planned_qty > 0),
    qty_unit VARCHAR(12) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED','ON_HOLD')),
    CONSTRAINT uq_routing_step_card_sequence UNIQUE (job_card_id, sequence)
);
CREATE INDEX IF NOT EXISTS ix_routing_steps_job_card_id ON routing_steps (job_card_id);

CREATE TABLE IF NOT EXISTS operation_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    routing_step_id UUID NOT NULL REFERENCES routing_steps(id) ON DELETE CASCADE,
    operator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    start_at TIMESTAMPTZ,
    end_at TIMESTAMPTZ,
    completed_qty INTEGER NOT NULL DEFAULT 0 CHECK (completed_qty >= 0),
    rejected_qty INTEGER NOT NULL DEFAULT 0 CHECK (rejected_qty >= 0),
    breakage_qty INTEGER NOT NULL DEFAULT 0 CHECK (breakage_qty >= 0),
    batch_no VARCHAR(80),
    comments TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'NOT_STARTED' CHECK (status IN ('NOT_STARTED','IN_PROGRESS','COMPLETED')),
    CONSTRAINT ck_end_after_start CHECK (end_at IS NULL OR start_at IS NOT NULL),
    CONSTRAINT ck_end_not_before_start CHECK (end_at IS NULL OR end_at >= start_at)
);

CREATE TABLE IF NOT EXISTS scan_events (
    id BIGSERIAL PRIMARY KEY,
    event_uuid UUID UNIQUE NOT NULL DEFAULT gen_random_uuid(),
    job_card_id UUID REFERENCES job_cards(id) ON DELETE SET NULL,
    routing_step_id UUID REFERENCES routing_steps(id) ON DELETE SET NULL,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE SET NULL,
    operator_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(10) NOT NULL CHECK (action IN ('START','CLOSE')),
    scanned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    accepted BOOLEAN NOT NULL,
    reason TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    scan_metadata JSONB NOT NULL DEFAULT '[]'::jsonb
);
CREATE INDEX IF NOT EXISTS ix_scan_job_time ON scan_events (job_card_id, scanned_at);

CREATE TABLE IF NOT EXISTS qc_inspections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    routing_step_id UUID NOT NULL REFERENCES routing_steps(id) ON DELETE CASCADE,
    inspector_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    checked_qty INTEGER NOT NULL CHECK (checked_qty > 0),
    approved_qty INTEGER NOT NULL CHECK (approved_qty >= 0),
    hold_qty INTEGER NOT NULL CHECK (hold_qty >= 0),
    comments TEXT,
    inspected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT ck_qc_totals_match CHECK (approved_qty + hold_qty = checked_qty)
);

CREATE TABLE IF NOT EXISTS rework_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    qc_inspection_id UUID NOT NULL REFERENCES qc_inspections(id) ON DELETE CASCADE,
    reference_no VARCHAR(40) UNIQUE NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    reason TEXT NOT NULL,
    disposition VARCHAR(30) NOT NULL DEFAULT 'REWORK_REQUIRED' CHECK (disposition IN ('REWORK_REQUIRED','SCRAPPED','RELEASED')),
    corrective_action TEXT,
    reinspected_by UUID REFERENCES users(id) ON DELETE SET NULL,
    decision VARCHAR(20) CHECK (decision IN ('RELEASED','REJECTED')),
    comments TEXT,
    released_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS ix_rework_items_reference_no ON rework_items (reference_no);

CREATE TABLE IF NOT EXISTS packing_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    routing_step_id UUID NOT NULL REFERENCES routing_steps(id) ON DELETE CASCADE,
    operator_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    rack_no VARCHAR(40) NOT NULL,
    packed_qty INTEGER NOT NULL CHECK (packed_qty > 0),
    comments TEXT,
    packed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS raw_materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) UNIQUE NOT NULL,
    name VARCHAR(160) NOT NULL,
    material_type VARCHAR(30) NOT NULL,
    unit_of_measure VARCHAR(30) NOT NULL,
    thickness_mm NUMERIC(6, 2),
    width_mm NUMERIC(10, 2),
    height_mm NUMERIC(10, 2),
    color VARCHAR(40),
    specification TEXT,
    min_stock_level NUMERIC(12, 3) NOT NULL DEFAULT 0,
    reorder_level NUMERIC(12, 3) NOT NULL DEFAULT 0,
    reorder_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0,
    unit_cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
    currency VARCHAR(3) NOT NULL DEFAULT 'AED',
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_raw_materials_code ON raw_materials (code);

CREATE TABLE IF NOT EXISTS raw_material_stock (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    material_id UUID NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    location VARCHAR(80) NOT NULL DEFAULT 'MAIN',
    batch_no VARCHAR(40),
    quantity_on_hand NUMERIC(12, 3) NOT NULL DEFAULT 0,
    quantity_reserved NUMERIC(12, 3) NOT NULL DEFAULT 0,
    quantity_available NUMERIC(12, 3) NOT NULL DEFAULT 0,
    unit_cost NUMERIC(12, 4) NOT NULL DEFAULT 0,
    received_at TIMESTAMPTZ DEFAULT now(),
    expiry_date TIMESTAMPTZ,
    CONSTRAINT uq_stock_material_location_batch UNIQUE (material_id, location, batch_no)
);
CREATE INDEX IF NOT EXISTS ix_stock_material_location ON raw_material_stock (material_id, location);

CREATE TABLE IF NOT EXISTS raw_material_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    material_id UUID NOT NULL REFERENCES raw_materials(id) ON DELETE RESTRICT,
    stock_entry_id UUID REFERENCES raw_material_stock(id) ON DELETE SET NULL,
    movement_type VARCHAR(30) NOT NULL,
    quantity NUMERIC(12, 3) NOT NULL,
    unit_cost NUMERIC(12, 4),
    reference_type VARCHAR(40),
    reference_id UUID,
    reference_no VARCHAR(40),
    from_location VARCHAR(80),
    to_location VARCHAR(80),
    performed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_movement_material_date ON raw_material_movements (material_id, created_at);
CREATE INDEX IF NOT EXISTS ix_movement_reference ON raw_material_movements (reference_type, reference_id);

CREATE TABLE IF NOT EXISTS glass_cutting_patterns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(120) NOT NULL,
    description TEXT,
    sheet_width_mm NUMERIC(10, 2) NOT NULL,
    sheet_height_mm NUMERIC(10, 2) NOT NULL,
    sheet_thickness_mm NUMERIC(6, 2) NOT NULL,
    glass_spec TEXT NOT NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT now(),
    updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS glass_cutting_pattern_parts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    pattern_id UUID NOT NULL REFERENCES glass_cutting_patterns(id) ON DELETE CASCADE,
    part_name VARCHAR(80) NOT NULL,
    width_mm NUMERIC(10, 2) NOT NULL,
    height_mm NUMERIC(10, 2) NOT NULL,
    quantity_per_pattern INTEGER NOT NULL DEFAULT 1,
    material_id UUID REFERENCES raw_materials(id) ON DELETE RESTRICT,
    sequence INTEGER NOT NULL DEFAULT 0
);
