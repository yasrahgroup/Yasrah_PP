package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionWebhookEventEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionWebhookEventRepository extends JpaRepository<SubscriptionWebhookEventEntity, UUID> {
    Optional<SubscriptionWebhookEventEntity> findByProviderIgnoreCaseAndExternalEventId(String provider, String externalEventId);
    List<SubscriptionWebhookEventEntity> findAllByOrderByReceivedAtDesc();
}
