package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionBillingAttemptEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionBillingAttemptRepository extends JpaRepository<SubscriptionBillingAttemptEntity, UUID> {
    Optional<SubscriptionBillingAttemptEntity> findByTenantIdAndBillingPeriodKeyAndAttemptNumber(UUID tenantId, String billingPeriodKey, int attemptNumber);
    boolean existsByTenantIdAndBillingPeriodKeyAndStatusIn(UUID tenantId, String billingPeriodKey, List<String> statuses);
    List<SubscriptionBillingAttemptEntity> findByTenantIdOrderByExecutedAtDesc(UUID tenantId);
    List<SubscriptionBillingAttemptEntity> findAllByOrderByExecutedAtDesc();
}
