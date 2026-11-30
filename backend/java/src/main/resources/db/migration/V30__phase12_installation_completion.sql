-- Phase 12 Completion: Snag resolution workflow & photo evidence & sign-off,
--                      Extended site team roles, Project Handover Checklist,
--                      Site material consumption correlation

-- 7.13a Snag Management: resolution workflow, photo evidence, sign-off
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS assigned_to VARCHAR(120);
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS due_date DATE;
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS verified_by VARCHAR(120);
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS closed_at TIMESTAMPTZ;
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS customer_signoff_by VARCHAR(120);
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS customer_signoff_at TIMESTAMPTZ;
ALTER TABLE project_snags ADD COLUMN IF NOT EXISTS reopened_count INTEGER NOT NULL DEFAULT 0;

ALTER TABLE project_snags DROP CONSTRAINT IF EXISTS project_snags_status_check;
ALTER TABLE project_snags ADD CONSTRAINT project_snags_status_check
    CHECK (status IN ('OPEN', 'IN_PROGRESS', 'RESOLVED', 'VERIFIED', 'CLOSED', 'REOPENED'));

CREATE TABLE IF NOT EXISTS project_snag_photos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    snag_id UUID NOT NULL REFERENCES project_snags(id) ON DELETE CASCADE,
    photo_url TEXT NOT NULL,
    caption VARCHAR(255),
    photo_type VARCHAR(20) NOT NULL DEFAULT 'GENERAL' CHECK (photo_type IN ('BEFORE', 'AFTER', 'DAMAGE', 'GENERAL')),
    uploaded_by VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_project_snag_photos_snag ON project_snag_photos (tenant_id, snag_id);

-- 7.13b Extended Site Team Roles: named members with role assignment
CREATE TABLE IF NOT EXISTS installation_team_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    team_id UUID NOT NULL REFERENCES installation_teams(id) ON DELETE CASCADE,
    full_name VARCHAR(140) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'INSTALLER'
        CHECK (role IN ('SUPERVISOR', 'LEAD_INSTALLER', 'INSTALLER', 'QC_INSPECTOR', 'SAFETY_COORDINATOR')),
    phone VARCHAR(40),
    email VARCHAR(160),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_installation_team_members_team ON installation_team_members (tenant_id, team_id);

-- 7.13c Project Handover Checklist
CREATE TABLE IF NOT EXISTS project_handover_checklists (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    checklist_no VARCHAR(40) NOT NULL,
    title VARCHAR(180) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN ('DRAFT', 'IN_PROGRESS', 'READY_FOR_SIGNOFF', 'SIGNED_OFF', 'CLOSED')),
    handover_date DATE,
    customer_signoff_name VARCHAR(140),
    customer_signoff_at TIMESTAMPTZ,
    pm_signoff_name VARCHAR(140),
    pm_signoff_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_handover_checklists_tenant_no UNIQUE (tenant_id, checklist_no)
);
CREATE INDEX IF NOT EXISTS ix_handover_checklists_project ON project_handover_checklists (tenant_id, project_id);

CREATE TABLE IF NOT EXISTS handover_checklist_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    checklist_id UUID NOT NULL REFERENCES project_handover_checklists(id) ON DELETE CASCADE,
    category VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
    item_name VARCHAR(180) NOT NULL,
    description TEXT,
    required BOOLEAN NOT NULL DEFAULT true,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'WAIVED')),
    completed_by VARCHAR(120),
    completed_at TIMESTAMPTZ,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_handover_checklist_items_checklist ON handover_checklist_items (tenant_id, checklist_id);

-- 7.13d Site Material Consumption Correlation
CREATE TABLE IF NOT EXISTS site_material_consumptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000001' REFERENCES tenants(id) ON DELETE RESTRICT,
    project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    task_id UUID REFERENCES installation_tasks(id) ON DELETE SET NULL,
    raw_material_id UUID REFERENCES raw_materials(id) ON DELETE SET NULL,
    material_name VARCHAR(160) NOT NULL,
    quantity NUMERIC(12, 3) NOT NULL,
    unit VARCHAR(30) NOT NULL DEFAULT 'PCS',
    consumption_date DATE NOT NULL DEFAULT CURRENT_DATE,
    notes TEXT,
    recorded_by VARCHAR(120),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_site_material_consumptions_project ON site_material_consumptions (tenant_id, project_id);
CREATE INDEX IF NOT EXISTS ix_site_material_consumptions_task ON site_material_consumptions (tenant_id, task_id);
