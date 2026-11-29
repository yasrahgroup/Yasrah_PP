package com.project.modules.glass3dstudio.domain.repository;

import com.project.modules.glass3dstudio.domain.model.Glass3dMaterialEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface Glass3dMaterialRepository extends JpaRepository<Glass3dMaterialEntity, UUID> {
    List<Glass3dMaterialEntity> findByCompanyIdAndActiveTrueOrderByCreatedAtDesc(UUID companyId);
    Optional<Glass3dMaterialEntity> findByCompanyIdAndCode(UUID companyId, String code);
    boolean existsByCompanyIdAndCode(UUID companyId, String code);
}
