package com.project.modules.crm.infrastructure.repository;

import com.project.modules.crm.domain.model.CustomerEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CustomerRepository extends JpaRepository<CustomerEntity, UUID> {
    Optional<CustomerEntity> findByCode(String code);
    Optional<CustomerEntity> findByTenantIdAndCode(UUID tenantId, String code);
    Optional<CustomerEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    List<CustomerEntity> findAllByTenantIdAndIdIn(UUID tenantId, Iterable<UUID> ids);
    List<CustomerEntity> findByDeletedAtIsNullOrderByNameAsc();
    List<CustomerEntity> findByDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(String search);
    List<CustomerEntity> findByTenantIdAndDeletedAtIsNullOrderByNameAsc(UUID tenantId);
    List<CustomerEntity> findByTenantIdAndDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(UUID tenantId, String search);
    long countByTenantIdAndDeletedAtIsNull(java.util.UUID tenantId);

}
