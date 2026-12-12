-- R6 Transactional Outbox Hardening:
-- Adds worker lease tracking (locked_by, locked_until), dead-letter replay audit fields,
-- tenant-scoped idempotency index, and claiming index for concurrent workers.
-- Guarded in case integration_outbox_events is created later in V58 on fresh databases (completed by V60).

DO $$
BEGIN
    IF to_regclass('public.integration_outbox_events') IS NOT NULL THEN
        ALTER TABLE integration_outbox_events
            ADD COLUMN IF NOT EXISTS locked_by VARCHAR(128),
            ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS replayed_at TIMESTAMPTZ,
            ADD COLUMN IF NOT EXISTS replayed_by VARCHAR(128);

        CREATE UNIQUE INDEX IF NOT EXISTS uq_integration_outbox_tenant_event
            ON integration_outbox_events (tenant_id, event_id);

        CREATE INDEX IF NOT EXISTS ix_integration_outbox_claim
            ON integration_outbox_events (tenant_id, status, next_attempt_at, locked_until, created_at);
    END IF;
END $$;
