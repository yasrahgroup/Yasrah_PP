package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.WarehouseEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface WarehouseRepository extends JpaRepository<WarehouseEntity, UUID> {

    Optional<WarehouseEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);

    boolean existsByTenantIdAndCodeAndDeletedAtIsNull(UUID tenantId, String code);

    List<WarehouseEntity> findAllByTenantIdAndActiveTrueAndDeletedAtIsNullOrderByIsDefaultDescNameAsc(UUID tenantId);

    Optional<WarehouseEntity> findByTenantIdAndIsDefaultTrueAndActiveTrueAndDeletedAtIsNull(UUID tenantId);
    long countByTenantIdAndDeletedAtIsNull(java.util.UUID tenantId);

}
