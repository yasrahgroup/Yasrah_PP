package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.TenantSubscriptionEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.UUID;

public interface TenantSubscriptionRepository extends JpaRepository<TenantSubscriptionEntity, UUID> {

    /**
     * Pessimistic row lock used to serialize quota checks and lifecycle
     * mutations per tenant. All entitlement writes for a tenant funnel
     * through this lock so concurrent requests cannot exceed hard limits.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from TenantSubscriptionEntity s where s.tenantId = :tenantId")
    Optional<TenantSubscriptionEntity> findByIdForUpdate(@Param("tenantId") UUID tenantId);
}
