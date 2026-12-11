package com.project.modules.glassengineering.infrastructure.repository;

import com.project.modules.glassengineering.domain.model.ProductEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProductRepository extends JpaRepository<ProductEntity, UUID> {
    Optional<ProductEntity> findByCode(String code);
    Optional<ProductEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    List<ProductEntity> findAllByTenantIdAndIdIn(UUID tenantId, Iterable<UUID> ids);
    List<ProductEntity> findByDeletedAtIsNullOrderByNameAsc();
    List<ProductEntity> findByDeletedAtIsNullAndNameContainingIgnoreCaseOrDeletedAtIsNullAndCodeContainingIgnoreCaseOrderByNameAsc(String name, String code);
}
