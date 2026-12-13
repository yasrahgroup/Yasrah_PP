package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionGatewayConfigEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionGatewayConfigRepository extends JpaRepository<SubscriptionGatewayConfigEntity, UUID> {
    Optional<SubscriptionGatewayConfigEntity> findByProviderIgnoreCase(String provider);
}
