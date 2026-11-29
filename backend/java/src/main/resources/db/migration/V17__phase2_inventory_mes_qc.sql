-- Phase 2: 7.7 Inventory & Warehouse, 7.8 Production Planning, 7.9 MES, 7.10 Shop-Floor Devices, 7.11 Quality Management

-- 7.7 Inventory & Warehouse: Expand material_type check if present & add warehouse_racks
ALTER TABLE raw_materials DROP CONSTRAINT IF EXISTS raw_materials_material_type_check;
ALTER TABLE raw_materials ADD CONSTRAINT raw_materials_material_type_check
    CHECK (material_type IN ('GLASS_SHEET', 'PROCESSED_GLASS', 'FINISHED_GOODS', 'ACCESSORIES', 'SPACER', 'SEALANT', 'ALUMINIUM_PROFILES', 'CONSUMABLES', 'GAS', 'DESICCANT', 'CORNER_KEY', 'OTHER'));

CREATE TABLE IF NOT EXISTS warehouse_racks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    warehouse_id UUID REFERENCES warehouses(id) ON DELETE CASCADE,
    rack_code VARCHAR(60) NOT NULL,
    zone VARCHAR(60),
    capacity_qty NUMERIC(12, 2) NOT NULL DEFAULT 0,
    current_qty NUMERIC(12, 2) NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_warehouse_racks_tenant_code UNIQUE (tenant_id, rack_code)
);

-- 7.8 Production Planning & 7.9 MES: Machines & Production Schedules
CREATE TABLE IF NOT EXISTS machines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE SET NULL,
    machine_code VARCHAR(60) NOT NULL,
    name VARCHAR(160) NOT NULL,
    stage VARCHAR(40) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'MAINTENANCE', 'OFFLINE')),
    capacity_per_hour NUMERIC(10, 2) NOT NULL DEFAULT 10.0,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_machines_tenant_code UNIQUE (tenant_id, machine_code)
);

CREATE TABLE IF NOT EXISTS production_schedules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    production_order_id UUID REFERENCES production_orders(id) ON DELETE CASCADE,
    job_card_id UUID REFERENCES job_cards(id) ON DELETE SET NULL,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE SET NULL,
    machine_id UUID REFERENCES machines(id) ON DELETE SET NULL,
    scheduled_start TIMESTAMPTZ NOT NULL,
    scheduled_end TIMESTAMPTZ NOT NULL,
    priority VARCHAR(20) NOT NULL DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'HIGH', 'URGENT')),
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'DELAYED')),
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_production_schedules_tenant ON production_schedules (tenant_id, scheduled_start);

-- 7.10 Shop-floor Terminals
CREATE TABLE IF NOT EXISTS shop_floor_terminals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    terminal_code VARCHAR(60) NOT NULL,
    name VARCHAR(160) NOT NULL,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE SET NULL,
    device_identifier VARCHAR(160),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
    last_seen_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_shop_floor_terminals_tenant_code UNIQUE (tenant_id, terminal_code)
);

-- 7.11 Quality Management: Templates, Defect Categories & Extended QC Inspections
CREATE TABLE IF NOT EXISTS qc_inspection_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    name VARCHAR(160) NOT NULL,
    inspection_type VARCHAR(30) NOT NULL DEFAULT 'IN_PROCESS' CHECK (inspection_type IN ('INCOMING', 'IN_PROCESS', 'FINAL')),
    stage VARCHAR(40),
    checklist_json TEXT,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS qc_defect_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(160) NOT NULL,
    severity VARCHAR(20) NOT NULL DEFAULT 'MAJOR' CHECK (severity IN ('MINOR', 'MAJOR', 'CRITICAL')),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_qc_defect_cat_tenant_code UNIQUE (tenant_id, code)
);

ALTER TABLE qc_inspections ADD COLUMN IF NOT EXISTS inspection_type VARCHAR(30) NOT NULL DEFAULT 'IN_PROCESS';
ALTER TABLE qc_inspections ADD COLUMN IF NOT EXISTS template_id UUID;
ALTER TABLE qc_inspections ADD COLUMN IF NOT EXISTS defect_category_code VARCHAR(40);
ALTER TABLE qc_inspections ADD COLUMN IF NOT EXISTS quality_hold_reason TEXT;
ALTER TABLE qc_inspections ADD COLUMN IF NOT EXISTS scrap_qty INTEGER NOT NULL DEFAULT 0;
ALTER TABLE qc_inspections ADD COLUMN IF NOT EXISTS released_by VARCHAR(160);
ALTER TABLE qc_inspections ADD COLUMN IF NOT EXISTS released_at TIMESTAMPTZ;
