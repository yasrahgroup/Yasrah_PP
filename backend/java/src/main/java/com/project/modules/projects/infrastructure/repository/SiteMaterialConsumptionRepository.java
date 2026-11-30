package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.SiteMaterialConsumptionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SiteMaterialConsumptionRepository extends JpaRepository<SiteMaterialConsumptionEntity, UUID> {
    List<SiteMaterialConsumptionEntity> findByTenantIdAndProjectIdOrderByConsumptionDateDescCreatedAtDesc(UUID tenantId, UUID projectId);
    Optional<SiteMaterialConsumptionEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
