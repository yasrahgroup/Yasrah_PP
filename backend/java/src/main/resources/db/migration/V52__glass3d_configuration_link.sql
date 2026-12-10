-- Add missing glass_configuration_id column to glass_3d_configurations (synced with Glass3dConfigurationEntity)
ALTER TABLE glass_3d_configurations
    ADD COLUMN IF NOT EXISTS glass_configuration_id UUID;

CREATE INDEX IF NOT EXISTS ix_glass_3d_configurations_glass_config
    ON glass_3d_configurations (glass_configuration_id)
    WHERE glass_configuration_id IS NOT NULL;
