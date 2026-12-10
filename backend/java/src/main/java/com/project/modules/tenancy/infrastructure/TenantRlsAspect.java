package com.project.modules.tenancy.infrastructure;

import com.project.modules.tenancy.api.TenantContext;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.aspectj.lang.annotation.Aspect;
import org.aspectj.lang.annotation.Before;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.UUID;

/**
 * Binds PostgreSQL transaction-local RLS session settings (`app.current_tenant_id`)
 * whenever a Spring @Transactional method executes with an active TenantContext.
 *
 * Paired with Flyway migration V31__strict_rls_and_expanded_rbac_roles.sql so PostgreSQL
 * enforces strict fail-closed row-level tenant isolation on every database query and mutation.
 */
@Aspect
@Component
public class TenantRlsAspect {

    private static final Logger log = LoggerFactory.getLogger(TenantRlsAspect.class);

    @PersistenceContext
    private EntityManager entityManager;

    @Before("@within(org.springframework.transaction.annotation.Transactional) || @annotation(org.springframework.transaction.annotation.Transactional)")
    public void bindTenantRlsContext() {
        if (entityManager == null || !TransactionSynchronizationManager.isActualTransactionActive()) {
            return;
        }
        UUID tenantId = TenantContext.getTenantId();
        if (tenantId == null) {
            return;
        }
        try {
            entityManager
                    .createNativeQuery("SELECT set_config('app.current_tenant_id', :tenantId, true)")
                    .setParameter("tenantId", tenantId.toString())
                    .getSingleResult();
        } catch (Exception ex) {
            // Non-PostgreSQL test engines (e.g., H2 in unit tests) do not implement set_config
            log.debug("Skipping PostgreSQL set_config RLS binding on non-PostgreSQL datasource: {}", ex.getMessage());
        }
    }
}
