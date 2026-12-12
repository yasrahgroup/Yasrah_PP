-- V63: SECURITY DEFINER helper to resolve a user's tenant_id by username during login
-- Allows AuthService.login to establish the user's PostgreSQL RLS tenant context
-- without weakening users table RLS when TenantFilter leaves tenant_id unset on /api/v1/auth/login.
CREATE OR REPLACE FUNCTION resolve_login_user_tenant_id(p_username TEXT) RETURNS UUID
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT tenant_id FROM users WHERE LOWER(username) = LOWER(p_username) LIMIT 1
$$;
