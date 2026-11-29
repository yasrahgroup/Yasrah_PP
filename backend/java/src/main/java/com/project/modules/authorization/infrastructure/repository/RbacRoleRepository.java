package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.RbacRoleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RbacRoleRepository extends JpaRepository<RbacRoleEntity, UUID> {
    List<RbacRoleEntity> findByTenantIdIsNullOrderByHierarchyLevelAscNameAsc();
    List<RbacRoleEntity> findByTenantIdOrderByHierarchyLevelAscNameAsc(UUID tenantId);
    Optional<RbacRoleEntity> findByTenantIdIsNullAndCode(String code);
    Optional<RbacRoleEntity> findByTenantIdAndCode(UUID tenantId, String code);
    Optional<RbacRoleEntity> findByIdAndTenantId(UUID id, UUID tenantId);
}
