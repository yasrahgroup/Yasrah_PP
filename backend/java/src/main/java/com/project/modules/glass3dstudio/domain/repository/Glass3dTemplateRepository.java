package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dTemplateEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface Glass3dTemplateRepository extends JpaRepository<Glass3dTemplateEntity, UUID> {
    List<Glass3dTemplateEntity> findByCompanyIdAndActiveTrueOrderByUsageCountDesc(UUID companyId);
    List<Glass3dTemplateEntity> findByCompanyIdAndCategoryAndActiveTrue(UUID companyId, String category);
    List<Glass3dTemplateEntity> findByCompanyIdAndIsSystemTrueAndActiveTrue(UUID companyId);
    Optional<Glass3dTemplateEntity> findByCompanyIdAndCode(UUID companyId, String code);
    boolean existsByCompanyIdAndCode(UUID companyId, String code);
}
