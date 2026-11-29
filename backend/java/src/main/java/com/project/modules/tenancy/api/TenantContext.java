package com.project.modules.tenancy.api;

import java.util.UUID;

/**
 * Thread-scoped tenant context for shared-schema multi-tenancy.
 */
public final class TenantContext {

    public static final UUID DEFAULT_TENANT_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final ThreadLocal<UUID> CURRENT_TENANT = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void setTenantId(UUID tenantId) {
        if (tenantId == null) {
            CURRENT_TENANT.remove();
        } else {
            CURRENT_TENANT.set(tenantId);
        }
    }

    public static UUID getTenantId() {
        return CURRENT_TENANT.get();
    }

    public static UUID currentOrDefault() {
        UUID current = CURRENT_TENANT.get();
        return current != null ? current : DEFAULT_TENANT_ID;
    }

    public static UUID requireTenantId() {
        UUID current = CURRENT_TENANT.get();
        if (current == null) {
            throw new IllegalStateException("Tenant context is required but not set");
        }
        return current;
    }

    public static String tenantCacheKey(String namespace, String key) {
        return "tenant:" + currentOrDefault() + ":" + namespace + ":" + key;
    }

    public static void clear() {
        CURRENT_TENANT.remove();
    }
}
