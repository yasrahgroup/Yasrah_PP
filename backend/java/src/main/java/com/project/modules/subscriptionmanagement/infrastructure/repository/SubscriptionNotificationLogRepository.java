package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionNotificationLogEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionNotificationLogRepository extends JpaRepository<SubscriptionNotificationLogEntity, UUID> {
    Optional<SubscriptionNotificationLogEntity> findByTenantIdAndDedupKey(UUID tenantId, String dedupKey);
    List<SubscriptionNotificationLogEntity> findAllByOrderByCreatedAtDesc();
    List<SubscriptionNotificationLogEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
}
