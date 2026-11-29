package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.ApPaymentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface ApPaymentRepository extends JpaRepository<ApPaymentEntity, UUID> {
    List<ApPaymentEntity> findByTenantIdOrderByPaymentDateDescCreatedAtDesc(UUID tenantId);
    List<ApPaymentEntity> findByTenantIdAndSupplierInvoiceIdOrderByPaymentDateDesc(UUID tenantId, UUID supplierInvoiceId);
}
