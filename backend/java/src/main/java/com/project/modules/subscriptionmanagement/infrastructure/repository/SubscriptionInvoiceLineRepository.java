package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionInvoiceLineEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SubscriptionInvoiceLineRepository extends JpaRepository<SubscriptionInvoiceLineEntity, UUID> {
    List<SubscriptionInvoiceLineEntity> findByInvoiceIdOrderByCreatedAtAsc(UUID invoiceId);
}
