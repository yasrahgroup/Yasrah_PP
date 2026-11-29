package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CrmDocumentEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CrmDocumentRepository extends JpaRepository<CrmDocumentEntity, UUID> {
    List<CrmDocumentEntity> findByTenantIdAndCustomerIdOrderByUploadedAtDesc(UUID tenantId, UUID customerId);
    Optional<CrmDocumentEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
