-- Additive webhook outbox and delivery state for external integrations.
CREATE TABLE integration_webhooks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_url VARCHAR(2048) NOT NULL,
    event_types VARCHAR(2000) NOT NULL,
    encrypted_signing_secret TEXT NOT NULL,
    enabled BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_integration_webhooks_enabled ON integration_webhooks (enabled);

CREATE TABLE integration_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    idempotency_key VARCHAR(128) NOT NULL UNIQUE,
    event_type VARCHAR(120) NOT NULL,
    payload TEXT NOT NULL,
    payload_sha256 CHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE webhook_deliveries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES integration_events(id) ON DELETE CASCADE,
    webhook_id UUID NOT NULL REFERENCES integration_webhooks(id) ON DELETE CASCADE,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'DELIVERED', 'FAILED')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    lease_token UUID,
    lease_until TIMESTAMPTZ,
    last_http_status INTEGER,
    last_error VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    delivered_at TIMESTAMPTZ,
    CONSTRAINT uq_webhook_event_delivery UNIQUE (event_id, webhook_id)
);
CREATE INDEX ix_webhook_deliveries_due
    ON webhook_deliveries (status, next_attempt_at, lease_until);
CREATE INDEX ix_webhook_deliveries_event ON webhook_deliveries (event_id, created_at);
