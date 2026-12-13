package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionCreditNoteEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface SubscriptionCreditNoteRepository extends JpaRepository<SubscriptionCreditNoteEntity, UUID> {
    List<SubscriptionCreditNoteEntity> findAllByOrderByIssuedAtDesc();
    List<SubscriptionCreditNoteEntity> findByTenantIdOrderByIssuedAtDesc(UUID tenantId);
    List<SubscriptionCreditNoteEntity> findByInvoiceIdOrderByIssuedAtDesc(UUID invoiceId);
}
