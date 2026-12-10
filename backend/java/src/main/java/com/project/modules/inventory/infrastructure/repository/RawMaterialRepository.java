package com.project.modules.inventory.infrastructure.repository;

import com.project.modules.inventory.domain.model.RawMaterialEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RawMaterialRepository extends JpaRepository<RawMaterialEntity, UUID>, JpaSpecificationExecutor<RawMaterialEntity> {
    Optional<RawMaterialEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    Optional<RawMaterialEntity> findByTenantIdAndCode(UUID tenantId, String code);
    List<RawMaterialEntity> findByTenantIdAndActiveTrueAndDeletedAtIsNullOrderByCodeAsc(UUID tenantId);
    long countByTenantIdAndActiveTrueAndDeletedAtIsNull(java.util.UUID tenantId);

}
