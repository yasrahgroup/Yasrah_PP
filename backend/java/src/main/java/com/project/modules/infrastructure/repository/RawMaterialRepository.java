package com.project.modules.infrastructure.repository;

import com.project.modules.inventory.domain.model.RawMaterialEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.NoRepositoryBean;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@NoRepositoryBean
public interface RawMaterialRepository extends JpaRepository<RawMaterialEntity, UUID> {

    Optional<RawMaterialEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);

    boolean existsByTenantIdAndCodeAndDeletedAtIsNull(UUID tenantId, String code);

    List<RawMaterialEntity> findAllByTenantIdAndActiveTrueAndDeletedAtIsNullOrderByNameAsc(UUID tenantId);

    List<RawMaterialEntity> findByTenantIdAndMaterialTypeIn(UUID tenantId, List<String> materialTypes);

    @Query("SELECT COUNT(r) FROM RawMaterialEntity r WHERE r.tenantId = :tenantId AND r.deletedAt IS NULL")
    long countByTenantId(UUID tenantId);
}
