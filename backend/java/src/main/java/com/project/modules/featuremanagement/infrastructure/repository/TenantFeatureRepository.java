package com.project.modules.featuremanagement.infrastructure.repository;

import com.project.modules.featuremanagement.domain.model.TenantFeatureEntity;
import com.project.modules.featuremanagement.domain.model.TenantFeatureId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface TenantFeatureRepository extends JpaRepository<TenantFeatureEntity, TenantFeatureId> {
    List<TenantFeatureEntity> findByTenantId(UUID tenantId);
    Optional<TenantFeatureEntity> findByTenantIdAndFeatureKey(UUID tenantId, String featureKey);
}
