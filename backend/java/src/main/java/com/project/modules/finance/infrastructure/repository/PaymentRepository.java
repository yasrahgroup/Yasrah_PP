package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.PaymentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<PaymentEntity, UUID> {
    List<PaymentEntity> findByTenantIdAndInvoiceIdOrderByPaymentDateDesc(UUID tenantId, UUID invoiceId);
    List<PaymentEntity> findByTenantIdOrderByPaymentDateDesc(UUID tenantId);
}
