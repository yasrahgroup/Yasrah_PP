package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionDunningAttemptEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface SubscriptionDunningAttemptRepository extends JpaRepository<SubscriptionDunningAttemptEntity, UUID> {
    List<SubscriptionDunningAttemptEntity> findAllByOrderByCreatedAtDesc();
    List<SubscriptionDunningAttemptEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<SubscriptionDunningAttemptEntity> findByInvoiceIdOrderByAttemptNumberAsc(UUID invoiceId);
    List<SubscriptionDunningAttemptEntity> findByStatusAndNextRetryAtBefore(String status, Instant before);
}
