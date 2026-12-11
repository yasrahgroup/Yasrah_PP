package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CrmOpportunityEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CrmOpportunityRepository extends JpaRepository<CrmOpportunityEntity, UUID> {
    List<CrmOpportunityEntity> findByTenantIdOrderByCreatedAtDesc(UUID tenantId);
    List<CrmOpportunityEntity> findByTenantIdAndStageOrderByCreatedAtDesc(UUID tenantId, String stage);
    Optional<CrmOpportunityEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantId(java.util.UUID tenantId);

}
