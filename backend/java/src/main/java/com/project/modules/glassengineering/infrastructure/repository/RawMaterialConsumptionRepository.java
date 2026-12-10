package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.RawMaterialConsumptionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface RawMaterialConsumptionRepository extends JpaRepository<RawMaterialConsumptionEntity, UUID> {
    List<RawMaterialConsumptionEntity> findByTenantIdAndCuttingOptimizationRunId(UUID tenantId, UUID runId);
}
