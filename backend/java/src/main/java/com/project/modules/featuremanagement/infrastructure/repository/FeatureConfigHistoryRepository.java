package com.project.modules.featuremanagement.infrastructure.repository;

import com.project.modules.featuremanagement.domain.model.FeatureConfigHistoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface FeatureConfigHistoryRepository extends JpaRepository<FeatureConfigHistoryEntity, UUID> {
    List<FeatureConfigHistoryEntity> findTop100ByTenantIdOrderByCreatedAtDesc(UUID tenantId);
}
