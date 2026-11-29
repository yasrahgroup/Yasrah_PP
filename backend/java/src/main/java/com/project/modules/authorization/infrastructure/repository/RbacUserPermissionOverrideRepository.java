package com.project.modules.authorization.infrastructure.repository;

import com.project.modules.authorization.domain.model.RbacUserPermissionOverrideEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface RbacUserPermissionOverrideRepository extends JpaRepository<RbacUserPermissionOverrideEntity, UUID> {
    List<RbacUserPermissionOverrideEntity> findByUserId(UUID userId);
    Optional<RbacUserPermissionOverrideEntity> findByUserIdAndModuleKeyAndAction(UUID userId, String moduleKey, String action);
    void deleteByUserIdAndModuleKeyAndAction(UUID userId, String moduleKey, String action);
}
