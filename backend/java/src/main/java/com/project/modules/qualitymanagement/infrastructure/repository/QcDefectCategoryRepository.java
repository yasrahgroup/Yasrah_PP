package com.project.modules.qualitymanagement.infrastructure.repository;

import com.project.modules.qualitymanagement.domain.model.QcDefectCategoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface QcDefectCategoryRepository extends JpaRepository<QcDefectCategoryEntity, UUID> {
    List<QcDefectCategoryEntity> findByTenantIdAndActiveTrueOrderByCodeAsc(UUID tenantId);
}
