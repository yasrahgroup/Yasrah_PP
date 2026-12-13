package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionBillingProfileEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionBillingProfileRepository extends JpaRepository<SubscriptionBillingProfileEntity, UUID> {
    Optional<SubscriptionBillingProfileEntity> findByTenantId(UUID tenantId);
}
