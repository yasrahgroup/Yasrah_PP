-- V39: Ensure notifications table has tenant_id for RLS enforcement
-- Idempotent: adds column if missing, sets default only for new/empty tables
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'notifications' AND column_name = 'tenant_id') THEN
        ALTER TABLE notifications ADD COLUMN tenant_id UUID;
        -- Set default tenant for existing records (all get the default tenant)
        UPDATE notifications SET tenant_id = '00000000-0000-0000-0000-000000000001' WHERE tenant_id IS NULL;
        -- Grant rls_test_user SELECT access for RLS policies
        GRANT SELECT ON notifications TO rls_test_user;
        -- Add comment
        COMMENT ON COLUMN notifications.tenant_id IS 'Tenant identifier for row-level security enforcement';
    END IF;
END $$;
