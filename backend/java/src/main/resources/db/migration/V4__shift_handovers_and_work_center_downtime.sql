CREATE TABLE IF NOT EXISTS shift_handovers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shift_date DATE NOT NULL,
    shift_name VARCHAR(80) NOT NULL,
    from_shift VARCHAR(80) NOT NULL,
    to_shift VARCHAR(80) NOT NULL,
    work_center_id UUID REFERENCES work_centers(id) ON DELETE SET NULL,
    outgoing_notes TEXT NOT NULL,
    incoming_notes TEXT NOT NULL,
    open_issues TEXT NOT NULL,
    safety_notes TEXT NOT NULL,
    handed_over_by VARCHAR(80) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ix_shift_handovers_date ON shift_handovers (shift_date DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS work_center_downtime (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    work_center_id UUID NOT NULL REFERENCES work_centers(id) ON DELETE RESTRICT,
    reason VARCHAR(200) NOT NULL,
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    notes TEXT,
    resolution_notes TEXT,
    reported_by VARCHAR(80) NOT NULL,
    CONSTRAINT ck_work_center_downtime_end CHECK (ended_at IS NULL OR ended_at >= started_at)
);
CREATE INDEX IF NOT EXISTS ix_work_center_downtime_started ON work_center_downtime (started_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_center_open_downtime
    ON work_center_downtime (work_center_id) WHERE ended_at IS NULL;
