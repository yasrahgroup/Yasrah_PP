-- V24: Multi-Tenant Custom Domain and Deployment URL resolution
-- Supports Platform Admin custom domain/URL assignment per company to eliminate routing conflicts

ALTER TABLE tenants ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255);
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS deployment_url VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS uq_tenants_custom_domain ON tenants (LOWER(custom_domain)) WHERE custom_domain IS NOT NULL;
