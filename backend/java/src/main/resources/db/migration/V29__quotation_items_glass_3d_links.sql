-- Link quotation line items to Glass 3D Studio configurations/models
ALTER TABLE quotation_items
    ADD COLUMN IF NOT EXISTS glass_3d_configuration_id UUID,
    ADD COLUMN IF NOT EXISTS glass_3d_model_id UUID;

CREATE INDEX IF NOT EXISTS ix_quotation_items_glass_3d_configuration_id
    ON quotation_items(glass_3d_configuration_id);
CREATE INDEX IF NOT EXISTS ix_quotation_items_glass_3d_model_id
    ON quotation_items(glass_3d_model_id);
