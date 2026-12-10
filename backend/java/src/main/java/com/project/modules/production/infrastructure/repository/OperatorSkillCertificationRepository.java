package com.project.modules.production.infrastructure.repository;

import com.project.modules.production.domain.model.OperatorSkillCertificationEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface OperatorSkillCertificationRepository extends JpaRepository<OperatorSkillCertificationEntity, UUID> {
    List<OperatorSkillCertificationEntity> findByTenantIdAndActiveTrueOrderByStageAsc(UUID tenantId);
    List<OperatorSkillCertificationEntity> findByTenantIdAndStageAndActiveTrue(UUID tenantId, String stage);
    List<OperatorSkillCertificationEntity> findByTenantIdAndUserIdAndActiveTrue(UUID tenantId, UUID userId);
}
