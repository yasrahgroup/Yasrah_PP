package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.RbacRolePermissionEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RbacRolePermissionRepository extends JpaRepository<RbacRolePermissionEntity, UUID> {
    List<RbacRolePermissionEntity> findByRoleId(UUID roleId);
    List<RbacRolePermissionEntity> findByRoleIdIn(List<UUID> roleIds);
    Optional<RbacRolePermissionEntity> findByRoleIdAndModuleKeyAndAction(UUID roleId, String moduleKey, String action);
    void deleteByRoleId(UUID roleId);
}
