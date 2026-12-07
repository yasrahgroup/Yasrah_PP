-- Tenant-scoped raw material codes.
-- raw_materials.tenant_id is added by V6; historically code was globally unique
-- which prevents two tenants from owning the same material code.
ALTER TABLE raw_materials DROP CONSTRAINT IF EXISTS raw_materials_code_key;
ALTER TABLE raw_materials DROP CONSTRAINT IF EXISTS uq_raw_materials_tenant_code;
ALTER TABLE raw_materials ADD CONSTRAINT uq_raw_materials_tenant_code UNIQUE (tenant_id, code);
