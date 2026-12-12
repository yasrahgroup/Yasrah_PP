-- V66: SECURITY DEFINER helper to resolve a user's tenant_id by user UUID during refresh/logout
-- Allows AuthService.refresh and AuthService.logout to establish the user's PostgreSQL RLS tenant context
-- without weakening users table RLS when TenantFilter leaves tenant_id unset on /api/v1/auth/refresh.
CREATE OR REPLACE FUNCTION resolve_user_tenant_id_by_id(p_user_id UUID) RETURNS UUID
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT tenant_id FROM users WHERE id = p_user_id LIMIT 1
$$;
