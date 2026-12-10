-- Minimal SECURITY DEFINER helper for JWT authentication filter to resolve an active user's tenant_id
-- when X-Tenant-Id header is spoofed or omitted, so JwtAuthenticationFilter can return 403 on cross-tenant
-- spoofing and load PLATFORM_SUPER_ADMIN (tenant_id IS NULL) without weakening users table RLS.
CREATE OR REPLACE FUNCTION resolve_active_user_tenant_id(p_user_id UUID) RETURNS UUID
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
    SELECT tenant_id FROM users WHERE id = p_user_id AND active = true LIMIT 1
$$;

GRANT EXECUTE ON FUNCTION resolve_active_user_tenant_id(UUID) TO rls_test_user;
