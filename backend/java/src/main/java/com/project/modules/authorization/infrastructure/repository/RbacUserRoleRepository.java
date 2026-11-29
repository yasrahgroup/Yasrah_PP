package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.RbacUserRoleEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RbacUserRoleRepository extends JpaRepository<RbacUserRoleEntity, UUID> {
    List<RbacUserRoleEntity> findByUserIdAndActiveTrue(UUID userId);
    List<RbacUserRoleEntity> findByUserId(UUID userId);
    List<RbacUserRoleEntity> findByTenantIdAndActiveTrue(UUID tenantId);
    Optional<RbacUserRoleEntity> findByUserIdAndRoleId(UUID userId, UUID roleId);
    void deleteByUserIdAndRoleId(UUID userId, UUID roleId);
}
