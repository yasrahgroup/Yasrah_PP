package com.project.modules.featuremanagement.infrastructure.repository;

import com.project.modules.featuremanagement.domain.model.PlatformFeatureEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PlatformFeatureRepository extends JpaRepository<PlatformFeatureEntity, String> {
    List<PlatformFeatureEntity> findAllByOrderBySortOrderAscFeatureKeyAsc();
    List<PlatformFeatureEntity> findByParentModuleOrderBySortOrderAsc(String parentModule);
}
