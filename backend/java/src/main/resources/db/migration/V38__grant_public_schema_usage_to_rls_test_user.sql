-- Grant USAGE on schema public to rls_test_user (required on PostgreSQL 15+
-- when schema public is owned by a non-superuser such as neondb_owner).
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'rls_test_user') THEN
        GRANT USAGE ON SCHEMA public TO rls_test_user;
    END IF;
END $$;
