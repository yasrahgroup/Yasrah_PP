-- Additive schema hardening; keep prior migrations unchanged for deployed databases.
CREATE UNIQUE INDEX uq_operation_runs_one_in_progress_per_step
    ON operation_runs (routing_step_id)
    WHERE status = 'IN_PROGRESS';

ALTER TABLE routing_steps
    ALTER COLUMN planned_qty TYPE NUMERIC(12, 3)
    USING planned_qty::NUMERIC(12, 3);

ALTER TABLE routing_steps
    ADD CONSTRAINT ck_routing_steps_sequence_positive CHECK (sequence > 0);
