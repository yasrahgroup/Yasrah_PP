package com.project.modules.security.application.service;

import com.project.modules.tenancy.api.TenantContext;
import com.project.modules.tenancy.domain.model.TenantEntity;
import com.project.modules.tenancy.infrastructure.repository.TenantRepository;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/**
 * Dedicated authentication-facing boundary for tenant context resolution and tenant login eligibility.
 *
 * Isolates {@link AuthService} from unrelated tenancy-module failures while preserving strict
 * multi-tenant isolation and fail-closed rejection for SUSPENDED / DEACTIVATED tenants.
 */
@Component
public class AuthTenantResolver {

    private static final Logger log = LoggerFactory.getLogger(AuthTenantResolver.class);

    private final TenantRepository tenantRepository;
    private final EntityManager entityManager;

    @Autowired
    public AuthTenantResolver(
            ObjectProvider<TenantRepository> tenantRepositoryProvider,
            EntityManager entityManager
    ) {
        this(tenantRepositoryProvider != null ? tenantRepositoryProvider.getIfAvailable() : null, entityManager);
    }

    public AuthTenantResolver(TenantRepository tenantRepository, EntityManager entityManager) {
        this.tenantRepository = tenantRepository;
        this.entityManager = entityManager;
    }

    /**
     * Resolves and binds the PostgreSQL RLS tenant context for a username during login
     * when {@link TenantContext} is not already set.
     */
    public UUID resolveAndBindForUsername(String username) {
        UUID existing = TenantContext.getTenantId();
        if (existing != null || username == null || username.isBlank() || entityManager == null) {
            return existing;
        }
        try {
            Object rawTid = entityManager
                    .createNativeQuery("SELECT resolve_login_user_tenant_id(:uname)")
                    .setParameter("uname", username)
                    .getSingleResult();
            return bindResolvedTenant(rawTid);
        } catch (RuntimeException ex) {
            log.warn("Tenant lookup by username degraded during login for '{}': {}", username, ex.getMessage());
            return null;
        }
    }

    /**
     * Resolves and binds the PostgreSQL RLS tenant context for a user UUID during refresh/logout
     * when {@link TenantContext} is not already set.
     */
    public UUID resolveAndBindForUserId(UUID userId) {
        UUID existing = TenantContext.getTenantId();
        if (existing != null || userId == null || entityManager == null) {
            return existing;
        }
        try {
            Object rawTid = entityManager
                    .createNativeQuery("SELECT resolve_user_tenant_id_by_id(:uid)")
                    .setParameter("uid", userId)
                    .getSingleResult();
            return bindResolvedTenant(rawTid);
        } catch (RuntimeException ex) {
            log.warn("Tenant lookup by userId degraded during auth flow for {}: {}", userId, ex.getMessage());
            return null;
        }
    }

    /**
     * Returns the tenant's status (e.g. ACTIVE, TRIAL, SUSPENDED, DEACTIVATED), or null if
     * the tenant record is not found. Falls back to a parameterized direct read if
     * {@link TenantRepository} is unavailable so authentication remains independent of
     * tenancy-module JPA bean failures while still blocking SUSPENDED/DEACTIVATED tenants.
     */
    public String resolveTenantStatus(UUID tenantId) {
        if (tenantId == null) {
            return null;
        }
        if (tenantRepository != null) {
            try {
                TenantEntity tenant = tenantRepository.findById(tenantId).orElse(null);
                return tenant != null ? tenant.getStatus() : null;
            } catch (RuntimeException ex) {
                log.warn("TenantRepository lookup failed for tenant {}; attempting isolated SQL fallback: {}",
                        tenantId, ex.getMessage());
            }
        }
        if (entityManager != null) {
            try {
                List<?> rows = entityManager
                        .createNativeQuery("SELECT status FROM tenants WHERE id = :tid")
                        .setParameter("tid", tenantId)
                        .getResultList();
                if (!rows.isEmpty() && rows.get(0) != null) {
                    return rows.get(0).toString();
                }
            } catch (RuntimeException ex) {
                log.warn("Isolated tenant status fallback failed for tenant {}: {}", tenantId, ex.getMessage());
            }
        }
        return null;
    }

    private UUID bindResolvedTenant(Object rawTid) {
        if (rawTid == null) {
            return null;
        }
        UUID resolvedTid;
        if (rawTid instanceof UUID u) {
            resolvedTid = u;
        } else if (rawTid instanceof byte[] bytes && bytes.length == 16) {
            java.nio.ByteBuffer bb = java.nio.ByteBuffer.wrap(bytes);
            resolvedTid = new UUID(bb.getLong(), bb.getLong());
        } else {
            resolvedTid = UUID.fromString(rawTid.toString());
        }
        TenantContext.setTenantId(resolvedTid);
        entityManager.createNativeQuery("SELECT set_config('app.current_tenant_id', :tid, true)")
                .setParameter("tid", resolvedTid.toString())
                .getSingleResult();
        return resolvedTid;
    }
}
