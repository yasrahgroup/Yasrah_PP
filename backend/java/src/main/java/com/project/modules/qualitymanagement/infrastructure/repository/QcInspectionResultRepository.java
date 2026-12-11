package com.project.modules.qualitymanagement.infrastructure.repository;

import com.project.modules.qualitymanagement.domain.model.QcInspectionResultEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface QcInspectionResultRepository extends JpaRepository<QcInspectionResultEntity, UUID> {
    List<QcInspectionResultEntity> findByTenantIdAndJobCardIdOrderByInspectedAtAsc(UUID tenantId, UUID jobCardId);
    List<QcInspectionResultEntity> findByTenantIdAndParameterNameOrderByInspectedAtAsc(UUID tenantId, String parameterName);
    List<QcInspectionResultEntity> findByTenantIdOrderByInspectedAtAsc(UUID tenantId);
}
