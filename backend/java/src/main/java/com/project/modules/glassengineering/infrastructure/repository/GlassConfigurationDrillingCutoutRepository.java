package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassConfigurationDrillingCutoutEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassConfigurationDrillingCutoutRepository extends JpaRepository<GlassConfigurationDrillingCutoutEntity, UUID> {
    List<GlassConfigurationDrillingCutoutEntity> findByTenantIdAndConfigurationId(UUID tenantId, UUID configurationId);
    void deleteByConfigurationId(UUID configurationId);
}