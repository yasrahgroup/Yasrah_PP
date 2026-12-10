package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassOperationCatalogEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GlassOperationCatalogRepository extends JpaRepository<GlassOperationCatalogEntity, UUID> {
    List<GlassOperationCatalogEntity> findByTenantIdAndActiveTrueOrderByStageAscOperationCodeAsc(UUID tenantId);
    List<GlassOperationCatalogEntity> findByTenantIdOrderByStageAscOperationCodeAsc(UUID tenantId);
    Optional<GlassOperationCatalogEntity> findByTenantIdAndOperationCode(UUID tenantId, String operationCode);
}
