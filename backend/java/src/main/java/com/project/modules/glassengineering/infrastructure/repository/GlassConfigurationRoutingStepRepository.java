package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassConfigurationRoutingStepEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassConfigurationRoutingStepRepository extends JpaRepository<GlassConfigurationRoutingStepEntity, UUID> {
    List<GlassConfigurationRoutingStepEntity> findByTenantIdAndConfigurationId(UUID tenantId, UUID configurationId);
    void deleteByConfigurationId(UUID configurationId);
}