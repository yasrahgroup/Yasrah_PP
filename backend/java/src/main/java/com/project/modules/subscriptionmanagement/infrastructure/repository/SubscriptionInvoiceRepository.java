package com.project.modules.subscriptionmanagement.infrastructure.repository;

import com.project.modules.subscriptionmanagement.domain.model.SubscriptionInvoiceEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SubscriptionInvoiceRepository extends JpaRepository<SubscriptionInvoiceEntity, UUID> {
    List<SubscriptionInvoiceEntity> findAllByOrderByIssueDateDesc();
    List<SubscriptionInvoiceEntity> findByTenantIdOrderByIssueDateDesc(UUID tenantId);
    Optional<SubscriptionInvoiceEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<SubscriptionInvoiceEntity> findByTenantIdAndIdempotencyKey(UUID tenantId, String idempotencyKey);
    Optional<SubscriptionInvoiceEntity> findByInvoiceNumber(String invoiceNumber);
    List<SubscriptionInvoiceEntity> findByStatusInOrderByDueDateAsc(List<String> statuses);

    @Query(value = "SELECT nextval('subscription_invoice_seq')", nativeQuery = true)
    long nextInvoiceSequenceValue();
}
