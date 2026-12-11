package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.CuttingOptimizationRunEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CuttingOptimizationRunRepository extends JpaRepository<CuttingOptimizationRunEntity, UUID> {
    List<CuttingOptimizationRunEntity> findByTenantIdAndDeletedAtIsNullOrderByCreatedAtDesc(UUID tenantId);
    Optional<CuttingOptimizationRunEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);
}
