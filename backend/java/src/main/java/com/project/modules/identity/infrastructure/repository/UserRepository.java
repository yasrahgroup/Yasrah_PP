package com.project.modules.identity.infrastructure.repository;

import com.project.modules.identity.domain.model.UserEntity;
import com.project.modules.identity.domain.model.UserRole;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {
    Optional<UserEntity> findByUsername(String username);
    List<UserEntity> findByRoleInAndActiveTrue(List<UserRole> roles);
    List<UserEntity> findByRole(UserRole role);
    List<UserEntity> findByTenantId(UUID tenantId);
    Optional<UserEntity> findByIdAndTenantId(UUID id, UUID tenantId);
    long countByTenantIdAndActiveTrue(UUID tenantId);
}
