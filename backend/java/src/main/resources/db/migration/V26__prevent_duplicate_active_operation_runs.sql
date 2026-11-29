-- Flyway migration V26: Prevent duplicate active operation runs on the same routing step
-- Resolves TR-003 / DEF-003

CREATE UNIQUE INDEX IF NOT EXISTS idx_operation_runs_active_step
ON operation_runs (routing_step_id)
WHERE status = 'IN_PROGRESS';
