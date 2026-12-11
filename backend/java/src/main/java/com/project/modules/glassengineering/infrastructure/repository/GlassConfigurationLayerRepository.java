package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassConfigurationLayerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassConfigurationLayerRepository extends JpaRepository<GlassConfigurationLayerEntity, UUID> {
    List<GlassConfigurationLayerEntity> findByTenantIdAndConfigurationIdOrderByLayerSequenceAsc(UUID tenantId, UUID configurationId);
    void deleteByConfigurationId(UUID configurationId);
}
