package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionGatewayTransactionEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionGatewayTransactionRepository extends JpaRepository<SubscriptionGatewayTransactionEntity, UUID> {
    List<SubscriptionGatewayTransactionEntity> findAllByOrderByCreatedAtDesc();
    List<SubscriptionGatewayTransactionEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<SubscriptionGatewayTransactionEntity> findBySessionId(String sessionId);
    Optional<SubscriptionGatewayTransactionEntity> findByExternalTxId(String externalTxId);
}
