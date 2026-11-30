package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dModelEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface Glass3dModelRepository extends JpaRepository<Glass3dModelEntity, UUID> {
    List<Glass3dModelEntity> findByCompanyIdAndActiveTrueOrderByCreatedAtDesc(UUID companyId);
    List<Glass3dModelEntity> findByCompanyIdAndCategoryIdAndActiveTrueOrderByCreatedAtDesc(UUID companyId, UUID categoryId);
    List<Glass3dModelEntity> findByCompanyIdAndProductIdAndActiveTrue(UUID companyId, UUID productId);
    List<Glass3dModelEntity> findByCompanyIdAndStatusAndActiveTrue(UUID companyId, String status);
    Optional<Glass3dModelEntity> findByIdAndCompanyId(UUID id, UUID companyId);
    Optional<Glass3dModelEntity> findByCompanyIdAndCode(UUID companyId, String code);
    boolean existsByCompanyIdAndCode(UUID companyId, String code);
}
