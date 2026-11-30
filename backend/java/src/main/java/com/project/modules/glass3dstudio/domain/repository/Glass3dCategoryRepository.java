package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dCategoryEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface Glass3dCategoryRepository extends JpaRepository<Glass3dCategoryEntity, UUID> {
    List<Glass3dCategoryEntity> findByCompanyIdAndActiveTrueOrderBySortOrderAsc(UUID companyId);
    Optional<Glass3dCategoryEntity> findByIdAndCompanyId(UUID id, UUID companyId);
    Optional<Glass3dCategoryEntity> findByCompanyIdAndCode(UUID companyId, String code);
    boolean existsByCompanyIdAndCode(UUID companyId, String code);
}
