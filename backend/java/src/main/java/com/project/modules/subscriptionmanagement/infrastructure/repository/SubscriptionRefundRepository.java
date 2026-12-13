package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionRefundEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SubscriptionRefundRepository extends JpaRepository<SubscriptionRefundEntity, UUID> {
    List<SubscriptionRefundEntity> findAllByOrderByCreatedAtDesc();
    List<SubscriptionRefundEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<SubscriptionRefundEntity> findByPaymentIdOrderByCreatedAtDesc(UUID paymentId);
}
