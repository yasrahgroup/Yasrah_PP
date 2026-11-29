package com.project.modules.procurement.infrastructure.repository;

import com.project.modules.procurement.domain.model.SupplierEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SupplierRepository extends JpaRepository<SupplierEntity, UUID> {

    List<SupplierEntity> findAllByTenantIdAndDeletedAtIsNullOrderByNameAsc(UUID tenantId);

    Optional<SupplierEntity> findByIdAndTenantIdAndDeletedAtIsNull(UUID id, UUID tenantId);

    boolean existsByTenantIdAndCodeAndDeletedAtIsNull(UUID tenantId, String code);

    long countByTenantIdAndActiveTrueAndDeletedAtIsNull(UUID tenantId);
}
