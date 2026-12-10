package com.project.modules.sales.infrastructure.repository;

import com.project.modules.sales.domain.model.QuotationEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface QuotationRepository extends JpaRepository<QuotationEntity, UUID> {
    List<QuotationEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<QuotationEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantId(java.util.UUID tenantId);

}
