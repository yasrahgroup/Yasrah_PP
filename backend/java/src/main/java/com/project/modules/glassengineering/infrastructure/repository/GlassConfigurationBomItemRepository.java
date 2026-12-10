package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassConfigurationBomItemEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface GlassConfigurationBomItemRepository extends JpaRepository<GlassConfigurationBomItemEntity, UUID> {
    List<GlassConfigurationBomItemEntity> findByTenantIdAndConfigurationId(UUID tenantId, UUID configurationId);
    void deleteByConfigurationId(UUID configurationId);
}