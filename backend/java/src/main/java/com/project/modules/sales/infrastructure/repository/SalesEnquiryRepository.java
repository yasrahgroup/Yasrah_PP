package com.project.modules.sales.infrastructure.repository;

import com.project.modules.sales.domain.model.SalesEnquiryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SalesEnquiryRepository extends JpaRepository<SalesEnquiryEntity, UUID> {
    List<SalesEnquiryEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    Optional<SalesEnquiryEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
