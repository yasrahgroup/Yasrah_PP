package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassConfigurationVersionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassConfigurationVersionRepository extends JpaRepository<GlassConfigurationVersionEntity, UUID> {
    List<GlassConfigurationVersionEntity> findByTenantIdAndConfigurationId(UUID tenantId, UUID configurationId);
    void deleteByConfigurationId(UUID configurationId);
}