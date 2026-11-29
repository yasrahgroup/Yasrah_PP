package com.project.modules.qualitymanagement.infrastructure.repository;

import com.project.modules.qualitymanagement.domain.model.QcInspectionTemplateEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface QcInspectionTemplateRepository extends JpaRepository<QcInspectionTemplateEntity, UUID> {
    List<QcInspectionTemplateEntity> findByTenantIdAndActiveTrueOrderByNameAsc(UUID tenantId);
}
