-- V60: Ensure R6 Transactional Outbox Hardening columns and indexes exist after V58 creates integration_outbox_events
ALTER TABLE integration_outbox_events
    ADD COLUMN IF NOT EXISTS locked_by VARCHAR(128),
    ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS replayed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS replayed_by VARCHAR(128);

CREATE UNIQUE INDEX IF NOT EXISTS uq_integration_outbox_tenant_event
    ON integration_outbox_events (tenant_id, event_id);

CREATE INDEX IF NOT EXISTS ix_integration_outbox_claim
    ON integration_outbox_events (tenant_id, status, next_attempt_at, locked_until, created_at);
