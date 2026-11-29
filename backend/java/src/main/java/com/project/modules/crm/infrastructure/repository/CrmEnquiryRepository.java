package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CrmEnquiryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CrmEnquiryRepository extends JpaRepository<CrmEnquiryEntity, UUID> {
    List<CrmEnquiryEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<CrmEnquiryEntity> findByTenantIdAndCustomerIdOrderByCreatedAtDesc(UUID tenantId, UUID customerId);
    Optional<CrmEnquiryEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
