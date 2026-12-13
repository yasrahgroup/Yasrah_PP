package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionNotificationConfigEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionNotificationConfigRepository extends JpaRepository<SubscriptionNotificationConfigEntity, UUID> {
    Optional<SubscriptionNotificationConfigEntity> findByEventCode(String eventCode);
    List<SubscriptionNotificationConfigEntity> findAllByOrderByEventCodeAsc();
}
