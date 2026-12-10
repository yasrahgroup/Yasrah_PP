package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.GlassConfigurationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface GlassConfigurationRepository extends JpaRepository<GlassConfigurationEntity, UUID> {
    List<GlassConfigurationEntity> findByTenantIdAndDeletedAtIsNullOrderByUpdatedAtDesc(UUID tenantId);
    Optional<GlassConfigurationEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);
    Optional<GlassConfigurationEntity> findByTenantIdAndCodeAndDeletedAtIsNull(UUID tenantId, String code);
}
