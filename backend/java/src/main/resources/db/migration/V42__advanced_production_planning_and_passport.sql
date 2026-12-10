-- V42: Advanced Production Planning, Shift/Furnace Capacity, Operator Certifications & Digital Glass Passport

-- 1. Shift Calendars
CREATE TABLE IF NOT EXISTS shift_calendars (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE CASCADE,
    shift_name VARCHAR(80) NOT NULL,
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    effective_capacity_minutes INTEGER NOT NULL CHECK (effective_capacity_minutes > 0),
    active_days_mask INTEGER NOT NULL DEFAULT 127 CHECK (active_days_mask BETWEEN 1 AND 127),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_shift_calendars_tenant_wc
    ON shift_calendars (tenant_id, work_center_id, active);

-- 2. Furnace Batch Profiles
CREATE TABLE IF NOT EXISTS furnace_batch_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    machine_id UUID NOT NULL REFERENCES machines(id) ON DELETE CASCADE,
    thermal_profile_code VARCHAR(60) NOT NULL,
    glass_thickness_mm NUMERIC(6, 2) NOT NULL CHECK (glass_thickness_mm > 0),
    target_temp_c NUMERIC(7, 2) NOT NULL,
    cycle_minutes INTEGER NOT NULL CHECK (cycle_minutes > 0),
    max_area_sqm_per_batch NUMERIC(10, 3) NOT NULL CHECK (max_area_sqm_per_batch > 0),
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_furnace_batch_profiles_tenant_machine_code UNIQUE (tenant_id, machine_id, thermal_profile_code)
);
CREATE INDEX IF NOT EXISTS ix_furnace_batch_profiles_tenant
    ON furnace_batch_profiles (tenant_id, machine_id, glass_thickness_mm);

-- 3. Operator Skill Certifications
CREATE TABLE IF NOT EXISTS operator_skill_certifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE SET NULL,
    stage VARCHAR(40) NOT NULL,
    certification_level VARCHAR(30) NOT NULL DEFAULT 'CERTIFIED',
    valid_until DATE,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_operator_skill_certs_tenant_user
    ON operator_skill_certifications (tenant_id, user_id, stage, valid_until);

-- 4. Production Schedule Allocations (Finite-Capacity Slots)
CREATE TABLE IF NOT EXISTS production_schedule_allocations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    job_card_id UUID NOT NULL REFERENCES job_cards(id) ON DELETE CASCADE,
    routing_step_id UUID REFERENCES routing_steps(id) ON DELETE SET NULL,
    machine_id UUID REFERENCES machines(id) ON DELETE SET NULL,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE SET NULL,
    shift_calendar_id UUID REFERENCES shift_calendars(id) ON DELETE SET NULL,
    furnace_batch_id UUID,
    scheduled_start TIMESTAMPTZ NOT NULL,
    scheduled_end TIMESTAMPTZ NOT NULL,
    estimated_minutes INTEGER NOT NULL DEFAULT 60 CHECK (estimated_minutes > 0),
    priority_score INTEGER NOT NULL DEFAULT 50,
    status VARCHAR(30) NOT NULL DEFAULT 'ALLOCATED' CHECK (status IN ('ALLOCATED', 'IN_PROGRESS', 'COMPLETED', 'RESCHEDULED', 'CANCELLED')),
    bottleneck_flagged BOOLEAN NOT NULL DEFAULT false,
    allocated_operator_id UUID,
    allocated_area_sqm NUMERIC(12, 3) NOT NULL DEFAULT 0,
    reschedule_reason TEXT,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_prod_sched_alloc_tenant_window
    ON production_schedule_allocations (tenant_id, work_center_id, scheduled_start, scheduled_end);
CREATE INDEX IF NOT EXISTS ix_prod_sched_alloc_job_card
    ON production_schedule_allocations (tenant_id, job_card_id);
CREATE INDEX IF NOT EXISTS ix_prod_sched_alloc_furnace_batch
    ON production_schedule_allocations (tenant_id, furnace_batch_id);

-- 5. Digital Glass Passports
CREATE TABLE IF NOT EXISTS glass_passports (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    passport_code VARCHAR(80) NOT NULL,
    qr_token UUID NOT NULL,
    production_order_id UUID REFERENCES production_orders(id) ON DELETE SET NULL,
    job_card_id UUID REFERENCES job_cards(id) ON DELETE SET NULL,
    customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    glass_configuration_id UUID,
    raw_material_batch_ref VARCHAR(120),
    furnace_batch_ref VARCHAR(120),
    current_stage VARCHAR(40) NOT NULL DEFAULT 'CUTTING',
    qc_status VARCHAR(30) NOT NULL DEFAULT 'PENDING',
    dispatch_note_id UUID,
    installation_ref VARCHAR(120),
    lite_index INTEGER NOT NULL DEFAULT 1,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_glass_passports_tenant_code UNIQUE (tenant_id, passport_code),
    CONSTRAINT uq_glass_passports_qr_token UNIQUE (qr_token)
);
CREATE INDEX IF NOT EXISTS ix_glass_passports_tenant_order
    ON glass_passports (tenant_id, production_order_id, job_card_id);

-- 6. Digital Glass Passport Events (Append-Only Traceability Timeline)
CREATE TABLE IF NOT EXISTS glass_passport_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE RESTRICT,
    passport_id UUID NOT NULL REFERENCES glass_passports(id) ON DELETE CASCADE,
    event_type VARCHAR(60) NOT NULL,
    stage VARCHAR(40) NOT NULL,
    work_center_id UUID,
    machine_id UUID,
    operator_user_id UUID,
    payload_json TEXT,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_glass_passport_events_tenant_passport
    ON glass_passport_events (tenant_id, passport_id, recorded_at);

-- 7. Fail-Closed RLS & Audit Triggers for all V42 Tables
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'shift_calendars',
        'furnace_batch_profiles',
        'operator_skill_certifications',
        'production_schedule_allocations',
        'glass_passports',
        'glass_passport_events'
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
