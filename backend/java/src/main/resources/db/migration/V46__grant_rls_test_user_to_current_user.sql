-- Grant rls_test_user to the migration/application user so non-superuser roles
-- with BYPASSRLS (e.g. Neon's neondb_owner) can execute SET ROLE rls_test_user.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_test_user') THEN
        EXECUTE format('GRANT rls_test_user TO %I', current_user);
    END IF;
END $$;
