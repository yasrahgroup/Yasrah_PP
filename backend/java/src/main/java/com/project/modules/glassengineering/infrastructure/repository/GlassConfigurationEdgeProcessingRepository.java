package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassConfigurationEdgeProcessingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassConfigurationEdgeProcessingRepository extends JpaRepository<GlassConfigurationEdgeProcessingEntity, UUID> {
    List<GlassConfigurationEdgeProcessingEntity> findByTenantIdAndConfigurationId(UUID tenantId, UUID configurationId);
    void deleteByConfigurationId(UUID configurationId);
}