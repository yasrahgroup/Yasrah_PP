package com.project.modules.finance.infrastructure.repository;

import com.project.modules.finance.domain.model.InvoiceEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface InvoiceRepository extends JpaRepository<InvoiceEntity, UUID> {
    List<InvoiceEntity> findByTenantIdOrderByIssueDateDescCreatedAtDesc(UUID tenantId);
    List<InvoiceEntity> findByTenantIdAndStatusOrderByIssueDateDescCreatedAtDesc(UUID tenantId, String status);
    Optional<InvoiceEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantId(java.util.UUID tenantId);

}
