package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CrmCommunicationEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface CrmCommunicationRepository extends JpaRepository<CrmCommunicationEntity, UUID> {
    List<CrmCommunicationEntity> findByTenantIdOrderByLoggedAtDesc(UUID tenantId);
    List<CrmCommunicationEntity> findByTenantIdAndCustomerIdOrderByLoggedAtDesc(UUID tenantId, UUID customerId);
}
