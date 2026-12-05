package com.project.modules.projects.infrastructure.repository;

import com.project.modules.projects.domain.model.ProjectEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ProjectRepository extends JpaRepository<ProjectEntity, UUID> {
    List<ProjectEntity> findByTenantIdAndDeletedAtIsNullOrderByNameAsc(UUID tenantId);
    List<ProjectEntity> findByTenantIdAndDeletedAtIsNullAndCustomerIdOrderByNameAsc(UUID tenantId, UUID customerId);
    List<ProjectEntity> findByTenantIdAndDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(UUID tenantId, String name);
    List<ProjectEntity> findByTenantIdAndDeletedAtIsNullAndCustomerIdAndNameContainingIgnoreCaseOrderByNameAsc(UUID tenantId, UUID customerId, String name);
    List<ProjectEntity> findByDeletedAtIsNullOrderByNameAsc();
    List<ProjectEntity> findByDeletedAtIsNullAndCustomerIdOrderByNameAsc(UUID customerId);
    List<ProjectEntity> findByDeletedAtIsNullAndNameContainingIgnoreCaseOrderByNameAsc(String name);
    List<ProjectEntity> findByDeletedAtIsNullAndCustomerIdAndNameContainingIgnoreCaseOrderByNameAsc(UUID customerId, String name);
    Optional<ProjectEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    List<ProjectEntity> findAllByTenantIdAndIdIn(UUID tenantId, Iterable<UUID> ids);
}
